/**
 * @openapi
 * components:
 *   securitySchemes:
 *     bearerAuth:
 *       type: http
 *       scheme: bearer
 *       bearerFormat: JWT
 *   schemas:
 *     SocialLinks:
 *       type: object
 *       properties:
 *         website:
 *           type: string
 *           format: uri
 *           example: https://example.com
 *         twitter:
 *           type: string
 *           example: "@yourhandle"
 *         instagram:
 *           type: string
 *           example: "@yourinsta"
 *         facebook:
 *           type: string
 *           example: "your.facebook.username"
 *         youtube:
 *           type: string
 *           example: "your-youtube-channel"
 *         tiktok:
 *           type: string
 *           example: "@yourtiktok"
 *     User:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           example: 66f0f6d8c8d4e2a1b2c3d4e5
 *         email:
 *           type: string
 *           format: email
 *           example: user@example.com
 *         role:
 *           type: string
 *           enum: [buyer, artist, admin]
 *           example: buyer
 *         username:
 *           type: string
 *           example: johndoe
 *         status:
 *           type: string
 *           enum: [active, suspended, pending]
 *           example: active
 *         isDeleted:
 *           type: boolean
 *           example: false
 *         isVerified:
 *           type: boolean
 *           example: false
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 *         bio:
 *           type: string
 *           example: "Digital artist and photographer"
 *         socialLinks:
 *           $ref: '#/components/schemas/SocialLinks'
 *     UpdateProfileRequest:
 *       type: object
 *       properties:
 *         username:
 *           type: string
 *           minLength: 3
 *           maxLength: 32
 *         location:
 *           type: string
 *           minLength: 3
 *           maxLength: 32
 *         bio:
 *           type: string
 *           maxLength: 500
 *         socialLinks:
 *           $ref: '#/components/schemas/SocialLinks'
 */

/**
 * @openapi
 * /api/user/{userId}:
 *   get:
 *     summary: Get user by ID
 *     description: Returns a public user profile by id. Excludes secret fields and soft-deleted users.
 *     tags:
 *       - User
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: User fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       404:
 *         description: User not found
 */

/**
 * @openapi
 * /api/user/me:
 *   get:
 *     summary: Get current authenticated user
 *     description: Returns the details of the logged-in user.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     responses:
 *       200:
 *         description: User fetched successfully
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
 *                   example: User fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: User not found
 */

/**
 * @openapi
 * /api/user/users:
 *   get:
 *     summary: List users with filters, pagination, and search
 *     description: Returns a paginated list of users. Supports full-text search on username, email, and bio.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         description: Full-text search query
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [buyer, artist, admin]
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [active, suspended, pending]
 *       - in: query
 *         name: isVerified
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: isDeleted
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, username, email]
 *           default: createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: desc
 *     responses:
 *       200:
 *         description: Users fetched successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/User'
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     total:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 */

/**
 * @openapi
 * /api/user/update-profile:
 *   put:
 *     summary: Update user profile
 *     description: Updates profile fields for the authenticated user. Only provided fields are updated; unspecified fields remain unchanged.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateProfileRequest'
 *     responses:
 *       200:
 *         description: Profile updated successfully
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
 *                   example: Profile updated successfully
 *                 data:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Validation error or username exists
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: User not found
 */

/**
 * @openapi
 * /api/user/change-password:
 *   post:
 *     summary: Change password for authenticated user
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               oldPassword:
 *                 type: string
 *               newPassword:
 *                 type: string
 *     responses:
 *       200:
 *         description: Password changed successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/user/notifications:
 *   get:
 *     summary: Get user notifications
 *     description: Retrieves all notifications for the authenticated user with pagination
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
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
 *         name: unreadOnly
 *         schema:
 *           type: boolean
 *           default: false
 *     responses:
 *       200:
 *         description: Notifications fetched successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/user/notifications/{notificationId}/read:
 *   patch:
 *     summary: Mark notification as read
 *     description: Marks a specific notification as read
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     parameters:
 *       - in: path
 *         name: notificationId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Notification marked as read
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Notification not found
 */

/**
 * @openapi
 * /api/user/notifications/mark-read:
 *   patch:
 *     summary: Mark all notifications as read
 *     description: Marks all user's notifications as read
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     responses:
 *       200:
 *         description: All notifications marked as read
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/user/notifications/{notificationId}:
 *   delete:
 *     summary: Delete notification
 *     description: Deletes a specific notification
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     parameters:
 *       - in: path
 *         name: notificationId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Notification deleted successfully
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Notification not found
 */

/**
 * @openapi
 * /api/user/notifications:
 *   delete:
 *     summary: Delete all notifications
 *     description: Deletes all notifications for the authenticated user
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     responses:
 *       200:
 *         description: All notifications deleted
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/user/notification-preferences:
 *   get:
 *     summary: Get notification preferences
 *     description: Retrieves user's notification preferences (email, push, in-app settings)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     responses:
 *       200:
 *         description: Preferences fetched successfully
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
 *                     email:
 *                       type: boolean
 *                     push:
 *                       type: boolean
 *                     inApp:
 *                       type: boolean
 *       401:
 *         description: Unauthorized
 *   put:
 *     summary: Update notification preferences
 *     description: Updates user's notification preferences
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: boolean
 *               push:
 *                 type: boolean
 *               inApp:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Preferences updated successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/user/luci-preferences:
 *   get:
 *     summary: Get Luci AI preferences
 *     description: Retrieves user's Luci AI chatbot preferences and personalization settings
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     responses:
 *       200:
 *         description: Luci preferences fetched successfully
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
 *                     tone:
 *                       type: string
 *                       enum: [professional, casual, friendly]
 *                     enableRAG:
 *                       type: boolean
 *                     enableHistory:
 *                       type: boolean
 *       401:
 *         description: Unauthorized
 *   put:
 *     summary: Update Luci AI preferences
 *     description: Updates user's Luci AI preferences and personalization settings
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - User
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               tone:
 *                 type: string
 *                 enum: [professional, casual, friendly]
 *               enableRAG:
 *                 type: boolean
 *               enableHistory:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Luci preferences updated successfully
 *       401:
 *         description: Unauthorized
 */

// This file contains only OpenAPI annotations for swagger-jsdoc discovery.
export { };