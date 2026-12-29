import mongoose from 'mongoose';
import { CustomError } from '../../middleware/errorHandler';
import { BehavioralTracker } from '../../service/luci/chat/behavioral.tracker';
import { SessionManager } from '../../service/luci/chat/session.manager';
import { getAccountHistory, listAccountHistories, listChatUsers } from '../../service/luci/chatHistory.service';
import { luciMessageService } from '../../service/luci/message.service';
import RecommendationEngine from '../../service/luci/recommendation.engine';
import { sessionPersistenceService } from '../../service/luci/session-persistence.service';
import { luciHandler } from './luciHandler';

const INTERACTION_STYLES = ['professional', 'casual', 'friendly', 'sassy'] as const;
const MAX_PAGE_SIZE = 200;

const readNumber = (value: unknown, fallback: number, max: number) => {
    const parsed = parseInt(String(value), 10);
    return Number.isNaN(parsed) || parsed < 0 ? fallback : Math.min(parsed, max);
};

export const getSession = luciHandler(async (req, res) => {
    const session = await SessionManager.getSession(req.params.userId);
    res.json({
        success: true,
        session: {
            userId: session.userId,
            role: session.role,
            interactionCount: session.interactionCount,
            historyLength: session.history.length,
            artworksViewed: session.artworksViewed,
            searches: session.searches,
            lastActive: session.lastActive,
        },
    });
});

export const clearSession = luciHandler(async (req, res) => {
    SessionManager.clearSession(req.params.userId);
    // Without this the next message would restore the old session from the database
    await sessionPersistenceService.clearSession(req.params.userId);
    res.json({ success: true, message: 'Session cleared' });
});

export const getHistory = luciHandler(async (req, res) => {
    const { userId } = req.params;
    const history = mongoose.isObjectIdOrHexString(userId) ? await getAccountHistory(userId) : null;
    if (!history) throw new CustomError('User not found', 404);
    res.json({ success: true, ...history });
});

export const getConversationThreads = luciHandler(async (req, res) => {
    const { userId } = req.params;
    const [threads, stats] = await Promise.all([
        luciMessageService.getUserThreads(userId),
        luciMessageService.getConversationStats(userId),
    ]);
    res.json({ success: true, userId, threads, stats });
});

export const getPersistentHistory = luciHandler(async (req, res) => {
    const { userId } = req.params;
    const { threadId, limit, offset } = req.query;
    const history = await luciMessageService.getConversationHistory(userId, {
        threadId: typeof threadId === 'string' ? threadId : undefined,
        limit: readNumber(limit, 50, MAX_PAGE_SIZE),
        offset: readNumber(offset, 0, Number.MAX_SAFE_INTEGER),
    });
    res.json({ success: true, userId, history, count: history.length });
});

export const getChatUsers = luciHandler(async (_req, res) => {
    const users = await listChatUsers();
    res.json({ success: true, totalUsers: users.length, users });
});

/** Deprecated: loads every conversation at once. Use getChatUsers with getHistory. */
export const getAllUsersHistory = luciHandler(async (_req, res) => {
    const users = await listAccountHistories();
    res.json({ success: true, totalUsers: users.length, users });
});

export const trackActivity = luciHandler(async (req, res) => {
    const { userId, type, data } = req.body ?? {};
    if (!userId || typeof type !== 'string') throw new CustomError('userId and type required', 400);
    SessionManager.trackActivity(userId, type, data || {});
    res.json({ success: true });
});

export const getUserBehavior = luciHandler(async (req, res) => {
    const behavior = await BehavioralTracker.getUserBehavior(req.params.userId);
    if (!behavior) throw new CustomError('No behavior data found', 404);
    res.json({ success: true, behavior });
});

export const updateTonePreference = luciHandler(async (req, res) => {
    const preferredStyle = INTERACTION_STYLES.find(style => style === req.body?.preferredStyle);
    if (!preferredStyle) {
        throw new CustomError(`Invalid preferredStyle. Must be one of: ${INTERACTION_STYLES.join(', ')}`, 400);
    }
    await BehavioralTracker.updateTonePreference(req.params.userId, preferredStyle);
    res.json({ success: true, message: `Tone preference updated to: ${preferredStyle}`, preferredStyle });
});

export const getRecommendations = luciHandler(async (req, res) => {
    const recommendations = await RecommendationEngine.getRecommendations(req.params.userId, {
        limit: readNumber(req.query.limit, 10, 50) || 10,
        includeArtworkData: true,
    });
    res.json({ success: true, recommendations, count: recommendations.length });
});
