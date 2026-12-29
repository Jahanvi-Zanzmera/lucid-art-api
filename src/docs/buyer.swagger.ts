/**
 * @openapi
 * /api/buyer/lightbox:
 *   get:
 *     summary: Get my lightbox (buyer)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     responses:
 *       200:
 *         description: Lightbox fetched
 */

/**
 * @openapi
 * /api/buyer/lightbox/add:
 *   post:
 *     summary: Add artwork to my lightbox (buyer)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               artworkId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Added to lightbox
 */

/**
 * @openapi
 * /api/buyer/lightbox/remove:
 *   post:
 *     summary: Remove artwork from my lightbox (buyer)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               artworkId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Removed from lightbox
 */

/**
 * @openapi
 * /api/buyer/cart:
 *   get:
 *     summary: Get current cart for authenticated buyer
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     responses:
 *       200:
 *         description: Cart fetched successfully
 *   delete:
 *     summary: Clear the entire cart
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     responses:
 *       200:
 *         description: Cart cleared
 */

/**
 * @openapi
 * /api/buyer/cart/items:
 *   post:
 *     summary: Add an artwork license to the cart
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - artworkId
 *             properties:
 *               artworkId:
 *                 type: string
 *               licenseId:
 *                 type: string
 *                 nullable: true
 *               quantity:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 20
 *     responses:
 *       200:
 *         description: Item added to cart
 */

/**
 * @openapi
 * /api/buyer/cart/items/{itemId}:
 *   patch:
 *     summary: Update a cart item quantity
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     parameters:
 *       - name: itemId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - quantity
 *             properties:
 *               quantity:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 20
 *     responses:
 *       200:
 *         description: Cart item updated
 *   delete:
 *     summary: Remove an item from the cart
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     parameters:
 *       - name: itemId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cart item removed
 */

/**
 * @openapi
 * /api/buyer/report-artwork:
 *   post:
 *     summary: Report an artwork (buyer)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - artworkId
 *               - reason
 *             properties:
 *               artworkId:
 *                 type: string
 *                 example: 66f0f6d8c8d4e2a1b2c3d4e5
 *               reason:
 *                 type: string
 *                 enum: [inappropriate, copyright, spam, violence, nudity, hate_speech, other]
 *                 example: inappropriate
 *               description:
 *                 type: string
 *                 maxLength: 1000
 *                 example: This artwork contains inappropriate content
 *     responses:
 *       201:
 *         description: Artwork reported successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Artwork reported successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     reporterId:
 *                       type: string
 *                     artworkId:
 *                       type: string
 *                     reason:
 *                       type: string
 *                     description:
 *                       type: string
 *                     status:
 *                       type: string
 *                       example: pending
 *                     createdAt:
 *                       type: string
 *                       format: date-time
 *       400:
 *         description: Validation error or already reported
 *       404:
 *         description: Artwork not found
 */

/**
 * @openapi
 * /api/buyer/license-customization-requests:
 *   get:
 *     summary: List my license customization requests
 *     description: Returns all license customization requests made by the buyer
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, approved, rejected]
 *     responses:
 *       200:
 *         description: Requests retrieved successfully
 *       401:
 *         description: Unauthorized
 *   post:
 *     summary: Create license customization request
 *     description: Requests a custom license for specific artwork
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - artworkId
 *               - requestDetails
 *             properties:
 *               artworkId:
 *                 type: string
 *                 description: MongoDB ObjectId of artwork
 *               requestDetails:
 *                 type: string
 *                 description: Details of custom license requirements
 *               customTerms:
 *                 type: object
 *                 description: Proposed custom terms
 *     responses:
 *       201:
 *         description: Request created successfully
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Artwork not found
 */

/**
 * @openapi
 * /api/buyer/checkout/create-intent:
 *   post:
 *     summary: Create checkout intent from cart
 *     description: Creates a Stripe payment intent for items in the cart
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               paymentMethodId:
 *                 type: string
 *                 description: Stripe payment method ID
 *     responses:
 *       200:
 *         description: Payment intent created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 clientSecret:
 *                   type: string
 *                   description: Stripe client secret for confirmation
 *                 amount:
 *                   type: number
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Empty cart or validation error
 */

/**
 * @openapi
 * /api/buyer/checkout/create-direct-intent:
 *   post:
 *     summary: Create direct checkout intent (bypass cart)
 *     description: Creates a Stripe payment intent for direct purchase without adding to cart
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - artworkId
 *               - licenseId
 *             properties:
 *               artworkId:
 *                 type: string
 *               licenseId:
 *                 type: string
 *               quantity:
 *                 type: integer
 *                 minimum: 1
 *                 default: 1
 *               paymentMethodId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Payment intent created
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Artwork or license not found
 */

/**
 * @openapi
 * /api/buyer/checkout/confirm-payment:
 *   post:
 *     summary: Confirm payment after successful Stripe payment
 *     description: Finalizes the purchase after Stripe payment confirmation
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - paymentIntentId
 *             properties:
 *               paymentIntentId:
 *                 type: string
 *                 description: Stripe payment intent ID
 *     responses:
 *       200:
 *         description: Payment confirmed and order created
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 orderId:
 *                   type: string
 *                 licenses:
 *                   type: array
 *                   items:
 *                     type: object
 *       401:
 *         description: Unauthorized
 *       400:
 *         description: Payment verification failed
 */

/**
 * @openapi
 * /api/buyer/orders:
 *   get:
 *     summary: Get order history
 *     description: Returns complete purchase history with licenses and invoices
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       200:
 *         description: Order history retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     orders:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           orderId:
 *                             type: string
 *                           artworks:
 *                             type: array
 *                             items:
 *                               type: object
 *                           totalAmount:
 *                             type: number
 *                           purchaseDate:
 *                             type: string
 *                             format: date-time
 *                     page:
 *                       type: integer
 *                     total:
 *                       type: integer
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/buyer/orders/{orderId}/download:
 *   get:
 *     summary: Download purchased artwork files
 *     description: Downloads the artwork files from a completed order (zip archive)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     parameters:
 *       - in: path
 *         name: orderId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Artwork files (zip archive)
 *         content:
 *           application/zip:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Order does not belong to user
 *       404:
 *         description: Order not found
 */

/**
 * @openapi
 * /api/buyer/invoices/{invoiceId}/download:
 *   get:
 *     summary: Download invoice PDF
 *     description: Downloads a PDF invoice for a specific purchase
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Buyer
 *     parameters:
 *       - in: path
 *         name: invoiceId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Invoice PDF
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Invoice does not belong to user
 *       404:
 *         description: Invoice not found
 */

export { };

