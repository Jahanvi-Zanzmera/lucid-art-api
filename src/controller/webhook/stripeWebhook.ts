import { Request, Response } from 'express';
import { verifyWebhookSignature, handleWebhookEvent } from '../../service/payment/stripe.service';

// Stripe webhook endpoint
// Note: This should be added to routes without body parser middleware
// as Stripe requires raw body for signature verification

export const stripeWebhookController = async (req: Request, res: Response) => {
    const sig = req.headers['stripe-signature'];

    if (!sig) {
        return res.status(400).json({
            success: false,
            message: 'Missing stripe-signature header'
        });
    }

    // Get raw body (should be set by middleware before body parser)
    const rawBody = (req as any).rawBody || req.body;

    if (!rawBody) {
        return res.status(400).json({
            success: false,
            message: 'Missing request body'
        });
    }

    try {
        // Verify webhook signature
        const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

        if (!webhookSecret) {
            console.error('STRIPE_WEBHOOK_SECRET is not set');
            return res.status(500).json({
                success: false,
                message: 'Webhook secret not configured'
            });
        }

        const event = verifyWebhookSignature(
            rawBody,
            sig as string,
            webhookSecret
        );

        // Handle the event
        await handleWebhookEvent(event);

        // Return success to Stripe
        return res.status(200).json({ received: true });
    } catch (error: any) {
        console.error('Webhook error:', error);
        return res.status(400).json({
            success: false,
            message: `Webhook Error: ${error.message}`
        });
    }
};

