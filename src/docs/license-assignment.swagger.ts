/**
 * @openapi
 * tags:
 *   - name: License Assignments
 *     description: License assignment management endpoints (Admin only)
 */

/**
 * @openapi
 * components:
 *   schemas:
 *     LicenseAssignment:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: License assignment ID
 *         licenseId:
 *           type: object
 *           properties:
 *             id:
 *               type: string
 *             templateName:
 *               type: string
 *             description:
 *               type: string
 *           description: Reference to license template
 *         artworkId:
 *           type: string
 *           description: Artwork ID
 *         buyerId:
 *           type: string
 *           description: Buyer ID
 *         artistId:
 *           type: string
 *           description: Artist ID
 *         licenseType:
 *           type: string
 *           enum: [personal, commercial, exclusive]
 *           description: Type of license
 *         price:
 *           type: number
 *           description: License price
 *         currency:
 *           type: string
 *           description: Currency code (e.g., USD)
 *         status:
 *           type: string
 *           enum: [active, revoked, refunded]
 *           description: License status
 *         receiptUrl:
 *           type: string
 *           description: Receipt URL
 *         usageRights:
 *           type: array
 *           items:
 *             type: string
 *             enum: [print, digital, web, social_media, advertising, merchandise, broadcast, unlimited]
 *           description: Array of usage rights
 *         restrictions:
 *           type: array
 *           items:
 *             type: string
 *             enum: [no_resale, attribution_required, no_modification, no_commercial, territory_restricted, time_limited]
 *           description: Array of restrictions
 *         maxCopies:
 *           type: number
 *           description: Maximum number of copies allowed
 *         maxPrintSize:
 *           type: string
 *           description: Maximum print size allowed
 *         territory:
 *           type: array
 *           items:
 *             type: string
 *           description: Allowed territories
 *         distributionChannels:
 *           type: array
 *           items:
 *             type: string
 *           description: Allowed distribution channels
 *         attributionRequired:
 *           type: boolean
 *           description: Whether attribution is required
 *         attributionText:
 *           type: string
 *           description: Custom attribution text
 *         commercialUseAllowed:
 *           type: boolean
 *           description: Whether commercial use is allowed
 *         resaleAllowed:
 *           type: boolean
 *           description: Whether resale is allowed
 *         modificationAllowed:
 *           type: boolean
 *           description: Whether modification is allowed
 *         assignedBy:
 *           type: object
 *           properties:
 *             id:
 *               type: string
 *             username:
 *               type: string
 *             email:
 *               type: string
 *           description: Admin who created the assignment
 *         assignedAt:
 *           type: string
 *           format: date-time
 *           description: Assignment date
 *         expiresAt:
 *           type: string
 *           format: date-time
 *           description: License expiration date
 *         notes:
 *           type: string
 *           description: Additional notes
 *         artwork:
 *           type: object
 *           properties:
 *             id:
 *               type: string
 *             title:
 *               type: string
 *             description:
 *               type: string
 *             status:
 *               type: string
 *             orientation:
 *               type: string
 *             assets:
 *               type: array
 *               items:
 *                 type: object
 *             primaryAssetIndex:
 *               type: number
 *           description: Artwork details
 *         buyer:
 *           type: object
 *           properties:
 *             id:
 *               type: string
 *             username:
 *               type: string
 *             email:
 *               type: string
 *             bio:
 *               type: string
 *             avatarUrl:
 *               type: string
 *             location:
 *               type: string
 *             status:
 *               type: string
 *             isVerified:
 *               type: boolean
 *           description: Buyer details
 *         artist:
 *           type: object
 *           properties:
 *             id:
 *               type: string
 *             username:
 *               type: string
 *             email:
 *               type: string
 *             bio:
 *               type: string
 *             avatarUrl:
 *               type: string
 *             location:
 *               type: string
 *             status:
 *               type: string
 *             isVerified:
 *               type: boolean
 *           description: Artist details
 *         createdAt:
 *           type: string
 *           format: date-time
 *           description: Creation date
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           description: Last update date
 *     
 *     LicenseAssignmentStats:
 *       type: object
 *       properties:
 *         totalAssignments:
 *           type: integer
 *           description: Total number of assignments
 *         activeAssignments:
 *           type: integer
 *           description: Number of active assignments
 *         revokedAssignments:
 *           type: integer
 *           description: Number of revoked assignments
 *         refundedAssignments:
 *           type: integer
 *           description: Number of refunded assignments
 *         personalAssignments:
 *           type: integer
 *           description: Number of personal assignments
 *         commercialAssignments:
 *           type: integer
 *           description: Number of commercial assignments
 *         exclusiveAssignments:
 *           type: integer
 *           description: Number of exclusive assignments
 *         totalRevenue:
 *           type: number
 *           description: Total revenue from active assignments
 */

