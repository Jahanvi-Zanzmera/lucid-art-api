import Stripe from 'stripe';
import mongoose from 'mongoose';
import CartModel from '../../model/cart.model';
import ArtworkModel from '../../model/artwork.model';
import LicenseModel from '../../model/license.model';
import PaymentModel from '../../model/payment.model';
import { IPayment } from '../../interface/payment.interface';
import { CustomError } from '../../middleware/errorHandler';
import { stripe } from './stripe.client';
import { calculatePaymentBreakdown, CartItemForPayment } from './pricing.service';

export interface PaymentRecords {
    paymentIntent: Stripe.PaymentIntent;
    payments: IPayment[];
    isDirectPurchase: boolean;
    /** True when an earlier call already recorded this payment. */
    alreadyRecorded: boolean;
}

export const isDirectPurchaseIntent = ({ metadata }: Stripe.PaymentIntent): boolean =>
    metadata.isDirectPurchase === 'true' || !!metadata.cartId?.startsWith('direct_');

async function getDirectPurchaseItems(metadata: Stripe.Metadata): Promise<CartItemForPayment[]> {
    const { artworkId } = metadata;
    const licenseIds = (metadata.licenseIds ?? '').split(',').filter(Boolean);

    const artwork = artworkId ? await ArtworkModel.findById(artworkId).lean() : null;
    if (!artwork) {
        throw new CustomError('Artwork not found', 404);
    }

    const base = { artworkId: String(artwork._id), artistId: String(artwork.artistId), quantity: 1 };

    if (licenseIds.length === 0) {
        return [{
            ...base,
            unitPrice: artwork.licenseOptions?.price || 0,
            currency: artwork.licenseOptions?.currency || 'USD',
        }];
    }

    return Promise.all(licenseIds.map(async licenseId => {
        const license = await LicenseModel.findById(licenseId).lean();
        if (!license || license.status !== 'active') {
            throw new CustomError(`License ${licenseId} not found or inactive`, 400);
        }
        return { ...base, licenseId: String(license._id), unitPrice: license.price, currency: license.currency };
    }));
}

async function getCartItems(cartId: string, buyerId: string): Promise<CartItemForPayment[]> {
    const cart = await CartModel.findById(cartId);
    if (!cart) {
        throw new CustomError('Cart not found', 404);
    }
    if (String(cart.buyerId) !== buyerId) {
        throw new CustomError('Cart does not belong to buyer', 403);
    }
    if (cart.items.length === 0) {
        throw new CustomError('Your cart no longer contains the purchased items. Please contact support.', 409);
    }
    return cart.items.map(item => ({
        artworkId: String(item.artworkId),
        licenseId: item.licenseId ? String(item.licenseId) : undefined,
        artistId: String(item.artistId),
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        currency: item.currency,
    }));
}

/**
 * Turns a succeeded Stripe payment into one Payment record per item. The payment must belong to the
 * caller and cover the current price of the items. Calling it again returns the existing records.
 */
export async function recordPayment(paymentIntentId: string, buyerId: string): Promise<PaymentRecords> {
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (paymentIntent.metadata.buyerId !== buyerId) {
        throw new CustomError('This payment does not belong to you', 403);
    }
    if (paymentIntent.status !== 'succeeded') {
        throw new CustomError(`Payment not succeeded. Status: ${paymentIntent.status}`, 400);
    }

    const isDirectPurchase = isDirectPurchaseIntent(paymentIntent);
    const existingPayments = await PaymentModel.find({ providerPaymentId: paymentIntentId, buyerId });
    if (existingPayments.length > 0) {
        return {
            paymentIntent,
            payments: existingPayments.map(payment => payment.toObject() as IPayment),
            isDirectPurchase,
            alreadyRecorded: true,
        };
    }

    const items = isDirectPurchase
        ? await getDirectPurchaseItems(paymentIntent.metadata)
        : await getCartItems(paymentIntent.metadata.cartId, buyerId);
    const calculation = await calculatePaymentBreakdown(items);

    // The cart can change between paying and confirming, so never grant more than was paid for
    if (paymentIntent.amount_received < calculation.total) {
        throw new CustomError('The amount paid does not cover the current items. Please contact support.', 409);
    }

    const payments: IPayment[] = [];
    for (const [index, item] of items.entries()) {
        const payment = await PaymentModel.create({
            buyerId,
            artistId: item.artistId,
            artworkId: item.artworkId,
            type: item.licenseId ? 'license' : 'print',
            referenceId: item.licenseId ?? new mongoose.Types.ObjectId(),
            provider: 'Stripe',
            providerPaymentId: paymentIntentId,
            amount: calculation.breakdown[index].itemPrice,
            currency: calculation.currency,
            status: 'completed',
        });
        payments.push(payment.toObject() as IPayment);
    }

    return { paymentIntent, payments, isDirectPurchase, alreadyRecorded: false };
}
