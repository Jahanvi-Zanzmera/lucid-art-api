/**
 * @openapi
 * tags:
 *   - name: Luci AI
 *     description: Luci AI chatbot and vector database endpoints
 */

/**
 * @openapi
 * /api/luci/chat:
 *   post:
 *     summary: Chat with Luci AI (public endpoint)
 *     description: Main chat endpoint for interacting with Luci AI. Supports streaming, chat history, and RAG-based context retrieval
 *     tags:
 *       - Luci AI
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - message
 *               - userId
 *             properties:
 *               message:
 *                 type: string
 *                 description: User message to Luci
 *                 example: "Hello Luci!"
 *               userId:
 *                 type: string
 *                 description: Account ID, which needs a matching token, or a random guest ID
 *                 example: "user123"
 *               role:
 *                 type: string
 *                 enum: [artist, buyer, guest]
 *                 description: User role
 *               stream:
 *                 type: boolean
 *                 description: Enable streaming response
 *                 default: false
 *               includeHistory:
 *                 type: boolean
 *                 description: Include chat history in context
 *                 default: false
 *               useRAG:
 *                 type: boolean
 *                 description: Use vector DB context retrieval
 *                 default: true
 *     responses:
 *       200:
 *         description: Chat response generated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 response:
 *                   type: string
 *                 intent:
 *                   type: object
 *                   properties:
 *                     intent:
 *                       type: string
 *                     confidence:
 *                       type: number
 *                 sessionId:
 *                   type: string
 *                 metadata:
 *                   type: object
 *       400:
 *         description: Invalid request
 */

/**
 * @openapi
 * /api/luci/chat/auth:
 *   post:
 *     summary: Chat with Luci AI (authenticated)
 *     description: Authenticated chat endpoint that automatically extracts user data from JWT token
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Luci AI
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - message
 *             properties:
 *               message:
 *                 type: string
 *                 description: User message to Luci
 *               stream:
 *                 type: boolean
 *                 default: false
 *               includeHistory:
 *                 type: boolean
 *                 default: false
 *               useRAG:
 *                 type: boolean
 *                 default: true
 *     responses:
 *       200:
 *         description: Chat response generated successfully
 *       401:
 *         description: Unauthorized
 */

/**
 * @openapi
 * /api/luci/admin/chat:
 *   post:
 *     summary: Admin-specific chat with Luci AI (admin only)
 *     description: Chat endpoint with access to platform analytics, revenue data, user statistics, and admin-specific queries
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Luci AI
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - message
 *             properties:
 *               message:
 *                 type: string
 *                 description: Admin query
 *                 example: "How are we doing today?"
 *               includeHistory:
 *                 type: boolean
 *                 default: false
 *     responses:
 *       200:
 *         description: Admin chat response
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 response:
 *                   type: string
 *                 suggestions:
 *                   type: array
 *                   items:
 *                     type: string
 *                 intent:
 *                   type: string
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/session/{userId}:
 *   get:
 *     summary: Get user's chat session
 *     description: Retrieves the current chat session for a user. Account ids need the token of that account or of an admin. Guest ids need no token.
 *     tags:
 *       - Luci AI
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Session retrieved successfully
 *   delete:
 *     summary: Clear user's chat session
 *     description: Clears the chat session and history for a user
 *     tags:
 *       - Luci AI
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Session cleared successfully
 */

/**
 * @openapi
 * /api/luci/session/{userId}/history:
 *   get:
 *     summary: Get user's chat history
 *     description: Retrieves the complete chat history for a user. Account ids need the token of that account or of an admin. Guest ids need no token.
 *     tags:
 *       - Luci AI
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: History retrieved successfully
 */

/**
 * @openapi
 * /api/luci/threads/{userId}:
 *   get:
 *     summary: Get conversation threads for user
 *     description: Retrieves all conversation threads for a user. Account ids need the token of that account or of an admin. Guest ids need no token.
 *     tags:
 *       - Luci AI
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Threads retrieved successfully
 */

/**
 * @openapi
 * /api/luci/history/{userId}:
 *   get:
 *     summary: Get persistent chat history
 *     description: Retrieves persistent chat history from database. Account ids need the token of that account or of an admin. Guest ids need no token.
 *     tags:
 *       - Luci AI
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: History retrieved successfully
 */

