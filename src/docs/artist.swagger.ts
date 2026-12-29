/**
 * @openapi
 * components:
 *   schemas:
 *     ArtworkAsset:
 *       type: object
 *       properties:
 *         type:
 *           type: string
 *           enum: [image, video]
 *         key:
 *           type: string
 *           example: uploads/2025/09/skyline/original.png
 *         url:
 *           type: string
 *           format: uri
 *         mimeType:
 *           type: string
 *           example: image/png
 *         width:
 *           type: integer
 *           example: 4096
 *         height:
 *           type: integer
 *           example: 4096
 *         durationSeconds:
 *           type: number
 *           example: 3.2
 *         thumbnailUrl:
 *           type: string
 *           format: uri
 *         sizeBytes:
 *           type: integer
 *         checksum:
 *           type: string
 *         originalFilename:
 *           type: string
 *     LicenseOptions:
 *       type: object
 *       properties:
 *         type:
 *           type: string
 *           example: web
 *         price:
 *           type: number
 *           example: 29.99
 *         currency:
 *           type: string
 *           example: USD
 *     CreateArtworkRequest:
 *       type: object
 *       required: [title]
 *       properties:
 *         title:
 *           type: string
 *           example: Neon Skyline
 *         description:
 *           type: string
 *         categories:
 *           type: array
 *           items:
 *             type: string
 *         tags:
 *           type: array
 *           items:
 *             type: string
 *         assets:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/ArtworkAsset'
 *         primaryAssetIndex:
 *           type: integer
 *           minimum: 0
 *         orientation:
 *           type: string
 *           enum: [landscape, portrait, square, panorama]
 *         licenseOptions:
 *           $ref: '#/components/schemas/LicenseOptions'
 *         allowPrint:
 *           type: boolean
 *         minPrintPrice:
 *           type: number
 *     Artwork:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         artistId:
 *           type: string
 *         title:
 *           type: string
 *         description:
 *           type: string
 *         categories:
 *           type: array
 *           items:
 *             type: string
 *         tags:
 *           type: array
 *           items:
 *             type: string
 *         assets:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/ArtworkAsset'
 *         primaryAssetIndex:
 *           type: integer
 *         orientation:
 *           type: string
 *           enum: [landscape, portrait, square, panorama]
 *         status:
 *           type: string
 *           enum: [draft, published, flagged, removed]
 *         licenseOptions:
 *           $ref: '#/components/schemas/LicenseOptions'
 *         allowPrint:
 *           type: boolean
 *         minPrintPrice:
 *           type: number
 *         viewsCount:
 *           type: number
 *         savesCount:
 *           type: number
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 */

/**
 * @openapi
 * /api/artist/artworks:
 *   get:
 *     summary: List my artworks (artist)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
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
 *   post:
 *     summary: Create artwork with file upload
 *     description: Creates a new artwork for the authenticated artist with multiple file uploads (images and videos) to AWS S3.
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - title
 *               - files
 *             properties:
 *               files:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *                 description: Multiple image or video files (max 20 files, 100MB each)
 *               title:
 *                 type: string
 *                 example: Neon Skyline
 *                 description: Artwork title (1-140 characters)
 *               description:
 *                 type: string
 *                 example: A vibrant digital painting of a futuristic cityscape
 *                 description: Artwork description (max 2000 characters)
 *               categories:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: ["digital-art", "cityscape"]
 *                 description: Category tags (max 20 items)
 *               tags:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: ["neon", "futuristic", "urban"]
 *                 description: Tag strings (max 30 items)
 *               orientation:
 *                 type: string
 *                 enum: [landscape, portrait, square, panorama]
 *                 example: landscape
 *                 description: Image orientation
 *               license:
 *                 type: string
 *                 enum: [Commercial, Personal]
 *                 example: Commercial
 *                 description: License type
 *               style:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: ["Digital", "Cyberpunk"]
 *                 description: Style tags (max 10 items)
 *               mood:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: ["Energetic", "Futuristic"]
 *                 description: Mood tags (max 10 items)
 *               projectId:
 *                 type: string
 *                 example: 66f0f6d8c8d4e2a1b2c3d4e5
 *                 description: MongoDB ObjectId reference to Project
 *               allowPrint:
 *                 type: boolean
 *                 example: true
 *                 description: Allow print option
 *               minPrintPrice:
 *                 type: number
 *                 example: 29.99
 *                 description: Minimum print price
 *     responses:
 *       201:
 *         description: Artwork created successfully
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
 *                   example: Artwork created successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     artwork:
 *                       $ref: '#/components/schemas/Artwork'
 *                     uploadedFiles:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           key:
 *                             type: string
 *                             example: artworks/artist_id/artwork_id/uuid.jpg
 *                           url:
 *                             type: string
 *                             format: uri
 *                             example: https://bucket.s3.region.amazonaws.com/artworks/artist_id/artwork_id/uuid.jpg
 *                           originalName:
 *                             type: string
 *                             example: image.jpg
 *       400:
 *         description: Validation error or file upload error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Validation failed
 *                 errors:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       field:
 *                         type: string
 *                         example: title
 *                       message:
 *                         type: string
 *                         example: title is required
 *                 data:
 *                   type: null
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden (not an artist)
 *       500:
 *         description: S3 upload error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: false
 *                 message:
 *                   type: string
 *                   example: Failed to upload files to storage
 *                 error:
 *                   type: string
 *                   example: AWS S3 error details
 *                 data:
 *                   type: null
 */

