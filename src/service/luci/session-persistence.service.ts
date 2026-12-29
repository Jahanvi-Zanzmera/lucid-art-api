import { v4 as uuidv4 } from 'uuid';
import LuciSessionModel, { ILuciSession } from '../../model/luciSession.model';
import { luciMessageService } from './message.service';

/**
 * SessionData interface - matches the in-memory session structure
 */
export interface SessionData {
    userId: string;
    role: string;
    threadId?: string;
    history: Array<{ role: string; content: string; timestamp: Date }>;
    artworksViewed: string[];
    searches: string[];
    interactionCount: number;
    lastActive: Date;
    preferences: Record<string, any>;
    lastImageDescription?: string;
    lastImageUrl?: string;
    lastVideoDescription?: string;
    lastVideoUrl?: string;
    // New fields for enhanced memory
    memory?: {
        lastSummary?: string;
        keyFacts?: string[];
        frequentTopics?: string[];
    };
}

/**
 * SessionPersistenceService - Manages persistent session storage
 * Provides MongoDB persistence for sessions with in-memory cache
 */
class SessionPersistenceService {
    private sessionCache: Map<string, { session: SessionData; cachedAt: Date }> = new Map();
    private readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes cache

    /**
     * Save session to MongoDB
     */
    async saveSession(session: SessionData): Promise<void> {
        try {
            const sessionDoc: Partial<ILuciSession> = {
                userId: session.userId,
                userRole: session.role as 'artist' | 'buyer' | 'admin' | 'visitor',
                threadId: session.threadId || await luciMessageService.getOrCreateThread(session.userId),
                interactionCount: session.interactionCount,
                lastActive: session.lastActive,
                preferences: {
                    sassinessLevel: session.preferences?.sassinessLevel || 'minimal',
                    interactionStyle: session.preferences?.interactionStyle || 'friendly',
                },
                context: {
                    artworksViewed: session.artworksViewed.slice(-10), // Keep last 10
                    searches: session.searches.slice(-10),
                    lastImageDescription: session.lastImageDescription,
                    lastImageUrl: session.lastImageUrl,
                    lastVideoDescription: session.lastVideoDescription,
                    lastVideoUrl: session.lastVideoUrl,
                },
                memory: {
                    lastSummary: session.memory?.lastSummary,
                    keyFacts: session.memory?.keyFacts || [],
                    frequentTopics: session.memory?.frequentTopics || [],
                },
                isActive: true,
            };

            await LuciSessionModel.findOneAndUpdate(
                { userId: session.userId },
                { $set: sessionDoc },
                { upsert: true, new: true }
            );

            // Update cache
            this.sessionCache.set(session.userId, {
                session,
                cachedAt: new Date(),
            });

            console.log(`[SessionPersistenceService] Saved session for user ${session.userId}`);
        } catch (error) {
            console.error('[SessionPersistenceService] Error saving session:', error);
        }
    }

    /**
     * Restore session from MongoDB (with cache check)
     */
    async restoreSession(userId: string): Promise<SessionData | null> {
        try {
            // Check cache first
            const cached = this.sessionCache.get(userId);
            if (cached && (Date.now() - cached.cachedAt.getTime()) < this.CACHE_TTL_MS) {
                console.log(`[SessionPersistenceService] Cache hit for user ${userId}`);
                return cached.session;
            }

            // Load from MongoDB
            const sessionDoc = await LuciSessionModel.findOne({ userId }).lean();

            if (!sessionDoc) {
                console.log(`[SessionPersistenceService] No session found for user ${userId}`);
                return null;
            }

            // Load recent conversation history
            const recentMessages = await luciMessageService.getConversationHistory(userId, {
                limit: 30,
                threadId: sessionDoc.threadId,
            });

            const session: SessionData = {
                userId: sessionDoc.userId,
                role: sessionDoc.userRole,
                threadId: sessionDoc.threadId,
                history: recentMessages.map(m => ({
                    role: m.role,
                    content: m.content,
                    timestamp: new Date(m.timestamp),
                })),
                artworksViewed: sessionDoc.context?.artworksViewed || [],
                searches: sessionDoc.context?.searches || [],
                interactionCount: sessionDoc.interactionCount || 0,
                lastActive: new Date(sessionDoc.lastActive),
                preferences: {
                    sassinessLevel: sessionDoc.preferences?.sassinessLevel || 'minimal',
                    interactionStyle: sessionDoc.preferences?.interactionStyle || 'friendly',
                },
                lastImageDescription: sessionDoc.context?.lastImageDescription,
                lastImageUrl: sessionDoc.context?.lastImageUrl,
                lastVideoDescription: sessionDoc.context?.lastVideoDescription,
                lastVideoUrl: sessionDoc.context?.lastVideoUrl,
                memory: {
                    lastSummary: sessionDoc.memory?.lastSummary,
                    keyFacts: sessionDoc.memory?.keyFacts || [],
                    frequentTopics: sessionDoc.memory?.frequentTopics || [],
                },
            };

            // Update cache
            this.sessionCache.set(userId, {
                session,
                cachedAt: new Date(),
            });

            console.log(`[SessionPersistenceService] Restored session for user ${userId} with ${session.history.length} messages`);
            return session;
        } catch (error) {
            console.error('[SessionPersistenceService] Error restoring session:', error);
            return null;
        }
    }

