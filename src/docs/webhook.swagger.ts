/**
 * @openapi
 * tags:
 *   - name: Webhooks
 *     description: Webhook endpoints for third-party integrations
 */

/**
 * @openapi
 * /api/webhooks/stripe:
 *   post:
 *     summary: Stripe payment webhook
 *     description: Handles Stripe webhook events for payment processing, subscription updates, and invoice management. This endpoint receives raw request body for signature verification.
 *     tags:
 *       - Webhooks
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             description: Raw Stripe webhook event payload
 *     responses:
 *       200:
 *         description: Webhook processed successfully
 *       400:
 *         description: Invalid webhook payload
 *       401:
 *         description: Invalid signature
 */

export { };
