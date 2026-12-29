import { Request, Response } from 'express';
import { startCartCheckout } from '../../../service/payment/checkout.service';

/** Cart checkout. A single artwork can be bought without a cart through createDirectCheckoutIntent. */
export const createCheckoutIntentController = async (req: Request, res: Response) => {
    const { paymentIntent, calculation, cartId } = await startCartCheckout(String(req.authUser!._id));

    return res.status(200).json({
        success: true,
        message: 'Payment intent created successfully',
        data: {
            clientSecret: paymentIntent.client_secret,
            paymentIntentId: paymentIntent.id,
            amount: calculation.total,
            currency: calculation.currency,
            cartId,
            breakdown: {
                subtotal: calculation.subtotal,
                platformFee: calculation.platformFee,
                total: calculation.total
            }
        }
    });
};