/**
 * @openapi
 * /api/luci/admin/chat-users:
 *   get:
 *     summary: Get all users who have chatted with Luci (admin only)
 *     description: Returns a list of all users who have interacted with Luci AI
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: Users list retrieved successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/admin/chat-history:
 *   get:
 *     summary: Get all users' chat history (admin only)
 *     description: Retrieves chat history for all users - admin monitoring
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: All chat history retrieved
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/admin/quick-actions:
 *   get:
 *     summary: Get admin quick actions (admin only)
 *     description: Returns suggested quick actions for admin
 *     security:
 *       - bearerAuth: []
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: Quick actions retrieved
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/track:
 *   post:
 *     summary: Track user activity
 *     description: Records user activity for behavior analysis and personalization
 *     tags:
 *       - Luci AI
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               userId:
 *                 type: string
 *               activity:
 *                 type: string
 *               metadata:
 *                 type: object
 *     responses:
 *       200:
 *         description: Activity tracked successfully
 */

/**
 * @openapi
 * /api/luci/behavior/{userId}:
 *   get:
 *     summary: Get user behavior analytics
 *     description: Returns behavioral patterns and preferences for personalization. Account ids need the token of that account or of an admin. Guest ids need no token.
 *     tags:
 *       - Luci AI
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Behavior data retrieved
 */

/**
 * @openapi
 * /api/luci/behavior/{userId}/tone-preference:
 *   put:
 *     summary: Update user's tone preference
 *     description: Updates the preferred conversational tone for Luci AI. Account ids need the token of that account or of an admin. Guest ids need no token.
 *     tags:
 *       - Luci AI
 *     parameters:
 *       - in: path
 *         name: userId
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
 *               tonePreference:
 *                 type: string
 *                 enum: [professional, casual, friendly]
 *     responses:
 *       200:
 *         description: Preference updated
 */

/**
 * @openapi
 * /api/luci/recommendations/{userId}:
 *   get:
 *     summary: Get AI-powered recommendations
 *     description: Returns personalized recommendations based on user behavior and preferences. Account ids need the token of that account or of an admin. Guest ids need no token.
 *     tags:
 *       - Luci AI
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Recommendations retrieved
 */

/**
 * @openapi
 * /api/luci/qdrant/init:
 *   post:
 *     summary: Initialize Qdrant vector database (admin only)
 *     description: Sets up Qdrant collections and indexes
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: Qdrant initialized successfully
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/qdrant/recreate:
 *   post:
 *     summary: Recreate Qdrant collections (admin only)
 *     description: Drops and recreates all Qdrant collections (WARNING - destructive operation)
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: Collections recreated
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/qdrant/sync:
 *   post:
 *     summary: Sync MongoDB data to Qdrant (admin only)
 *     description: Synchronizes all artwork and user data from MongoDB to Qdrant vector DB
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: Sync completed
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/qdrant/status:
 *   get:
 *     summary: Get Qdrant status (admin only)
 *     description: Returns connection status, collection info, and sync statistics
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: Status retrieved
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/categories/sync:
 *   post:
 *     summary: Sync categories to Qdrant (admin only)
 *     description: Synchronizes artwork categories to vector database for semantic search
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: Categories synced
 *       403:
 *         description: The signed-in user is not an admin
 */

/**
 * @openapi
 * /api/luci/categories:
 *   get:
 *     summary: Get all categories
 *     description: Returns all artwork categories
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: Categories retrieved
 */

/**
 * @openapi
 * /api/luci/categories/search:
 *   post:
 *     summary: Search categories semantically
 *     description: Performs semantic search on categories using vector similarity
 *     tags:
 *       - Luci AI
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               query:
 *                 type: string
 *               limit:
 *                 type: number
 *     responses:
 *       200:
 *         description: Search results
 */

/**
 * @openapi
 * /api/luci/categories/recreate:
 *   post:
 *     summary: Recreate category collection (admin only)
 *     description: Recreates the category collection in Qdrant
 *     tags:
 *       - Luci AI
 *     responses:
 *       200:
 *         description: Collection recreated
 *       403:
 *         description: The signed-in user is not an admin
 */

export { };
