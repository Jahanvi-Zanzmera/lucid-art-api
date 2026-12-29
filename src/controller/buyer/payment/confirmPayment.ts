import { Request, Response } from 'express';
import { CustomError } from '../../../middleware/errorHandler';
import { fulfillPayment } from '../../../service/payment/fulfillment.service';
import { renameIdDeep } from '../../../service/renameId';

export const confirmPaymentController = async (req: Request, res: Response) => {
    const { paymentIntentId } = req.body;
    if (!paymentIntentId || typeof paymentIntentId !== 'string') {
        throw new CustomError('Payment intent ID is required', 400);
    }

    const { payments, licensesAssigned } = await fulfillPayment(paymentIntentId, String(req.authUser!._id));

    return res.status(200).json({
        success: true,
        message: 'Payment confirmed successfully',
        data: { payments: renameIdDeep(payments), licensesAssigned }
    });
};
