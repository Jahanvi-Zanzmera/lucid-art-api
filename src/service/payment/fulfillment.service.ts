import CartModel from '../../model/cart.model';
import LicenseModel from '../../model/license.model';
import LicenseAssignmentModel from '../../model/license-assignment.model';
import { IPayment } from '../../interface/payment.interface';
import { sendPaymentConfirmationEmail } from '../email/payment-confirmation';
import { sendArtistSaleNotificationEmail } from '../email/artist-sale-notification';
import { createPaymentNotifications } from '../notification/payment-notifications';
import { getPlatformSettings } from './platformSettings.service';
import { PaymentRecords, recordPayment } from './paymentRecords.service';

export interface FulfillmentResult {
    payments: IPayment[];
    licensesAssigned: boolean;
}

/** Grants the license once, so retrying a confirmation cannot create duplicates. */
async function assignLicense(payment: IPayment, selectedAssetIndex?: number): Promise<void> {
    const assignment = {
        licenseId: payment.referenceId,
        artworkId: payment.artworkId,
        buyerId: payment.buyerId,
        artistId: payment.artistId,
        ...(selectedAssetIndex !== undefined ? { selectedAssetIndex } : {}),
    };
    const alreadyAssigned = await LicenseAssignmentModel.exists({ ...assignment, status: 'active' });
    if (!alreadyAssigned) {
        await LicenseAssignmentModel.create(assignment);
    }
}

async function assignDirectPurchaseLicenses({ payments, paymentIntent }: PaymentRecords): Promise<void> {
    const { selectedAssetIndex } = paymentIntent.metadata;
    const assetIndex = selectedAssetIndex ? Number(selectedAssetIndex) : undefined;
    for (const payment of payments) {
        if (await LicenseModel.exists({ _id: payment.referenceId })) {
            await assignLicense(payment, assetIndex);
        }
    }
}

async function assignCartLicenses(payments: IPayment[], buyerId: string): Promise<void> {
    const cart = await CartModel.findOne({ buyerId });
    const remainingItems = [...(cart?.items ?? [])];

    for (const payment of payments) {
        // Consume each cart item once, so several assets of one artwork each get their own license
        const index = remainingItems.findIndex(item =>
            String(item.artworkId) === String(payment.artworkId)
            && String(item.licenseId) === String(payment.referenceId));
        if (index === -1) continue;

        const [item] = remainingItems.splice(index, 1);
        await assignLicense(payment, item.selectedAssetIndex);
    }
}

async function clearPurchasedItems({ isDirectPurchase, paymentIntent }: PaymentRecords, buyerId: string): Promise<void> {
    const cart = await CartModel.findOne({ buyerId });
    if (!cart || cart.items.length === 0) return;

    const keptItems = isDirectPurchase
        ? cart.items.filter(item => String(item.artworkId) !== paymentIntent.metadata.artworkId)
        : [];
    if (keptItems.length === cart.items.length) return;

    cart.set('items', keptItems);
    if (keptItems.length === 0) cart.discountTotal = 0;
    cart.recalculateTotals();
    await cart.save();
}

/** Emails and notifications are best effort: a failure is logged and never undoes the purchase. */
async function notifyParticipants(payment: IPayment): Promise<void> {
    const results = await Promise.allSettled([
        sendPaymentConfirmationEmail(payment),
        createPaymentNotifications(payment),
        sendArtistSaleNotificationEmail(payment),
    ]);
    for (const result of results) {
        if (result.status === 'rejected') {
            console.error(`Notification failed for payment ${payment.id}:`, result.reason);
        }
    }
}

/** Records a paid checkout, grants its licenses, cleans up the cart and notifies buyer and artist. */
export async function fulfillPayment(paymentIntentId: string, buyerId: string): Promise<FulfillmentResult> {
    const records = await recordPayment(paymentIntentId, buyerId);
    const { payments, isDirectPurchase, alreadyRecorded } = records;
    const settings = await getPlatformSettings();
    const licensesAssigned = settings.payment.autoAssignLicense;

    if (licensesAssigned) {
        if (isDirectPurchase) {
            await assignDirectPurchaseLicenses(records);
        } else if (!alreadyRecorded) {
            await assignCartLicenses(payments, buyerId);
        }
    }

    if (!alreadyRecorded) {
        await clearPurchasedItems(records, buyerId);
        void Promise.all(payments.map(notifyParticipants));
    }

    return { payments, licensesAssigned };
}