/**
 * @openapi
 * /api/admin/license-assignments:
 *   get:
 *     summary: List all license assignments
 *     description: Get paginated list of all license assignments with filtering and sorting options
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Assignments
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of items per page
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [active, revoked, refunded]
 *         description: Filter by license status
 *       - in: query
 *         name: licenseType
 *         schema:
 *           type: string
 *           enum: [personal, commercial, exclusive]
 *         description: Filter by license type
 *       - in: query
 *         name: buyerId
 *         schema:
 *           type: string
 *         description: Filter by buyer ID
 *       - in: query
 *         name: artistId
 *         schema:
 *           type: string
 *         description: Filter by artist ID
 *       - in: query
 *         name: artworkId
 *         schema:
 *           type: string
 *         description: Filter by artwork ID
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         description: Search query (license type, currency, artwork title, buyer/artist username)
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, price, licenseType, status, assignedAt]
 *           default: createdAt
 *         description: Sort field
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: desc
 *         description: Sort order
 *     responses:
 *       200:
 *         description: License assignments fetched successfully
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
 *                   example: License assignments fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/LicenseAssignment'
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     total:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-assignments/{id}:
 *   get:
 *     summary: Get license assignment by ID
 *     description: Get detailed information about a specific license assignment
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Assignments
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: License assignment ID
 *     responses:
 *       200:
 *         description: License assignment fetched successfully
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
 *                   example: License assignment fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/LicenseAssignment'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: License assignment not found
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-assignments:
 *   post:
 *     summary: Create new license assignment
 *     description: Create a new license assignment for an artwork
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Assignments
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - artworkId
 *               - buyerId
 *               - artistId
 *               - licenseType
 *               - price
 *               - currency
 *             properties:
 *               artworkId:
 *                 type: string
 *                 description: Artwork ID
 *               buyerId:
 *                 type: string
 *                 description: Buyer ID
 *               artistId:
 *                 type: string
 *                 description: Artist ID
 *               licenseType:
 *                 type: string
 *                 enum: [personal, commercial, exclusive]
 *                 description: Type of license
 *               price:
 *                 type: number
 *                 minimum: 0
 *                 description: License price
 *               currency:
 *                 type: string
 *                 pattern: '^[A-Z]{3}$'
 *                 description: Currency code (e.g., USD)
 *               receiptUrl:
 *                 type: string
 *                 format: uri
 *                 description: Receipt URL (optional)
 *               validUntil:
 *                 type: string
 *                 format: date-time
 *                 description: License valid until date
 *               usageRights:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [print, digital, web, social_media, advertising, merchandise, broadcast, unlimited]
 *                 description: Array of usage rights
 *               restrictions:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [no_resale, attribution_required, no_modification, no_commercial, territory_restricted, time_limited]
 *                 description: Array of restrictions
 *               maxCopies:
 *                 type: number
 *                 minimum: 1
 *                 description: Maximum number of copies allowed
 *               maxPrintSize:
 *                 type: string
 *                 description: Maximum print size allowed
 *               territory:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Allowed territories
 *               distributionChannels:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Allowed distribution channels
 *               attributionRequired:
 *                 type: boolean
 *                 default: false
 *                 description: Whether attribution is required
 *               attributionText:
 *                 type: string
 *                 maxLength: 200
 *                 description: Custom attribution text
 *               commercialUseAllowed:
 *                 type: boolean
 *                 default: false
 *                 description: Whether commercial use is allowed
 *               resaleAllowed:
 *                 type: boolean
 *                 default: false
 *                 description: Whether resale is allowed
 *               modificationAllowed:
 *                 type: boolean
 *                 default: false
 *                 description: Whether modification is allowed
 *               notes:
 *                 type: string
 *                 maxLength: 500
 *                 description: Additional notes
 *     responses:
 *       201:
 *         description: License assignment created successfully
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
 *                   example: License assignment created successfully
 *                 data:
 *                   $ref: '#/components/schemas/LicenseAssignment'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: Artwork, buyer, or artist not found
 *       409:
 *         description: License assignment already exists
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-assignments/{id}:
 *   put:
 *     summary: Update license assignment
 *     description: Update an existing license assignment
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Assignments
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: License assignment ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               licenseType:
 *                 type: string
 *                 enum: [personal, commercial, exclusive]
 *                 description: Type of license
 *               price:
 *                 type: number
 *                 minimum: 0
 *                 description: License price
 *               currency:
 *                 type: string
 *                 pattern: '^[A-Z]{3}$'
 *                 description: Currency code
 *               status:
 *                 type: string
 *                 enum: [active, revoked, refunded]
 *                 description: License status
 *               receiptUrl:
 *                 type: string
 *                 format: uri
 *                 description: Receipt URL
 *               validUntil:
 *                 type: string
 *                 format: date-time
 *                 description: License valid until date
 *               isPerpetual:
 *                 type: boolean
 *                 description: Whether license is perpetual
 *               autoRenew:
 *                 type: boolean
 *                 description: Whether license auto-renews
 *               usageRights:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [print, digital, web, social_media, advertising, merchandise, broadcast, unlimited]
 *                 description: Array of usage rights
 *               restrictions:
 *                 type: array
 *                 items:
 *                   type: string
 *                   enum: [no_resale, attribution_required, no_modification, no_commercial, territory_restricted, time_limited]
 *                 description: Array of restrictions
 *               maxCopies:
 *                 type: number
 *                 minimum: 1
 *                 description: Maximum number of copies allowed
 *               maxPrintSize:
 *                 type: string
 *                 description: Maximum print size allowed
 *               territory:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Allowed territories
 *               distributionChannels:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Allowed distribution channels
 *               attributionRequired:
 *                 type: boolean
 *                 description: Whether attribution is required
 *               attributionText:
 *                 type: string
 *                 maxLength: 200
 *                 description: Custom attribution text
 *               commercialUseAllowed:
 *                 type: boolean
 *                 description: Whether commercial use is allowed
 *               resaleAllowed:
 *                 type: boolean
 *                 description: Whether resale is allowed
 *               modificationAllowed:
 *                 type: boolean
 *                 description: Whether modification is allowed
 *               notes:
 *                 type: string
 *                 maxLength: 500
 *                 description: Additional notes
 *     responses:
 *       200:
 *         description: License assignment updated successfully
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
 *                   example: License assignment updated successfully
 *                 data:
 *                   $ref: '#/components/schemas/LicenseAssignment'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: License assignment not found
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-assignments/{id}:
 *   delete:
 *     summary: Delete license assignment
 *     description: Delete a license assignment
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Assignments
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: License assignment ID
 *     responses:
 *       200:
 *         description: License assignment deleted successfully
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
 *                   example: License assignment deleted successfully
 *                 data:
 *                   type: null
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: License assignment not found
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-assignments/artwork/{artworkId}:
 *   get:
 *     summary: Get license assignments by artwork
 *     description: Get all license assignments for a specific artwork
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Assignments
 *     parameters:
 *       - in: path
 *         name: artworkId
 *         required: true
 *         schema:
 *           type: string
 *         description: Artwork ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of items per page
 *     responses:
 *       200:
 *         description: Artwork license assignments fetched successfully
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
 *                   example: Artwork license assignments fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/LicenseAssignment'
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     total:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-assignments/buyer/{buyerId}:
 *   get:
 *     summary: Get license assignments by buyer
 *     description: Get all license assignments for a specific buyer
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Assignments
 *     parameters:
 *       - in: path
 *         name: buyerId
 *         required: true
 *         schema:
 *           type: string
 *         description: Buyer ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of items per page
 *     responses:
 *       200:
 *         description: Buyer license assignments fetched successfully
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
 *                   example: Buyer license assignments fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/LicenseAssignment'
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     total:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-assignments/stats:
 *   get:
 *     summary: Get license assignment statistics
 *     description: Get comprehensive license assignment statistics and analytics
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Assignments
 *     responses:
 *       200:
 *         description: License assignment statistics fetched successfully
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
 *                   example: License assignment statistics fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/LicenseAssignmentStats'
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

export { };
