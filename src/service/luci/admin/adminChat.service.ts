import { SessionManager } from '../chat/session.manager';
import { luciMessageService } from '../message.service';
import { adminIntentClassifier } from './admin-intent.classifier';
import { ADMIN_QUICK_ACTIONS, getAdminGreeting } from './admin-personality';
import { adminQueryHandler } from './admin-query.handler';

const GREETINGS = ['hi', 'hello', 'hey', 'hii', 'helo'];
const PERSIST_EVERY = 5;

interface AdminChatResult {
    success: true;
    response: string;
    suggestions: string[];
    intent: string;
    confidence?: number;
    sessionId: string;
    metadata: { role: 'admin'; interactionCount: number; responseTime: number };
    history?: Array<{ role: string; content: string; timestamp: Date }>;
}

const isGreeting = (message: string) => {
    const text = message.toLowerCase();
    return GREETINGS.some(greeting => text === greeting || text === `${greeting}!`);
};

async function saveExchange(
    userId: string,
    question: string,
    answer: string,
    answerMetadata: Record<string, unknown>,
    questionMetadata?: Record<string, unknown>,
) {
    SessionManager.addMessage(userId, 'user', question);
    SessionManager.addMessage(userId, 'assistant', answer);

    const threadId = await luciMessageService.getOrCreateThread(userId);
    const shared = { userId, userRole: 'admin' as const, threadId };
    await luciMessageService.saveMessage({ ...shared, role: 'user', content: question, metadata: questionMetadata });
    await luciMessageService.saveMessage({ ...shared, role: 'assistant', content: answer, metadata: answerMetadata });
}

/** Answers an administrator's question about the platform. */
export async function answerAdmin(userId: string, message: string, includeHistory: boolean): Promise<AdminChatResult> {
    const startTime = Date.now();
    const session = await SessionManager.getSession(userId);
    session.role = 'admin';

    const metadata = () => ({
        role: 'admin' as const,
        interactionCount: session.interactionCount,
        responseTime: Date.now() - startTime,
    });

    if (isGreeting(message)) {
        const response = getAdminGreeting();
        await saveExchange(userId, message, response, { adminQueryType: 'greeting' });
        return {
            success: true,
            response,
            suggestions: ADMIN_QUICK_ACTIONS.map(action => action.label),
            intent: 'greeting',
            sessionId: userId,
            metadata: metadata(),
        };
    }

    const { intent, confidence, ...rest } = await adminIntentClassifier.classify(message);
    const { response, suggestions } = await adminQueryHandler.handleQuery({ intent, confidence, ...rest });

    await saveExchange(
        userId,
        message,
        response,
        { adminQueryType: intent, confidence, responseTime: Date.now() - startTime },
        { intent },
    );
    if (session.interactionCount % PERSIST_EVERY === 0) {
        await SessionManager.persistSession(userId);
    }

    return {
        success: true,
        response,
        suggestions: suggestions || ADMIN_QUICK_ACTIONS.slice(0, 5).map(action => action.label),
        intent,
        confidence,
        sessionId: userId,
        metadata: metadata(),
        ...(includeHistory && { history: session.history }),
    };
}

export const getAdminSuggestions = () => ({
    quickActions: ADMIN_QUICK_ACTIONS,
    suggestedQueries: adminIntentClassifier.getSuggestedQueries(),
});
