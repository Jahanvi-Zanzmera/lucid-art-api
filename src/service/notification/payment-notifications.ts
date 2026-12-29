import NotificationModel from '../../model/notification.model';
import UserModel from '../../model/user.model';
import ArtworkModel from '../../model/artwork.model';
import LicenseModel from '../../model/license.model';
import { IPayment } from '../../interface/payment.interface';
import { Types } from 'mongoose';

/**
 * Create a system notification for the buyer about their purchase
 */
export async function createBuyerPurchaseNotification(payment: IPayment) {
    try {
        console.log(`🔔 Creating buyer purchase notification for payment ${payment.id}`);

        // Get artwork details for the notification
        const artwork = await ArtworkModel.findById(payment.artworkId).lean();
        if (!artwork) {
            console.warn(`No artwork found for artworkId ${payment.artworkId}, skipping buyer notification.`);
            return;
        }

        // Get license details if available
        let licenseText = '';
        if (payment.referenceId) {
            const license = await LicenseModel.findById(payment.referenceId).lean();
            if (license) {
                licenseText = ` - ${license.name || license.licenseType}`;
            }
        }

        const amount = payment.amount || 0;
        const currency = payment.currency || 'USD';
        const formattedAmount = new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency,
        }).format(amount / 100);

        // Get first watermarked asset if available for the notification image
        let imageUrl: string | any;
        if (artwork.assets && artwork.assets.length > 0) {
            imageUrl = artwork.assets[0].url
        }

        const notification = new NotificationModel({
            userId: payment.buyerId,
            type: 'system',
            message: `Your purchase of "${artwork.title}"${licenseText} for ${formattedAmount} has been confirmed.`,
            imageUrl: imageUrl,
            read: false,
        });

        await notification.save();
        console.log(`✅ Buyer purchase notification created for user ${payment.buyerId}`);

    } catch (error) {
        console.error(`❌ Failed to create buyer purchase notification for payment ${payment.id}:`, error);
        // Don't throw - notification creation shouldn't break the payment flow
    }
}

/**
 * Create a system notification for the artist about their sale
 */
export async function createArtistSaleNotification(payment: IPayment) {
    try {
        console.log(`🔔 Creating artist sale notification for payment ${payment.id}`);

        // Get artwork details for the notification
        const artwork = await ArtworkModel.findById(payment.artworkId).lean();
        if (!artwork) {
            console.warn(`No artwork found for artworkId ${payment.artworkId}, skipping artist notification.`);
            return;
        }

        // Get buyer details
        const buyer: any = await UserModel.findById(payment.buyerId).lean();
        const buyerName = buyer?.firstName && buyer?.lastName
            ? `${buyer.firstName} ${buyer.lastName}`
            : buyer?.username || 'A buyer';

        const amount = payment.amount || 0;
        const currency = payment.currency || 'USD';
        const formattedAmount = new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency,
        }).format(amount / 100);

        // Get first watermarked asset if available for the notification image
        let imageUrl: string | any;
        if (artwork.assets && artwork.assets.length > 0) {
            imageUrl = artwork.assets[0].url
        }

        const notification = new NotificationModel({
            userId: payment.artistId,
            type: 'sale',
            message: `🎉 ${buyerName} purchased your artwork "${artwork.title}" for ${formattedAmount}`,
            imageUrl: imageUrl,
            read: false,
        });

        await notification.save();
        console.log(`✅ Artist sale notification created for user ${payment.artistId}`);

    } catch (error) {
        console.error(`❌ Failed to create artist sale notification for payment ${payment.id}:`, error);
        // Don't throw - notification creation shouldn't break the payment flow
    }
}

/**
 * Create both buyer and artist notifications for a payment
 */
export async function createPaymentNotifications(payment: IPayment) {
    await Promise.allSettled([
        createBuyerPurchaseNotification(payment),
        createArtistSaleNotification(payment),
    ]);
}
