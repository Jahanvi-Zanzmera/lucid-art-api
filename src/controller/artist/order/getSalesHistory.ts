import { Request, Response } from 'express';
import PaymentModel from '../../../model/payment.model';
import LicenseAssignmentModel from '../../../model/license-assignment.model';
import ArtworkModel from '../../../model/artwork.model';
import { renameIdDeep } from '../../../service/renameId';

export const getSalesHistoryController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        const artistId = authUser._id;
        const { page = 1, limit = 20 } = req.query;

        const pageNum = parseInt(page as string, 10);
        const limitNum = parseInt(limit as string, 10);
        const skip = (pageNum - 1) * limitNum;

        // Get all payments for this artist's artworks
        const payments = await PaymentModel.find({ artistId })
            .populate('artworkId', 'title assets primaryAssetIndex')
            .populate('buyerId', 'username email avatarUrl avtarUrl')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean();

        const total = await PaymentModel.countDocuments({ artistId });

        // Get license assignments for these payments
        const paymentIds = payments.map(p => p._id);
        const licenseAssignments = await LicenseAssignmentModel.find({
            artistId,
        })
            .populate('artworkId', 'title assets primaryAssetIndex')
            .populate('licenseId', 'licenseType name')
            .lean();

        // Combine payments with license assignments and artwork details
        const sales = payments.map((payment: any) => {
            const artwork = payment.artworkId;
            const buyer = payment.buyerId;

            // Find corresponding license assignment
            const licenseAssignment = licenseAssignments.find(
                (la: any) => String(la.artworkId._id || la.artworkId) === String(artwork?._id) &&
                    String(la.buyerId._id || la.buyerId) === String(buyer?._id)
            );

            const license = licenseAssignment ? (licenseAssignment as any).licenseId : null;

            // Get the sold asset (use selectedAssetIndex if available, otherwise fallback to primary)
            const assetIndex = licenseAssignment?.selectedAssetIndex !== undefined
                ? licenseAssignment.selectedAssetIndex
                : (artwork?.primaryAssetIndex || 0);
            const soldAsset = artwork?.assets?.[assetIndex];
            // Always use non-watermarked URL (artist's own artwork)
            const imageUrl = soldAsset?.url || '';
            // Get asset type for video support
            const assetType = soldAsset?.type || (soldAsset?.mimeType?.startsWith('video/') ? 'video' : 'image');
            const assetMimeType = soldAsset?.mimeType || '';

            return {
                id: payment._id.toString(),
                paymentId: payment._id.toString(),
                artworkId: artwork?._id?.toString() || '',
                artworkTitle: artwork?.title,
                artworkImage: imageUrl,
                artworkType: assetType,
                artworkMimeType: assetMimeType,
                buyerId: buyer?._id?.toString() || '',
                buyerName: buyer?.username,
                buyerEmail: buyer?.email || '',
                buyerAvatar: buyer?.avatarUrl || buyer?.avtarUrl || '',
                amount: payment.amount,
                currency: payment.currency,
                status: payment.status,
                type: payment.type,
                licenseAssignment: licenseAssignment ? {
                    id: licenseAssignment._id.toString(),
                    licenseType: license?.licenseType || license?.name,
                } : null,
                soldAt: payment.createdAt,
                provider: payment.provider,
                providerPaymentId: payment.providerPaymentId
            };
        });

        return res.status(200).json({
            success: true,
            message: 'Sales history retrieved successfully',
            data: {
                sales: renameIdDeep(sales),
                pagination: {
                    page: pageNum,
                    limit: limitNum,
                    total,
                    totalPages: Math.ceil(total / limitNum)
                }
            }
        });
    } catch (error: any) {
        console.error('Error fetching sales history:', error);
        return res.status(500).json({
            success: false,
            message: error.message || 'Failed to fetch sales history',
            data: null
        });
    }
};

