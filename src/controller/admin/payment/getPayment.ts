import { Request, Response } from 'express';
import PaymentModel from '../../../model/payment.model';
import { renameIdDeep } from '../../../service/renameId';

export const getPaymentController = async (req: Request, res: Response) => {
    try {
        const { paymentId } = req.params;

        const payment = await PaymentModel.findById(paymentId)
            .populate('buyerId', 'username email fullName avtarUrl')
            .populate('artistId', 'username email fullName avtarUrl')
            .populate('artworkId', 'title description assets primaryAssetIndex')
            .lean();

        if (!payment) {
            return res.status(404).json({
                success: false,
                message: 'Payment not found',
                data: null
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Payment retrieved successfully',
            data: renameIdDeep(payment)
        });
    } catch (error: any) {
        console.error('Error getting payment:', error);
        return res.status(500).json({
            success: false,
            message: error.message || 'Failed to get payment',
            data: null
        });
    }
};

