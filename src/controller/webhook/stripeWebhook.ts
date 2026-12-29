import { Request, Response } from 'express';
import Stripe from 'stripe';
import { verifyWebhookSignature } from '../../service/payment/stripe.client';
import { handleWebhookEvent } from '../../service/payment/webhook.service';

/** `req.body` must be the raw Buffer: app.ts mounts this route before the JSON body parser. */
export const stripeWebhookController = async (req: Request, res: Response) => {
    const signature = req.headers['stripe-signature'];
    if (typeof signature !== 'string') {
        return res.status(400).json({ success: false, message: 'Missing stripe-signature header' });
    }

    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
        console.error('STRIPE_WEBHOOK_SECRET is not set');
        return res.status(500).json({ success: false, message: 'Webhook secret not configured' });
    }

    let event: Stripe.Event;
    try {
        event = verifyWebhookSignature(req.body, signature, webhookSecret);
    } catch (error) {
        console.warn('Rejected Stripe webhook:', error instanceof Error ? error.message : error);
        return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
    }

    try {
        await handleWebhookEvent(event);
        return res.status(200).json({ received: true });
    } catch (error) {
        // A non-2xx answer makes Stripe retry the event
        console.error('Webhook processing failed:', error);
        return res.status(500).json({ success: false, message: 'Webhook processing failed' });
    }
};