/**
 * @openapi
 * /api/artist/artworks/{artworkId}:
 *   patch:
 *     summary: Update an artwork (artist)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: artworkId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateArtworkRequest'
 *     responses:
 *       200:
 *         description: Artwork updated
 *   delete:
 *     summary: Delete an artwork (artist)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: artworkId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Artwork deleted
 */

/**
 * @openapi
 * /api/artist/artworks/bulk-delete:
 *   post:
 *     summary: Bulk delete artworks
 *     description: Deletes multiple artworks at once
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               artworkIds:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Artworks deleted successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/artworks/{artworkId}/status:
 *   patch:
 *     summary: Update artwork status
 *     description: Updates the publication status of an artwork (draft, published, etc.)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: artworkId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [draft, published]
 *     responses:
 *       200:
 *         description: Status updated successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/artworks/{artworkId}/assets/{assetId}:
 *   patch:
 *     summary: Update a single asset in multi-asset artwork
 *     description: Updates a single asset (image/video) within an artwork
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: artworkId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: assetId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Asset updated successfully
 *       401:
 *         description: Unauthorized
 *   delete:
 *     summary: Delete a single asset from artwork
 *     description: Removes a single asset from a multi-asset artwork
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: artworkId
 *         required: true
 *         schema:
 *           type: string
 *       - in: path
 *         name: assetId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Asset deleted successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/artwork/async:
 *   post:
 *     summary: Create artwork asynchronously (queue-based)
 *     description: Creates artwork using direct-to-S3 upload with background processing queue
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               description:
 *                 type: string
 *               s3Keys:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: S3 keys of pre-uploaded files
 *     responses:
 *       202:
 *         description: Artwork queued for creation
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 artworkId:
 *                   type: string
 *                 status:
 *                   type: string
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/artwork/{artworkId}/status:
 *   get:
 *     summary: Get async artwork creation status
 *     description: Checks the status of an asynchronously created artwork
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: artworkId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Status retrieved
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   enum: [processing, completed, failed]
 *                 progress:
 *                   type: number
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/projects:
 *   get:
 *     summary: List artist's projects
 *     description: Returns all projects created by the artist
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *       - in: query
 *         name: archived
 *         schema:
 *           type: boolean
 *     responses:
 *       200:
 *         description: Projects retrieved successfully
 *       401:
 *         description: Unauthorized
 *   post:
 *     summary: Create a new project
 *     description: Creates a new project/collection for organizing artworks
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               coverImage:
 *                 type: string
 *                 format: binary
 *     responses:
 *       201:
 *         description: Project created successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/projects/{projectId}:
 *   patch:
 *     summary: Update a project
 *     description: Updates project details
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               coverImage:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Project updated successfully
 *       401:
 *         description: Unauthorized
 *   delete:
 *     summary: Delete a project
 *     description: Permanently deletes a project
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Project deleted successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/projects/{projectId}/archive:
 *   post:
 *     summary: Archive a project
 *     description: Archives a project (soft delete)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Project archived successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/projects/{projectId}/unarchive:
 *   post:
 *     summary: Unarchive a project
 *     description: Restores an archived project
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Project unarchived successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/profile:
 *   put:
 *     summary: Update artist profile
 *     description: Updates artist profile including avatar and featured image
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               bio:
 *                 type: string
 *               avatar:
 *                 type: string
 *                 format: binary
 *                 description: Profile avatar image
 *               featuredImage:
 *                 type: string
 *                 format: binary
 *                 description: Featured header image or video
 *               socialLinks:
 *                 type: object
 *     responses:
 *       200:
 *         description: Profile updated successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/license-customization-requests:
 *   get:
 *     summary: List license customization requests
 *     description: Returns all license customization requests made by the artist
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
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
 *       - Artist
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               artworkId:
 *                 type: string
 *               requestDetails:
 *                 type: string
 *               customTerms:
 *                 type: object
 *     responses:
 *       201:
 *         description: Request created successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/sales-history:
 *   get:
 *     summary: Get sales history
 *     description: Returns the artist's complete sales history with revenue details
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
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
 *         description: Sales history retrieved successfully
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
 *                     sales:
 *                       type: array
 *                       items:
 *                         type: object
 *                     totalRevenue:
 *                       type: number
 *                     totalSales:
 *                       type: number
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/artist/invoices/{invoiceId}/download:
 *   get:
 *     summary: Download invoice PDF
 *     description: Downloads a PDF invoice for a specific sale
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Artist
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
 *       404:
 *         description: Invoice not found
 */

export { };

