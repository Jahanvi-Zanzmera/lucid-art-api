/**
 * @openapi
 * tags:
 *   - name: Database
 *     description: Read-only database inspection for admins
 */

/**
 * @openapi
 * /api/db/collections:
 *   get:
 *     summary: List the database collections (admin only)
 *     description: Collections that hold account secrets are never returned
 *     tags:
 *       - Database
 *     responses:
 *       200:
 *         description: Success
 *       401:
 *         description: Missing token
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/db/collections/{collectionName}:
 *   get:
 *     summary: Read documents of a collection (admin only)
 *     description: Collections that hold account secrets are never returned
 *     tags:
 *       - Database
 *     parameters:
 *       - in: path
 *         name: collectionName
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Success
 *       401:
 *         description: Missing token
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/db/stats:
 *   get:
 *     summary: Get database statistics (admin only)
 *     description: Collections that hold account secrets are never returned
 *     tags:
 *       - Database
 *     responses:
 *       200:
 *         description: Success
 *       401:
 *         description: Missing token
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/db/collections:
 *   get:
 *     summary: List the database collections (admin only)
 *     description: Collections that hold account secrets are never returned
 *     tags:
 *       - Database
 *     responses:
 *       200:
 *         description: Success
 *       401:
 *         description: Missing token
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/db/collections/{collectionName}:
 *   get:
 *     summary: Read documents of a collection (admin only)
 *     description: Collections that hold account secrets are never returned
 *     tags:
 *       - Database
 *     parameters:
 *       - in: path
 *         name: collectionName
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Success
 *       401:
 *         description: Missing token
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/db/stats:
 *   get:
 *     summary: Get database statistics (admin only)
 *     description: Collections that hold account secrets are never returned
 *     tags:
 *       - Database
 *     responses:
 *       200:
 *         description: Success
 *       401:
 *         description: Missing token
 *       403:
 *         description: The signed-in user is not an admin
 */

export { };
