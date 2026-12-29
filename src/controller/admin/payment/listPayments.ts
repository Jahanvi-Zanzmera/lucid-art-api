import { Request, Response } from 'express';
import PaymentModel from '../../../model/payment.model';
import { renameIdDeep } from '../../../service/renameId';

export const listPaymentsController = async (req: Request, res: Response) => {
    try {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 20;
        const skip = (page - 1) * limit;

        const status = req.query.status as string;
        const artistId = req.query.artistId as string;
        const buyerId = req.query.buyerId as string;
        const startDate = req.query.startDate as string;
        const endDate = req.query.endDate as string;

        // Build query
        const query: any = {};

        if (status) {
            query.status = status;
        }
        if (artistId) {
            query.artistId = artistId;
        }
        if (buyerId) {
            query.buyerId = buyerId;
        }
        if (startDate || endDate) {
            query.createdAt = {};
            if (startDate) {
                query.createdAt.$gte = new Date(startDate);
            }
            if (endDate) {
                query.createdAt.$lte = new Date(endDate);
            }
        }

        // Get payments with pagination
        const payments = await PaymentModel.find(query)
            .populate('buyerId', 'username email')
            .populate('artistId', 'username email')
            .populate('artworkId', 'title')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        const total = await PaymentModel.countDocuments(query);

        return res.status(200).json({
            success: true,
            message: 'Payments retrieved successfully',
            data: {
                payments: renameIdDeep(payments),
                pagination: {
                    page,
                    limit,
                    total,
                    pages: Math.ceil(total / limit)
                }
            }
        });
    } catch (error: any) {
        console.error('Error listing payments:', error);
        return res.status(500).json({
            success: false,
            message: error.message || 'Failed to list payments',
            data: null
        });
    }
};

