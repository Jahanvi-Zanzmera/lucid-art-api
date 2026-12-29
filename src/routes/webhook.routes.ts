import express from 'express';
import { stripeWebhookController } from '../controller/webhook/stripeWebhook';
import { STRIPE_WEBHOOK } from './endpoints';

const router = express.Router();

// Stripe webhook route - needs raw body for signature verification
// This route should be added BEFORE body parser middleware in app.ts
// STRIPE_WEBHOOK keeps the earlier, doubled path (/api/webhooks/stripe/webhooks/stripe) working.
router.post(['/', STRIPE_WEBHOOK], stripeWebhookController);

export const data = router;

