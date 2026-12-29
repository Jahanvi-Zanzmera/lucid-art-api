import LuciMessageModel from '../../model/luciMessage.model';
import UserModel from '../../model/user.model';
import UserBehaviorModel from '../../model/userBehavior.model';
import { SessionManager } from './chat/session.manager';
import { luciMessageService } from './message.service';

const HISTORY_LIMIT = 200;
const PREVIEW_LENGTH = 100;

export interface ChatMessage {
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
}

interface AccountSummary {
    userId: string;
    username?: string | null;
    fullName?: string | null;
    email: string;
    role: string;
}

interface ChatUserSummary extends AccountSummary {
    totalMessages: number;
    lastActive: Date;
    lastMessage: string;
}

interface AccountHistory extends AccountSummary {
    chatHistory: ChatMessage[];
    totalMessages: number;
    lastActive: Date;
}

const ACCOUNT_FIELDS = 'username fullName email role';

type Account = { _id: unknown; username?: string | null; fullName?: string | null; email: string; role: string };

const toAccountSummary = (user: Account): AccountSummary => ({
    userId: String(user._id),
    username: user.username,
    fullName: user.fullName || user.username,
    email: user.email,
    role: user.role,
});

const byLastActive = (a: { lastActive: Date }, b: { lastActive: Date }) =>
    new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime();

/** Messages of the session held in memory, which may not be saved yet. */
const getSessionMessages = (userId: string): ChatMessage[] =>
    (SessionManager.sessions.get(userId)?.history ?? []) as ChatMessage[];

/** Conversations recorded before messages had their own collection. */
async function getLegacyMessages(userId: string): Promise<ChatMessage[]> {
    const behavior = await UserBehaviorModel.findOne({ userId }).select('luciInteractions').lean();
    return (behavior?.luciInteractions ?? []).flatMap(({ query, response, timestamp }) => [
        { role: 'user' as const, content: query, timestamp },
        ...(response ? [{ role: 'assistant' as const, content: response, timestamp }] : []),
    ]);
}

async function getSavedMessages(userId: string): Promise<ChatMessage[]> {
    const messages = await luciMessageService.getConversationHistory(userId, { limit: HISTORY_LIMIT });
    return messages.map(({ role, content, timestamp }) => ({
        role: role as ChatMessage['role'],
        content,
        timestamp: new Date(timestamp),
    }));
}

/** Returns the account with its messages, or null when the account does not exist. */
export async function getAccountHistory(userId: string): Promise<AccountHistory | null> {
    const user = await UserModel.findById(userId).select(ACCOUNT_FIELDS).lean();
    if (!user) return null;

    let chatHistory = await getSavedMessages(userId);
    if (!chatHistory.length) chatHistory = getSessionMessages(userId);
    if (!chatHistory.length) chatHistory = await getLegacyMessages(userId);

    return {
        ...toAccountSummary(user),
        chatHistory,
        totalMessages: chatHistory.length,
        lastActive: chatHistory[chatHistory.length - 1]?.timestamp ?? new Date(),
    };
}

/** Lists accounts that have talked to the assistant, most recent first, without the full messages. */
export async function listChatUsers(): Promise<ChatUserSummary[]> {
    const [users, savedStats] = await Promise.all([
        UserModel.find({}).select(ACCOUNT_FIELDS).lean(),
        LuciMessageModel.aggregate<{ _id: string; totalMessages: number; lastActive: Date; lastMessage: string }>([
            { $sort: { timestamp: 1 } },
            {
                $group: {
                    _id: '$userId',
                    totalMessages: { $sum: 1 },
                    lastActive: { $max: '$timestamp' },
                    lastMessage: { $last: '$content' },
                },
            },
        ]).allowDiskUse(true),
    ]);
    const statsByUser = new Map(savedStats.map(stats => [stats._id, stats]));

    const summaries: ChatUserSummary[] = [];
    for (const user of users) {
        const account = toAccountSummary(user);
        const saved = statsByUser.get(account.userId);
        if (saved) {
            summaries.push({
                ...account,
                totalMessages: saved.totalMessages,
                lastActive: saved.lastActive,
                lastMessage: (saved.lastMessage ?? '').substring(0, PREVIEW_LENGTH),
            });
            continue;
        }

        const sessionMessages = getSessionMessages(account.userId);
        const messages = sessionMessages.length ? sessionMessages : await getLegacyMessages(account.userId);
        if (!messages.length) continue;

        const last = messages[messages.length - 1];
        summaries.push({
            ...account,
            totalMessages: messages.length,
            lastActive: last.timestamp,
            lastMessage: last.content.substring(0, PREVIEW_LENGTH),
        });
    }
    return summaries.sort(byLastActive);
}

/** Lists every account with its recent messages. Prefer listChatUsers, which does not load messages. */
export async function listAccountHistories(): Promise<(AccountHistory & { interactionCount: number })[]> {
    const users = await UserModel.find({}).select(ACCOUNT_FIELDS).lean();

    const histories = [];
    for (const user of users) {
        const account = toAccountSummary(user);
        const sessionMessages = getSessionMessages(account.userId);
        const chatHistory = sessionMessages.length ? sessionMessages : await getLegacyMessages(account.userId);
        if (!chatHistory.length) continue;

        histories.push({
            ...account,
            chatHistory,
            totalMessages: chatHistory.length,
            lastActive: chatHistory[chatHistory.length - 1].timestamp,
            interactionCount: SessionManager.sessions.get(account.userId)?.interactionCount
                ?? chatHistory.filter(message => message.role === 'user').length,
        });
    }
    return histories.sort(byLastActive);
}
