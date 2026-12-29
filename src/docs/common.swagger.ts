/**
 * @openapi
 * tags:
 *   - name: Common
 *     description: Common endpoints accessible by all authenticated users
 */

/**
 * @openapi
 * /api/common/artwork/{artworkId}:
 *   get:
 *     summary: Get artwork details by ID
 *     description: Returns comprehensive artwork details including artist info, license configurations, and statistical data
 *     tags:
 *       - Common
 *     parameters:
 *       - in: path
 *         name: artworkId
 *         required: true
 *         schema:
 *           type: string
 *         description: MongoDB ObjectId of the artwork
 *     responses:
 *       200:
 *         description: Artwork details fetched successfully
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
 *                 data:
 *                   type: object
 *       404:
 *         description: Artwork not found
 *       400:
 *         description: Invalid artwork ID format
 */

/**
 * @openapi
 * /api/common/statistics:
 *   get:
 *     summary: Get role-based statistics
 *     description: Returns statistics relevant to the authenticated user's role (artist, buyer, or admin)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Common
 *     responses:
 *       200:
 *         description: Statistics fetched successfully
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
 *                 data:
 *                   type: object
 *       401:
 *         description: Unauthorized - Authentication required
 */

/**
 * @openapi
 * /api/common/upload/presigned-url:
 *   post:
 *     summary: Generate presigned URL for direct S3 upload
 *     description: Creates a presigned URL for uploading files directly to S3
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Common
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fileName:
 *                 type: string
 *                 example: "artwork.jpg"
 *               fileType:
 *                 type: string
 *                 example: "image/jpeg"
 *               fileSize:
 *                 type: number
 *                 example: 1048576
 *     responses:
 *       200:
 *         description: Presigned URL generated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 uploadUrl:
 *                   type: string
 *                 key:
 *                   type: string
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/common/upload/multipart/init:
 *   post:
 *     summary: Initialize multipart upload for large files
 *     description: Starts a multipart upload session for files larger than 5MB
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Common
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               fileName:
 *                 type: string
 *               fileType:
 *                 type: string
 *               fileSize:
 *                 type: number
 *     responses:
 *       200:
 *         description: Multipart upload initialized
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 uploadId:
 *                   type: string
 *                 key:
 *                   type: string
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/common/upload/multipart/part-url:
 *   post:
 *     summary: Generate presigned URL for a single multipart upload part
 *     description: Creates a presigned URL for uploading a specific part in a multipart upload
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Common
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               uploadId:
 *                 type: string
 *               key:
 *                 type: string
 *               partNumber:
 *                 type: number
 *     responses:
 *       200:
 *         description: Part URL generated successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/common/upload/multipart/part-urls-batch:
 *   post:
 *     summary: Generate presigned URLs for multiple multipart upload parts
 *     description: Creates presigned URLs for multiple parts in batch for efficient multipart uploads
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Common
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               uploadId:
 *                 type: string
 *               key:
 *                 type: string
 *               parts:
 *                 type: array
 *                 items:
 *                   type: number
 *     responses:
 *       200:
 *         description: Part URLs generated successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/common/upload/multipart/complete:
 *   post:
 *     summary: Complete multipart upload
 *     description: Finalizes a multipart upload by combining all uploaded parts
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Common
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               uploadId:
 *                 type: string
 *               key:
 *                 type: string
 *               parts:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     ETag:
 *                       type: string
 *                     PartNumber:
 *                       type: number
 *     responses:
 *       200:
 *         description: Upload completed successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/common/upload/multipart/abort:
 *   post:
 *     summary: Abort multipart upload
 *     description: Cancels an ongoing multipart upload and cleans up uploaded parts
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Common
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               uploadId:
 *                 type: string
 *               key:
 *                 type: string
 *     responses:
 *       200:
 *         description: Upload aborted successfully
 *       401:
 *         description: Unauthorized
 */

export { };
