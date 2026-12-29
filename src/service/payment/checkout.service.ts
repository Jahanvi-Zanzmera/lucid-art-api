import Stripe from 'stripe';
import mongoose from 'mongoose';
import CartModel from '../../model/cart.model';
import ArtworkModel from '../../model/artwork.model';
import LicenseModel from '../../model/license.model';
import LicenseAssignmentModel from '../../model/license-assignment.model';
import { CustomError } from '../../middleware/errorHandler';
import { stripe } from './stripe.client';
import { assertMinimumCharge, calculatePaymentBreakdown, CartItemForPayment, PaymentCalculation } from './pricing.service';

export interface CheckoutResult {
    paymentIntent: Stripe.PaymentIntent;
    calculation: PaymentCalculation;
}

export interface CartCheckoutResult extends CheckoutResult {
    cartId: string;
}

export interface DirectCheckoutItem extends CartItemForPayment {
    licenseId: string;
    licenseName?: string;
    licenseType: string;
}

export interface DirectCheckoutResult extends CheckoutResult {
    items: DirectCheckoutItem[];
}

export interface DirectCheckoutRequest {
    artworkId: string;
    licenseIds: string[];
    selectedAssetIndex?: number;
}

async function createPaymentIntent(
    buyerId: string,
    cartId: string,
    items: CartItemForPayment[],
    metadata: Record<string, string>
): Promise<CheckoutResult> {
    const calculation = await calculatePaymentBreakdown(items);
    if (calculation.total <= 0) {
        throw new CustomError('Invalid payment calculation. Please ensure all licenses have valid prices.', 400);
    }
    assertMinimumCharge(calculation);

    const paymentIntent = await stripe.paymentIntents.create({
        amount: calculation.total,
        currency: calculation.currency.toLowerCase(),
        metadata: {
            cartId,
            buyerId,
            itemCount: String(items.length),
            cartTotal: String(calculation.total),
            platformFee: String(calculation.platformFee),
            ...metadata,
        },
        description: `Purchase of ${items.length} artwork license(s)`,
        automatic_payment_methods: { enabled: true },
    });

    return { paymentIntent, calculation };
}

/** Starts a payment for everything in the buyer's cart. */
export async function startCartCheckout(buyerId: string): Promise<CartCheckoutResult> {
    const cart = await CartModel.findOne({ buyerId })
        .populate('items.artworkId', 'title status artistId')
        .populate('items.licenseId', 'price currency licenseType status');

    if (!cart) {
        throw new CustomError('Cart not found. Please add items to your cart before checkout, or use direct checkout if purchasing a single artwork.', 400);
    }
    if (!cart.items?.length) {
        throw new CustomError('Your cart is empty. Please add items to your cart before checkout.', 400);
    }

    const items = cart.items.map((item: any): CartItemForPayment => {
        const artwork = item.artworkId;
        const license = item.licenseId;

        if (!artwork) {
            throw new CustomError('One or more artworks in your cart are no longer available. Please remove them and try again.', 400);
        }
        if (artwork.status !== 'published') {
            throw new CustomError(`Artwork "${artwork.title || 'Unknown'}" is not available for purchase`, 400);
        }
        if (license && license.status !== 'active') {
            throw new CustomError('Selected license is not available', 400);
        }

        return {
            artworkId: String(artwork._id),
            licenseId: license ? String(license._id) : undefined,
            artistId: String(item.artistId),
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            currency: item.currency,
        };
    });

    const cartId = String(cart._id);
    return { ...(await createPaymentIntent(buyerId, cartId, items, {})), cartId };
}

/** True when the buyer already holds an active license for this asset of the artwork. */
export async function hasPurchasedAsset(buyerId: string, artworkId: string, assetIndex: number): Promise<boolean> {
    const existing = await LicenseAssignmentModel.exists({
        buyerId,
        artworkId,
        status: 'active',
        $or: [
            { selectedAssetIndex: assetIndex },
            // Older assignments have no index and refer to the first asset
            ...(assetIndex === 0 ? [{ selectedAssetIndex: { $exists: false } }, { selectedAssetIndex: null }] : []),
        ],
    });
    return existing !== null;
}

/** The License record is the only source of truth for the price. */
async function loadPurchasableLicense(licenseId: string, availableLicenseIds: string[]) {
    if (!mongoose.isObjectIdOrHexString(licenseId)) {
        throw new CustomError(`Invalid license ID: ${licenseId}`, 400);
    }
    if (availableLicenseIds.length > 0 && !availableLicenseIds.includes(String(licenseId))) {
        throw new CustomError(`License ${licenseId} is not available for this artwork. Please select a valid license.`, 400);
    }

    const license = await LicenseModel.findById(licenseId).lean();
    if (!license) {
        throw new CustomError('License not found. Please refresh the page and try again.', 400);
    }

    const label = license.name || licenseId;
    if (license.status !== 'active') {
        throw new CustomError(`License "${label}" is not available for purchase.`, 400);
    }
    if (!(Number(license.price) > 0)) {
        throw new CustomError(`License "${label}" has no price set. Please contact the artist or select a different license.`, 400);
    }
    if (!license.currency) {
        throw new CustomError(`License "${label}" has no currency specified. Please contact support.`, 400);
    }
    return license;
}

/** Starts a payment for one artwork without using the cart. */
export async function startDirectCheckout(buyerId: string, request: DirectCheckoutRequest): Promise<DirectCheckoutResult> {
    const { artworkId, licenseIds, selectedAssetIndex } = request;

    const artwork = await ArtworkModel.findById(artworkId).select('title status artistId license').lean();
    if (!artwork || artwork.status !== 'published') {
        throw new CustomError('Artwork not found or not available for purchase', 404);
    }

    const assetIndex = selectedAssetIndex ?? 0;
    const availableLicenseIds = ([] as unknown[]).concat(artwork.license ?? []).map(String);
    const items: DirectCheckoutItem[] = [];

    for (const licenseId of licenseIds) {
        const license = await loadPurchasableLicense(licenseId, availableLicenseIds);
        items.push({
            artworkId: String(artwork._id),
            licenseId: String(license._id),
            licenseName: license.name,
            licenseType: license.licenseType,
            artistId: String(artwork.artistId),
            unitPrice: Number(license.price),
            quantity: 1,
            currency: license.currency,
        });
    }

    if (await hasPurchasedAsset(buyerId, artworkId, assetIndex)) {
        throw new CustomError(`You have already purchased a license for this specific asset (Asset ${assetIndex + 1}).`, 400, true, 'ALREADY_PURCHASED');
    }

    const checkout = await createPaymentIntent(buyerId, `direct_${artworkId}_${Date.now()}`, items, {
        artworkId,
        isDirectPurchase: 'true',
        licenseIds: licenseIds.join(','),
        ...(selectedAssetIndex !== undefined ? { selectedAssetIndex: String(selectedAssetIndex) } : {}),
    });
    return { ...checkout, items };
}
