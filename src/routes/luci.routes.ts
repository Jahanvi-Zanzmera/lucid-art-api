import { Router } from 'express';
import chatController, { getMongodbData } from '../controller/luci/luci.controller';
import { authenticateToken } from '../middleware/utils/authMiddleware';

const router = Router();



// ============================================================================
// MAIN CHAT API - Single unified endpoint for all chat functionality
// ============================================================================
/**
 * POST /api/luci/chat
 * 
 * Request Body:
 * {
 *   "message": "Hello Luci!",              // Required - user message
 *   "userId": "user123",                    // Required - logged in user ID
 *   "role": "artist" | "buyer" | "guest",   // Optional - user role
 *   "stream": false,                        // Optional - enable streaming
 *   "includeHistory": false,                // Optional - include chat history
 *   "useRAG": true                          // Optional - use vector DB context
 * }
 * 
 * Response:
 * {
 *   "success": true,
 *   "response": "Hey! I'm Luci...",
 *   "intent": { "intent": "general", "confidence": 0.95 },
 *   "sessionId": "user123",
 *   "metadata": { "role": "buyer", "interactionCount": 5, ... }
 * }
 */
router.post("/chat", chatController.chat);

/**
 * POST /api/luci/chat/auth
 *
 * Authenticated chat endpoint - Automatically extracts user data from JWT token
 *
 * Headers:
 * {
 *   "Authorization": "Bearer <JWT_TOKEN>",  // Required - JWT access token
 *   "Content-Type": "application/json"
 * }
 *
 * Request Body:
 * {
 *   "message": "Hello Luci!",              // Required - user message
 *   "stream": false,                        // Optional - enable streaming
 *   "includeHistory": false,                // Optional - include chat history
 *   "useRAG": true                          // Optional - use vector DB context
 * }
 *
 * Response:
 * {
 *   "success": true,
 *   "response": "Hey! I'm Luci...",
 *   "intent": { "intent": "general", "confidence": 0.95 },
 *   "sessionId": "user123",
 *   "metadata": { "role": "buyer", "interactionCount": 5, ... }
 * }
 */
router.post("/chat/auth", authenticateToken, chatController.authenticatedChat);


router.get("/session/:userId", chatController.getSession);
router.delete("/session/:userId", chatController.clearSession);
router.get("/session/:userId/history", chatController.getHistory);

// Persistent memory endpoints
router.get("/threads/:userId", chatController.getConversationThreads);
router.get("/history/:userId", chatController.getPersistentHistory);

router.get("/admin/chat-users", authenticateToken, chatController.getChatUsers);
router.get("/admin/chat-history", authenticateToken, chatController.getAllUsersHistory);

// ============================================================================
// ADMIN CHAT API - Admin-specific chatbot with analytics access
// ============================================================================
/**
 * POST /api/luci/admin/chat
 * 
 * Admin-specific chat endpoint with access to:
 * - Revenue and payment analytics
 * - User statistics and growth trends
 * - Artist and buyer performance metrics
 * - Content moderation status
 * - Platform health overview
 * - Report summaries
 * 
 * Request Body:
 * {
 *   "message": "How are we doing today?",    // Required - admin query
 *   "includeHistory": false                   // Optional - include chat history
 * }
 * 
 * Response:
 * {
 *   "success": true,
 *   "response": "📊 Platform Overview...",
 *   "suggestions": ["Revenue details", "User growth", ...],
 *   "intent": "platform_overview"
 * }
 */
router.post("/admin/chat", authenticateToken, chatController.adminChat);
router.get("/admin/quick-actions", authenticateToken, chatController.getAdminQuickActions);

router.post("/track", chatController.trackActivity);

router.get("/behavior/:userId", chatController.getUserBehavior);
router.put("/behavior/:userId/tone-preference", chatController.updateTonePreference);
router.get("/recommendations/:userId", chatController.getRecommendations);

router.post("/qdrant/init", chatController.initQdrant);
router.post("/qdrant/recreate", chatController.recreateQdrantCollections); 
router.post("/qdrant/sync", chatController.syncToQdrant);
router.get("/qdrant/status", chatController.getQdrantStatus);

router.post("/categories/sync", chatController.syncCategoriesToQdrant); 
router.get("/categories", chatController.getAllCategories); 
router.post("/categories/search", chatController.searchCategory); 
router.post("/categories/recreate", chatController.recreateCategoryCollection); 

router.get("/db/collections", getMongodbData.getAllCollections);
router.get("/db/collections/:collectionName", getMongodbData.getCollectionData);
router.get("/db/stats", getMongodbData.getDatabaseStats);

export const data = router;
export default router;