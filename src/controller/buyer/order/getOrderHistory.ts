import { Request, Response } from 'express';
import PaymentModel from '../../../model/payment.model';
import LicenseAssignmentModel from '../../../model/license-assignment.model';
import ArtworkModel from '../../../model/artwork.model';
import { renameIdDeep } from '../../../service/renameId';

export const getOrderHistoryController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        const buyerId = authUser._id;
        const { page = 1, limit = 20 } = req.query;

        const pageNum = parseInt(page as string, 10);
        const limitNum = parseInt(limit as string, 10);
        const skip = (pageNum - 1) * limitNum;

        // Get all payments for this buyer
        const payments = await PaymentModel.find({ buyerId })
            .populate('artworkId', 'title assets primaryAssetIndex')
            .populate('artistId', 'username avatarUrl avtarUrl')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean();

        const total = await PaymentModel.countDocuments({ buyerId });

        // Get license assignments for these payments
        // Get related license assignments for the artworks in these payments
        const artworkIds = payments.map(p => p.artworkId?._id || p.artworkId).filter(Boolean);
        const licenseAssignments = await LicenseAssignmentModel.find({
            buyerId,
            artworkId: { $in: artworkIds }
        })
            .populate('artworkId', 'title assets primaryAssetIndex')
            .populate('licenseId', 'licenseType name')
            .lean();

        // Combine payments with license assignments and artwork details
        const orders = payments.map((payment: any) => {
            const artwork = payment.artworkId;
            const artist = payment.artistId;

            // Find corresponding license assignment matching both artwork and license type (referenceId)
            const licenseAssignment = licenseAssignments.find(
                (la: any) =>
                    String(la.artworkId._id || la.artworkId) === String(artwork?._id) &&
                    String(la.licenseId?._id || la.licenseId) === String(payment.referenceId)
            );

            const license = licenseAssignment ? (licenseAssignment as any).licenseId : null;

            // Get the purchased asset (use selectedAssetIndex if available, otherwise fallback to primary)
            const assetIndex = licenseAssignment?.selectedAssetIndex !== undefined
                ? licenseAssignment.selectedAssetIndex
                : (artwork?.primaryAssetIndex || 0);
            const purchasedAsset = artwork?.assets?.[assetIndex];
            // Always use non-watermarked URL for purchased items
            const imageUrl = purchasedAsset?.url || '';
            // Get asset type for video support
            const assetType = purchasedAsset?.type || (purchasedAsset?.mimeType?.startsWith('video/') ? 'video' : 'image');
            const assetMimeType = purchasedAsset?.mimeType || '';

            return {
                id: payment._id.toString(),
                paymentId: payment._id.toString(),
                artworkId: artwork?._id?.toString() || '',
                artworkTitle: artwork?.title,
                artworkImage: imageUrl, // Non-watermarked URL for purchased items
                artworkType: assetType, // 'image' or 'video'
                artworkMimeType: assetMimeType, // MIME type for better detection
                artistId: artist?._id?.toString() || '',
                artistName: artist?.username,
                artistAvatar: artist?.avatarUrl || artist?.avtarUrl || '',
                amount: payment.amount,
                currency: payment.currency,
                status: payment.status,
                type: payment.type,
                licenseAssignment: licenseAssignment ? {
                    id: licenseAssignment._id.toString(),
                    licenseType: license?.licenseType || license?.name,
                } : null,
                purchasedAt: payment.createdAt,
                provider: payment.provider,
                providerPaymentId: payment.providerPaymentId
            };
        });

        return res.status(200).json({
            success: true,
            message: 'Order history retrieved successfully',
            data: {
                orders: renameIdDeep(orders),
                pagination: {
                    page: pageNum,
                    limit: limitNum,
                    total,
                    totalPages: Math.ceil(total / limitNum)
                }
            }
        });
    } catch (error: any) {
        console.error('Error fetching order history:', error);
        return res.status(500).json({
            success: false,
            message: error.message || 'Failed to fetch order history',
            data: null
        });
    }
};

