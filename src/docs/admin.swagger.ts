/**
 * @openapi
 * /api/admin/artworks:
 *   get:
 *     summary: List all artworks (admin)
 *     description: Lists artworks across all artists with optional filters.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, published, flagged, removed]
 *       - in: query
 *         name: artistId
 *         schema:
 *           type: string
 *       - in: query
 *         name: orientation
 *         schema:
 *           type: string
 *           enum: [landscape, portrait, square, panorama]
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Artworks fetched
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
 *                         $ref: '#/components/schemas/Artwork'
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
 * /api/admin/reports:
 *   get:
 *     summary: List all reported artworks (admin)
 *     description: Lists reports with reporter and artwork (and artist) details.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, reviewed, resolved, dismissed]
 *       - in: query
 *         name: reason
 *         schema:
 *           type: string
 *           enum: [inappropriate, copyright, spam, violence, nudity, hate_speech, other]
 *       - in: query
 *         name: reporterId
 *         schema:
 *           type: string
 *       - in: query
 *         name: artworkId
 *         schema:
 *           type: string
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Reports fetched
 */

export { };

/**
 * @openapi
 * tags:
 *   - name: Admin
 *     description: Admin-only endpoints
 */

/**
 * @openapi
 * /api/admin/artist/{userId}/approve:
 *   post:
 *     summary: Approve an artist
 *     description: Sets artist status to active and verified. Admin only.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Artist approved successfully
 *       400:
 *         description: Only artist users can be approved
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: User not found
 */

/**
 * @openapi
 * /api/admin/artist/{userId}/suspend:
 *   post:
 *     summary: Suspend an artist
 *     description: Sets artist status to suspended. Admin only.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Artist suspended successfully
 *       400:
 *         description: Only artist users can be suspended
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: User not found
 */

/**
 * @openapi
 * /api/admin/user/{userId}/soft-delete:
 *   post:
 *     summary: Soft delete a user
 *     description: Marks a user as deleted without removing data. Admin only.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: User soft-deleted successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: User not found
 */

/**
 * @openapi
 * /api/admin/user/{userId}/restore:
 *   post:
 *     summary: Restore a soft-deleted user
 *     description: Unmarks a user's deleted status. Admin only.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: User restored successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: User not found
 */


/**
 * @openapi
 * /api/admin/users:
 *   get:
 *     summary: List users with filters, pagination, and search
 *     description: Returns a paginated list of users. Supports full-text search on username, email, and bio.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Admin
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


export { };