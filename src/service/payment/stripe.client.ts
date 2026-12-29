import Stripe from 'stripe';
import { requireEnv } from '../../config/env';

export const stripe = new Stripe(requireEnv('STRIPE_API_SECRET'), { typescript: true });

/** Throws unless the payload was signed by Stripe with our webhook secret. */
export function verifyWebhookSignature(payload: string | Buffer, signature: string, secret: string): Stripe.Event {
    return stripe.webhooks.constructEvent(payload, signature, secret);
}
