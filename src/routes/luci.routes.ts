import { Router } from 'express';
import { adminChat, authenticatedChat, chat, getAdminQuickActions } from '../controller/luci/chat.controller';
import {
    getAllCategories,
    getQdrantStatus,
    initQdrant,
    recreateCategoryCollection,
    recreateQdrantCollections,
    searchCategory,
    syncCategoriesToQdrant,
    syncToQdrant,
} from '../controller/luci/knowledge.controller';
import {
    clearSession,
    getAllUsersHistory,
    getChatUsers,
    getConversationThreads,
    getHistory,
    getPersistentHistory,
    getRecommendations,
    getSession,
    getUserBehavior,
    trackActivity,
    updateTonePreference,
} from '../controller/luci/session.controller';
import { chatLimiter } from '../middleware/security';
import {
    authenticateToken,
    authorizeBodyUserId,
    authorizeParamUserId,
    authorizeRoles,
    optionalAuth,
} from '../middleware/utils/authMiddleware';
import { data as dbRoutes } from './db.routes';

const router = Router();

const adminOnly = [authenticateToken, authorizeRoles('admin')];
const ownBodyUser = [optionalAuth, authorizeBodyUserId];
const ownParamUser = [optionalAuth, authorizeParamUserId];

// Request and response formats are documented in src/docs/luci.swagger.ts

// chat
router.post('/chat', chatLimiter, ownBodyUser, chat);
router.post('/chat/auth', chatLimiter, authenticateToken, authenticatedChat);
router.post('/admin/chat', chatLimiter, adminOnly, adminChat);
router.get('/admin/quick-actions', adminOnly, getAdminQuickActions);

// sessions and history
router.get('/session/:userId', ownParamUser, getSession);
router.delete('/session/:userId', ownParamUser, clearSession);
router.get('/session/:userId/history', ownParamUser, getHistory);
router.get('/threads/:userId', ownParamUser, getConversationThreads);
router.get('/history/:userId', ownParamUser, getPersistentHistory);
router.get('/admin/chat-users', adminOnly, getChatUsers);
router.get('/admin/chat-history', adminOnly, getAllUsersHistory);

// personalisation
router.post('/track', chatLimiter, ownBodyUser, trackActivity);
router.get('/behavior/:userId', ownParamUser, getUserBehavior);
router.put('/behavior/:userId/tone-preference', ownParamUser, updateTonePreference);
router.get('/recommendations/:userId', ownParamUser, getRecommendations);

// vector database
router.post('/qdrant/init', adminOnly, initQdrant);
router.post('/qdrant/recreate', adminOnly, recreateQdrantCollections);
router.post('/qdrant/sync', adminOnly, syncToQdrant);
router.get('/qdrant/status', adminOnly, getQdrantStatus);

// artwork categories
router.get('/categories', getAllCategories);
router.post('/categories/search', chatLimiter, searchCategory);
router.post('/categories/sync', adminOnly, syncCategoriesToQdrant);
router.post('/categories/recreate', adminOnly, recreateCategoryCollection);

router.use('/db', dbRoutes);

export const data = router;
export default router;
