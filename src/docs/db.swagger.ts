/**
 * @openapi
 * tags:
 *   - name: Database
 *     description: Database management and debugging endpoints (admin/development only)
 */

/**
 * @openapi
 * /api/db/health:
 *   get:
 *     summary: Database health check
 *     description: Checks MongoDB connection status and returns basic health information
 *     tags:
 *       - Database
 *     responses:
 *       200:
 *         description: Database is healthy
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 status:
 *                   type: string
 *                   enum: [connected, disconnected]
 *                 message:
 *                   type: string
 *       503:
 *         description: Database is unhealthy
 */

export { };
