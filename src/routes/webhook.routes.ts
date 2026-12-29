import express from 'express';
import { stripeWebhookController } from '../controller/webhook/stripeWebhook';
import { STRIPE_WEBHOOK } from './endpoints';

const router = express.Router();

// Stripe webhook route - needs raw body for signature verification
// This route should be added BEFORE body parser middleware in index.ts
router.post(
    STRIPE_WEBHOOK,
    // Raw body middleware - express.raw() should be applied in index.ts for this route only
    stripeWebhookController
);

export const data = router;

