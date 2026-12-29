/**
 * @swagger
 * /api/common/artworks/{artworkId}:
 *   get:
 *     summary: Get detailed artwork information
 *     description: Retrieves detailed artwork information including similar artworks and other artworks by the same artist. This endpoint can be used by all user types (admin, artist, buyer) or even unauthenticated users.
 *     tags:
 *       - Artwork
 *     parameters:
 *       - in: path
 *         name: artworkId
 *         required: true
 *         schema:
 *           type: string
 *         description: The ID of the artwork to retrieve
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Artwork details retrieved successfully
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
 *                   example: Artwork details retrieved successfully
 *                 data:
 *                   type: object
 *                   properties:
 *                     artwork:
 *                       $ref: '#/components/schemas/Artwork'
 *                     similarArtworks:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Artwork'
 *                     artistArtworks:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Artwork'
 *       400:
 *         description: Invalid artwork ID format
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
 *                   example: Invalid artwork ID format
 *                 data:
 *                   type: null
 *       404:
 *         description: Artwork not found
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
 *                   example: Artwork not found
 *                 data:
 *                   type: null
 *       500:
 *         description: Internal server error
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
 *                   example: Internal server error
 *                 data:
 *                   type: null
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     ArtworkAsset:
 *       type: object
 *       properties:
 *         type:
 *           type: string
 *           enum: [image, video]
 *           example: image
 *         key:
 *           type: string
 *           example: artworks/123456/main.jpg
 *         url:
 *           type: string
 *           example: https://storage.example.com/artworks/123456/main.jpg
 *         mimeType:
 *           type: string
 *           example: image/jpeg
 *         width:
 *           type: number
 *           example: 1920
 *         height:
 *           type: number
 *           example: 1080
 *         sizeBytes:
 *           type: number
 *           example: 2048000
 *         originalFilename:
 *           type: string
 *           example: my-artwork.jpg
 *         watermarkedUrl:
 *           type: string
 *           example: https://storage.example.com/artworks/123456/watermarked.jpg
 *     
 *     Artist:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           example: 60d21b4667d0d8992e610c85
 *         username:
 *           type: string
 *           example: artistname
 *         email:
 *           type: string
 *           example: artist@example.com
 *         bio:
 *           type: string
 *           example: Professional artist with 10+ years of experience
 *         avtarUrl:
 *           type: string
 *           example: https://storage.example.com/avatars/artist123.jpg
 *         location:
 *           type: string
 *           example: New York, USA
 *         status:
 *           type: string
 *           enum: [active, suspended, pending]
 *           example: active
 *         isVerified:
 *           type: boolean
 *           example: true
 *         createdAt:
 *           type: string
 *           format: date-time
 *           example: 2023-01-15T12:00:00Z
 *     
 *     Artwork:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           example: 60d21b4667d0d8992e610c85
 *         title:
 *           type: string
 *           example: Sunset at the Beach
 *         description:
 *           type: string
 *           example: A beautiful sunset captured at the beach
 *         categories:
 *           type: array
 *           items:
 *             type: string
 *           example: [Nature, Landscape]
 *         tags:
 *           type: array
 *           items:
 *             type: string
 *           example: [sunset, beach, ocean]
 *         assets:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/ArtworkAsset'
 *         primaryAssetIndex:
 *           type: number
 *           example: 0
 *         orientation:
 *           type: string
 *           enum: [landscape, portrait, square, panorama]
 *           example: landscape
 *         style:
 *           type: array
 *           items:
 *             type: string
 *           example: [Realistic, Vibrant]
 *         mood:
 *           type: array
 *           items:
 *             type: string
 *           example: [Peaceful, Serene]
 *         status:
 *           type: string
 *           enum: [draft, published, flagged, removed]
 *           example: published
 *         allowPrint:
 *           type: boolean
 *           example: true
 *         minPrintPrice:
 *           type: number
 *           example: 29.99
 *         viewsCount:
 *           type: number
 *           example: 1250
 *         savesCount:
 *           type: number
 *           example: 45
 *         artist:
 *           $ref: '#/components/schemas/Artist'
 *         createdAt:
 *           type: string
 *           format: date-time
 *           example: 2023-01-15T12:00:00Z
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           example: 2023-01-15T12:00:00Z
 */
