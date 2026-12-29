/**
 * @openapi
 * tags:
 *   - name: License Templates
 *     description: License template management endpoints (Admin only)
 */

/**
 * @openapi
 * components:
 *   schemas:
 *     LicenseTemplate:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: License template ID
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
 *           enum: [active, revoked, refunded, expired]
 *           description: License status
 *         receiptUrl:
 *           type: string
 *           description: Receipt URL
 *         validFrom:
 *           type: string
 *           format: date-time
 *           description: License valid from date
 *         validUntil:
 *           type: string
 *           format: date-time
 *           description: License valid until date
 *         isPerpetual:
 *           type: boolean
 *           description: Whether license is perpetual
 *         autoRenew:
 *           type: boolean
 *           description: Whether license auto-renews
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
 *         createdBy:
 *           type: object
 *           properties:
 *             id:
 *               type: string
 *             username:
 *               type: string
 *             email:
 *               type: string
 *           description: Admin who created the template
 *         isTemplate:
 *           type: boolean
 *           description: Whether this is a template
 *         templateName:
 *           type: string
 *           description: Template name
 *         description:
 *           type: string
 *           description: Template description
 *         createdAt:
 *           type: string
 *           format: date-time
 *           description: Creation date
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           description: Last update date
 *     
 *     LicenseTemplateStats:
 *       type: object
 *       properties:
 *         totalTemplates:
 *           type: integer
 *           description: Total number of templates
 *         activeTemplates:
 *           type: integer
 *           description: Number of active templates
 *         personalTemplates:
 *           type: integer
 *           description: Number of personal templates
 *         commercialTemplates:
 *           type: integer
 *           description: Number of commercial templates
 *         exclusiveTemplates:
 *           type: integer
 *           description: Number of exclusive templates
 *         templatesByType:
 *           type: array
 *           items:
 *             type: object
 *             properties:
 *               _id:
 *                 type: string
 *               count:
 *                 type: integer
 *           description: Templates grouped by type
 */

/**
 * @openapi
 * /api/admin/license-templates:
 *   get:
 *     summary: List all license templates
 *     description: Get paginated list of all license templates with filtering and sorting options
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Templates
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
 *           enum: [active, revoked, refunded, expired]
 *         description: Filter by license status
 *       - in: query
 *         name: licenseType
 *         schema:
 *           type: string
 *           enum: [personal, commercial, exclusive]
 *         description: Filter by license type
 *       - in: query
 *         name: isTemplate
 *         schema:
 *           type: boolean
 *         description: Filter by template status
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         description: Search query (template name, description, license type)
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           enum: [createdAt, updatedAt, price, licenseType, status, templateName]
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
 *         description: License templates fetched successfully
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
 *                   example: License templates fetched successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/LicenseTemplate'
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
 * /api/admin/license-templates/{id}:
 *   get:
 *     summary: Get license template by ID
 *     description: Get detailed information about a specific license template
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Templates
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: License template ID
 *     responses:
 *       200:
 *         description: License template fetched successfully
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
 *                   example: License template fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/LicenseTemplate'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: License template not found
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-templates:
 *   post:
 *     summary: Create new license template
 *     description: Create a new reusable license template
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Templates
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - licenseType
 *               - price
 *               - currency
 *               - templateName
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
 *                 description: Currency code (e.g., USD)
 *               templateName:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 100
 *                 description: Template name
 *               description:
 *                 type: string
 *                 maxLength: 500
 *                 description: Template description
 *               validUntil:
 *                 type: string
 *                 format: date-time
 *                 description: License valid until date
 *               isPerpetual:
 *                 type: boolean
 *                 default: false
 *                 description: Whether license is perpetual
 *               autoRenew:
 *                 type: boolean
 *                 default: false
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
 *     responses:
 *       201:
 *         description: License template created successfully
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
 *                   example: License template created successfully
 *                 data:
 *                   $ref: '#/components/schemas/LicenseTemplate'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       409:
 *         description: Template name already exists
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-templates/{id}:
 *   put:
 *     summary: Update license template
 *     description: Update an existing license template
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Templates
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: License template ID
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
 *               templateName:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 100
 *                 description: Template name
 *               description:
 *                 type: string
 *                 maxLength: 500
 *                 description: Template description
 *               status:
 *                 type: string
 *                 enum: [active, revoked, refunded, expired]
 *                 description: License status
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
 *     responses:
 *       200:
 *         description: License template updated successfully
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
 *                   example: License template updated successfully
 *                 data:
 *                   $ref: '#/components/schemas/LicenseTemplate'
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: License template not found
 *       409:
 *         description: Template name already exists
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-templates/{id}:
 *   delete:
 *     summary: Delete license template
 *     description: Delete a license template (only if not used in any assignments)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Templates
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: License template ID
 *     responses:
 *       200:
 *         description: License template deleted successfully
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
 *                   example: License template deleted successfully
 *                 data:
 *                   type: null
 *       400:
 *         description: Validation error
 *       401:
 *         description: Unauthorized
 *       404:
 *         description: License template not found
 *       409:
 *         description: Template is being used in license assignments
 *       500:
 *         description: Internal server error
 */

/**
 * @openapi
 * /api/admin/license-templates/stats:
 *   get:
 *     summary: Get license template statistics
 *     description: Get comprehensive license template statistics and analytics
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - License Templates
 *     responses:
 *       200:
 *         description: License template statistics fetched successfully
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
 *                   example: License template statistics fetched successfully
 *                 data:
 *                   $ref: '#/components/schemas/LicenseTemplateStats'
 *       401:
 *         description: Unauthorized
 *       500:
 *         description: Internal server error
 */

export { };