    /**
     * Create a new session for a user
     */
    async createSession(userId: string, userRole: string): Promise<SessionData> {
        const threadId = await luciMessageService.getOrCreateThread(userId);

        const session: SessionData = {
            userId,
            role: userRole,
            threadId,
            history: [],
            artworksViewed: [],
            searches: [],
            interactionCount: 0,
            lastActive: new Date(),
            preferences: {
                sassinessLevel: 'minimal',
                interactionStyle: 'friendly',
            },
            memory: {
                keyFacts: [],
                frequentTopics: [],
            },
        };

        await this.saveSession(session);
        return session;
    }

    /**
     * Update session activity
     */
    async updateActivity(userId: string, updates: Partial<SessionData>): Promise<void> {
        try {
            const updateDoc: any = {
                lastActive: new Date(),
            };

            if (updates.interactionCount !== undefined) {
                updateDoc.interactionCount = updates.interactionCount;
            }

            if (updates.artworksViewed) {
                updateDoc['context.artworksViewed'] = updates.artworksViewed.slice(-10);
            }

            if (updates.searches) {
                updateDoc['context.searches'] = updates.searches.slice(-10);
            }

            if (updates.lastImageDescription) {
                updateDoc['context.lastImageDescription'] = updates.lastImageDescription;
            }

            if (updates.lastVideoDescription) {
                updateDoc['context.lastVideoDescription'] = updates.lastVideoDescription;
            }

            await LuciSessionModel.findOneAndUpdate(
                { userId },
                { $set: updateDoc }
            );

            // Invalidate cache
            this.sessionCache.delete(userId);
        } catch (error) {
            console.error('[SessionPersistenceService] Error updating activity:', error);
        }
    }

    /**
     * Clear session (logout)
     */
    async clearSession(userId: string): Promise<void> {
        try {
            await LuciSessionModel.findOneAndUpdate(
                { userId },
                { $set: { isActive: false } }
            );
            this.sessionCache.delete(userId);
            console.log(`[SessionPersistenceService] Cleared session for user ${userId}`);
        } catch (error) {
            console.error('[SessionPersistenceService] Error clearing session:', error);
        }
    }

    /**
     * Get session stats for admin
     */
    async getActiveSessionStats(): Promise<{
        totalActiveSessions: number;
        byRole: { role: string; count: number }[];
        recentlyActive: number;
    }> {
        try {
            const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

            const stats = await LuciSessionModel.aggregate([
                { $match: { isActive: true } },
                {
                    $facet: {
                        total: [{ $count: 'count' }],
                        byRole: [
                            { $group: { _id: '$userRole', count: { $sum: 1 } } }
                        ],
                        recentlyActive: [
                            { $match: { lastActive: { $gte: oneDayAgo } } },
                            { $count: 'count' }
                        ]
                    }
                }
            ]);

            const result = stats[0];
            return {
                totalActiveSessions: result.total[0]?.count || 0,
                byRole: result.byRole.map((r: any) => ({ role: r._id, count: r.count })),
                recentlyActive: result.recentlyActive[0]?.count || 0,
            };
        } catch (error) {
            console.error('[SessionPersistenceService] Error getting stats:', error);
            return {
                totalActiveSessions: 0,
                byRole: [],
                recentlyActive: 0,
            };
        }
    }

    /**
     * Clean up stale sessions
     */
    async cleanupStaleSessions(olderThanDays: number = 30): Promise<number> {
        try {
            const cutoffDate = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);

            const result = await LuciSessionModel.updateMany(
                {
                    lastActive: { $lt: cutoffDate },
                    isActive: true,
                },
                { $set: { isActive: false } }
            );

            console.log(`[SessionPersistenceService] Deactivated ${result.modifiedCount} stale sessions`);
            return result.modifiedCount;
        } catch (error) {
            console.error('[SessionPersistenceService] Error cleaning up sessions:', error);
            return 0;
        }
    }

    /**
     * Clear cache
     */
    clearCache(): void {
        this.sessionCache.clear();
        console.log('[SessionPersistenceService] Cache cleared');
    }
}

// Export singleton instance
export const sessionPersistenceService = new SessionPersistenceService();
export default SessionPersistenceService;
