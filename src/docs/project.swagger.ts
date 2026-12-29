/**
 * @openapi
 * components:
 *   schemas:
 *     Project:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           example: 66f0f6d8c8d4e2a1b2c3d4e5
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
 *         artworkIds:
 *           type: array
 *           items:
 *             type: string
 *         coverArtworkId:
 *           type: string
 *         status:
 *           type: string
 *           enum: [draft, published, archived]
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
 *     CreateProjectRequest:
 *       type: object
 *       required: [title]
 *       properties:
 *         title:
 *           type: string
 *           example: My 2025 Collection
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
 *         artworkIds:
 *           type: array
 *           items:
 *             type: string
 *         coverArtworkId:
 *           type: string
 *         status:
 *           type: string
 *           enum: [draft, published, archived]
 *     UpdateProjectRequest:
 *       type: object
 *       properties:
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
 *         artworkIds:
 *           type: array
 *           items:
 *             type: string
 *         coverArtworkId:
 *           type: string
 *         status:
 *           type: string
 *           enum: [draft, published, archived]
 */

/**
 * @openapi
 * /api/artist/projects:
 *   get:
 *     summary: List projects for the authenticated artist
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Project
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         description: Optional search by title/description
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [draft, published, archived]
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
 *     responses:
 *       200:
 *         description: Projects fetched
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
 *                         $ref: '#/components/schemas/Project'
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     total:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *   post:
 *     summary: Create a new project (artist only)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Project
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateProjectRequest'
 *     responses:
 *       201:
 *         description: Project created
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
 *                   $ref: '#/components/schemas/Project'
 */

/**
 * @openapi
 * /api/artist/projects/{projectId}:
 *   patch:
 *     summary: Update a project (artist only)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Project
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/UpdateProjectRequest'
 *     responses:
 *       200:
 *         description: Project updated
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
 *                   $ref: '#/components/schemas/Project'
 *   delete:
 *     summary: Delete a project (artist only)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Project
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Project deleted
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 */

/**
 * @openapi
 * /api/artist/projects/{projectId}/archive:
 *   post:
 *     summary: Archive a project and all associated artworks (artist only)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Project
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Project archived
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
 *                     projectId:
 *                       type: string
 *                     archivedArtworks:
 *                       type: number
 *       400:
 *         description: Invalid request or project already archived
 *       404:
 *         description: Project not found
 */

/**
 * @openapi
 * /api/artist/projects/{projectId}/unarchive:
 *   post:
 *     summary: Unarchive a project and all associated artworks (artist only)
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Project
 *     parameters:
 *       - in: path
 *         name: projectId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Project unarchived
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
 *                     projectId:
 *                       type: string
 *                     unarchivedArtworks:
 *                       type: number
 *       400:
 *         description: Invalid request or project is not archived
 *       404:
 *         description: Project not found
 */

export { };

