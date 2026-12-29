/**
 * ChatIntegrationService - Integrates persistent memory and admin features
 * Use this service in luci.controller.ts to enable new features
 */

import { luciMessageService } from './message.service';
import { sessionPersistenceService, SessionData } from './session-persistence.service';
import { adminIntentClassifier, adminQueryHandler, getAdminSystemPrompt, getAdminGreeting } from './admin';
import { AdminIntentResult } from './admin/admin-intent.types';

/**
 * ChatIntegrationService - Bridge between new services and existing controller
 */
class ChatIntegrationService {
    /**
     * Get or restore a session with persistent memory
     * Call this at the start of each chat request
     */
    async getOrRestoreSession(userId: string, userRole: string): Promise<{
        session: SessionData;
        isRestored: boolean;
    }> {
        // Try to restore existing session
        const restored = await sessionPersistenceService.restoreSession(userId);
        
        if (restored) {
            console.log(`[ChatIntegration] Restored session for user ${userId} with ${restored.history.length} messages`);
            return { session: restored, isRestored: true };
        }

        // Create new session
        const newSession = await sessionPersistenceService.createSession(userId, userRole);
        console.log(`[ChatIntegration] Created new session for user ${userId}`);
        return { session: newSession, isRestored: false };
    }

    /**
     * Save a message exchange to persistent storage
     * Call this after each user message and assistant response
     */
    async saveMessageExchange(params: {
        userId: string;
        userRole: 'artist' | 'buyer' | 'admin' | 'visitor';
        threadId: string;
        userMessage: string;
        assistantResponse: string;
        metadata?: {
            intent?: string;
            emotion?: string;
            currentPage?: string;
            tokensUsed?: number;
            responseTime?: number;
            ragContextUsed?: boolean;
            adminQueryType?: string;
            sassinessLevel?: string;
        };
    }): Promise<void> {
        const startTime = Date.now();

        try {
            // Save user message
            await luciMessageService.saveMessage({
                userId: params.userId,
                userRole: params.userRole,
                threadId: params.threadId,
                role: 'user',
                content: params.userMessage,
                metadata: {
                    currentPage: params.metadata?.currentPage,
                },
            });

            // Save assistant response
            await luciMessageService.saveMessage({
                userId: params.userId,
                userRole: params.userRole,
                threadId: params.threadId,
                role: 'assistant',
                content: params.assistantResponse,
                metadata: {
                    intent: params.metadata?.intent,
                    emotion: params.metadata?.emotion,
                    tokensUsed: params.metadata?.tokensUsed,
                    responseTime: params.metadata?.responseTime || (Date.now() - startTime),
                    ragContextUsed: params.metadata?.ragContextUsed,
                    adminQueryType: params.metadata?.adminQueryType,
                    sassinessLevel: params.metadata?.sassinessLevel,
                },
            });

            console.log(`[ChatIntegration] Saved message exchange for user ${params.userId}`);
        } catch (error) {
            console.error('[ChatIntegration] Error saving message exchange:', error);
            // Don't throw - message saving should not break the chat flow
        }
    }

    /**
     * Sync session state to persistent storage
     * Call this periodically or after significant session changes
     */
    async syncSession(session: SessionData): Promise<void> {
        try {
            await sessionPersistenceService.saveSession(session);
        } catch (error) {
            console.error('[ChatIntegration] Error syncing session:', error);
        }
    }

    /**
     * Handle admin-specific chat request
     * Returns null if this is not an admin or admin query should use regular flow
     */
    async handleAdminQuery(params: {
        userId: string;
        userRole: string;
        message: string;
        session: SessionData;
    }): Promise<{
        handled: boolean;
        response?: string;
        data?: any;
        visualizationType?: string;
        suggestions?: string[];
        intentResult?: AdminIntentResult;
    }> {
        // Only handle admin queries
        if (params.userRole !== 'admin') {
            return { handled: false };
        }

        try {
            // Classify the admin intent
            const intentResult = await adminIntentClassifier.classify(params.message);

            // If low confidence, let regular flow handle it
            if (intentResult.confidence < 0.6) {
                console.log(`[ChatIntegration] Low confidence admin intent (${intentResult.confidence}), using regular flow`);
                return { handled: false, intentResult };
            }

            // Handle the admin query
            const result = await adminQueryHandler.handleQuery(intentResult);

            return {
                handled: true,
                response: result.response,
                data: result.data,
                visualizationType: result.visualizationType,
                suggestions: result.suggestions,
                intentResult,
            };
        } catch (error) {
            console.error('[ChatIntegration] Error handling admin query:', error);
            return { handled: false };
        }
    }

    /**
     * Get admin-specific system prompt
     */
    getAdminSystemPrompt(context?: { currentData?: string; recentActions?: string[] }): string {
        return getAdminSystemPrompt(context);
    }

    /**
     * Get admin greeting message
     */
    getAdminGreeting(): string {
        return getAdminGreeting();
    }

    /**
     * Get conversation history for context
     */
    async getRecentContext(userId: string, messageCount: number = 10): Promise<{
        role: string;
        content: string;
    }[]> {
        return luciMessageService.getRecentContextForPrompt(userId, messageCount);
    }

    /**
     * Get conversation stats for a user
     */
    async getConversationStats(userId: string): Promise<{
        totalMessages: number;
        totalThreads: number;
        firstInteraction: Date | null;
        lastInteraction: Date | null;
    }> {
        return luciMessageService.getConversationStats(userId);
    }

    /**
     * Check if user is returning user (has previous conversations)
     */
    async isReturningUser(userId: string): Promise<boolean> {
        const stats = await luciMessageService.getConversationStats(userId);
        return stats.totalMessages > 0;
    }

    /**
     * Get suggested admin queries
     */
    getSuggestedAdminQueries(): string[] {
        return adminIntentClassifier.getSuggestedQueries();
    }
}

// Export singleton instance
export const chatIntegrationService = new ChatIntegrationService();
export default ChatIntegrationService;
