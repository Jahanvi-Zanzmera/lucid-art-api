import { randomUUID } from 'crypto';
import LuciMessageModel, { ILuciMessage } from '../../model/luciMessage.model';

/**
 * LuciMessageService - Manages persistent conversation storage
 * Handles message saving, retrieval, and conversation management
 */
class LuciMessageService {
    /**
     * Save a message to MongoDB
     */
    async saveMessage(data: {
        userId: string;
        userRole: 'artist' | 'buyer' | 'admin' | 'visitor';
        threadId: string;
        role: 'user' | 'assistant';
        content: string;
        sessionId?: string;
        metadata?: {
            intent?: string;
            emotion?: string;
            currentPage?: string;
            tokensUsed?: number;
            responseTime?: number;
            ragContextUsed?: boolean;
            adminQueryType?: string;
            sassinessLevel?: string;
            confidence?: number;
            toolsUsed?: string[];
        };
    }): Promise<ILuciMessage> {
        try {
            const message = new LuciMessageModel({
                userId: data.userId,
                userRole: data.userRole,
                threadId: data.threadId,
                role: data.role,
                content: data.content,
                sessionId: data.sessionId,
                timestamp: new Date(),
                metadata: data.metadata || {},
            });

            await message.save();
            return message.toJSON() as ILuciMessage;
        } catch (error) {
            console.error('[LuciMessageService] Error saving message:', error);
            throw error;
        }
    }

    /**
     * Get conversation history for a user
     */
    async getConversationHistory(
        userId: string,
        options?: {
            limit?: number;
            threadId?: string;
            before?: Date;
            includeArchived?: boolean;
            offset?: number;
        }
    ): Promise<ILuciMessage[]> {
        try {
            const limit = options?.limit || 50;
            const query: any = { userId };

            if (options?.threadId) {
                query.threadId = options.threadId;
            }

            if (!options?.includeArchived) {
                query.isArchived = { $ne: true };
            }

            if (options?.before) {
                query.timestamp = { $lt: options.before };
            }

            const messages = await LuciMessageModel
                .find(query)
                .sort({ timestamp: -1 })
                .skip(options?.offset || 0)
                .limit(limit)
                .lean();

            // Return in chronological order
            return messages.reverse() as ILuciMessage[];
        } catch (error) {
            console.error('[LuciMessageService] Error getting history:', error);
            return [];
        }
    }

    /**
     * Get or create a thread for a user
     */
    async getOrCreateThread(userId: string): Promise<string> {
        try {
            // Find the most recent active thread
            const recentMessage = await LuciMessageModel
                .findOne({ userId, isArchived: { $ne: true } })
                .sort({ timestamp: -1 })
                .lean();

            if (recentMessage) {
                // Check if the last message was within 24 hours - continue same thread
                const hoursSinceLastMessage = 
                    (Date.now() - new Date(recentMessage.timestamp).getTime()) / (1000 * 60 * 60);
                
                if (hoursSinceLastMessage < 24) {
                    return recentMessage.threadId;
                }
            }

            // Create new thread
            const newThreadId = `thread_${userId}_${randomUUID()}`;
            return newThreadId;
        } catch (error) {
            console.error('[LuciMessageService] Error getting/creating thread:', error);
            return `thread_${userId}_${randomUUID()}`;
        }
    }

    /**
     * Get all threads for a user
     */
    async getUserThreads(userId: string): Promise<{
        threadId: string;
        messageCount: number;
        lastMessage: Date;
        firstMessage: Date;
        preview: string;
    }[]> {
        try {
            const threads = await LuciMessageModel.aggregate([
                { $match: { userId, isArchived: { $ne: true } } },
                {
                    $group: {
                        _id: '$threadId',
                        messageCount: { $sum: 1 },
                        lastMessage: { $max: '$timestamp' },
                        firstMessage: { $min: '$timestamp' },
                        lastContent: { $last: '$content' },
                    }
                },
                { $sort: { lastMessage: -1 } },
                { $limit: 50 }
            ]);

            return threads.map(t => ({
                threadId: t._id,
                messageCount: t.messageCount,
                lastMessage: t.lastMessage,
                firstMessage: t.firstMessage,
                preview: t.lastContent?.substring(0, 100) || '',
            }));
        } catch (error) {
            console.error('[LuciMessageService] Error getting threads:', error);
            return [];
        }
    }

    /**
     * Get conversation stats for a user
     */
    async getConversationStats(userId: string): Promise<{
        totalMessages: number;
        totalThreads: number;
        firstInteraction: Date | null;
        lastInteraction: Date | null;
        averageMessagesPerThread: number;
    }> {
        try {
            const stats = await LuciMessageModel.aggregate([
                { $match: { userId } },
                {
                    $group: {
                        _id: null,
                        totalMessages: { $sum: 1 },
                        threads: { $addToSet: '$threadId' },
                        firstInteraction: { $min: '$timestamp' },
                        lastInteraction: { $max: '$timestamp' },
                    }
                }
            ]);

            if (!stats.length) {
                return {
                    totalMessages: 0,
                    totalThreads: 0,
                    firstInteraction: null,
                    lastInteraction: null,
                    averageMessagesPerThread: 0,
                };
            }

            const s = stats[0];
            return {
                totalMessages: s.totalMessages,
                totalThreads: s.threads.length,
                firstInteraction: s.firstInteraction,
                lastInteraction: s.lastInteraction,
                averageMessagesPerThread: s.totalMessages / s.threads.length,
            };
        } catch (error) {
            console.error('[LuciMessageService] Error getting stats:', error);
            return {
                totalMessages: 0,
                totalThreads: 0,
                firstInteraction: null,
                lastInteraction: null,
                averageMessagesPerThread: 0,
            };
        }
    }
}

// Export singleton instance
export const luciMessageService = new LuciMessageService();
export default LuciMessageService;
