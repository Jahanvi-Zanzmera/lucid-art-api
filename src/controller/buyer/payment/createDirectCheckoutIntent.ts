import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { CustomError } from '../../../middleware/errorHandler';
import { startDirectCheckout } from '../../../service/payment/checkout.service';

export const createDirectCheckoutIntentController = async (req: Request, res: Response) => {
    const { artworkId, licenseIds, selectedAssetIndex } = req.body;

    if (!artworkId) {
        throw new CustomError('Artwork ID is required', 400);
    }
    if (!mongoose.isObjectIdOrHexString(artworkId)) {
        throw new CustomError('Invalid artwork ID', 400);
    }
    if (!Array.isArray(licenseIds) || licenseIds.length === 0) {
        throw new CustomError('At least one license must be selected to purchase this artwork.', 400);
    }

    const assetIndex = selectedAssetIndex === undefined || selectedAssetIndex === null ? undefined : Number(selectedAssetIndex);
    if (assetIndex !== undefined && (!Number.isInteger(assetIndex) || assetIndex < 0)) {
        throw new CustomError('Invalid selected asset index', 400);
    }

    const { paymentIntent, calculation, items } = await startDirectCheckout(String(req.authUser!._id), {
        artworkId,
        licenseIds,
        selectedAssetIndex: assetIndex,
    });

    return res.status(200).json({
        success: true,
        message: 'Payment intent created successfully',
        data: {
            clientSecret: paymentIntent.client_secret,
            paymentIntentId: paymentIntent.id,
            amount: calculation.total,
            currency: calculation.currency,
            artworkId,
            licenseIds,
            // Shown by the frontend in the license review step
            licenses: items.map(item => ({
                id: item.licenseId,
                name: item.licenseName,
                type: item.licenseType
            })),
            isDirectPurchase: true,
            breakdown: {
                subtotal: calculation.subtotal,
                platformFee: calculation.platformFee,
                total: calculation.total
            }
        }
    });
};
