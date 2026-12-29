import { Request, Response } from 'express';
import { CustomError } from '../../middleware/errorHandler';
import { answerAdmin, getAdminSuggestions } from '../../service/luci/admin/adminChat.service';
import { ChatEngine } from '../../service/luci/chat/chat.engine';
import { SessionManager } from '../../service/luci/chat/session.manager';
import { ChatRequest } from '../../service/luci/chat/types';
import { luciHandler } from './luciHandler';

const MAX_MESSAGE_LENGTH = 4000;
const CLIENT_ROLES = ['artist', 'buyer', 'guest'];
const SASSINESS_LEVELS = ['minimal', 'general', 'max'];
const TEXT_FIELDS = ['message', 'imageUrl', 'imageBase64', 'videoUrl', 'videoBase64'] as const;

function readChatRequest(req: Request, userId: string, role?: string): ChatRequest {
    const { useRAG = true, sassinessLevel, ...body } = req.body ?? {};

    for (const field of TEXT_FIELDS) {
        if (body[field] !== undefined && body[field] !== null && typeof body[field] !== 'string') {
            throw new CustomError(`${field} must be a string`, 400);
        }
    }
    if (!TEXT_FIELDS.some(field => body[field])) {
        throw new CustomError('message, imageUrl, imageBase64, videoUrl, or videoBase64 is required', 400);
    }
    if (body.message?.length > MAX_MESSAGE_LENGTH) {
        throw new CustomError(`message must be at most ${MAX_MESSAGE_LENGTH} characters`, 400);
    }
    if (sassinessLevel && !SASSINESS_LEVELS.includes(sassinessLevel)) {
        throw new CustomError('Invalid sassinessLevel. Must be one of: minimal, general, max', 400);
    }

    const { message, imageUrl, imageBase64, videoUrl, videoBase64 } = body;
    return {
        message, imageUrl, imageBase64, videoUrl, videoBase64, userId, useRAG, sassinessLevel,
        role: role as ChatRequest['role'],
    };
}

async function respond(req: Request, res: Response, request: ChatRequest) {
    const { stream = false, includeHistory = false } = req.body;

    if (stream) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        await ChatEngine.processStream(request, res);
        return;
    }

    const result = await ChatEngine.process(request);
    if (!includeHistory) {
        res.json(result);
        return;
    }
    const session = await SessionManager.getSession(request.userId);
    res.json({ ...result, history: session.history });
}

/** Chat for guests and signed-in users. The route checks that `userId` belongs to the caller. */
export const chat = luciHandler(async (req, res) => {
    const { userId, role } = req.body ?? {};
    if (!userId) throw new CustomError('userId is required', 400);
    if (role && !CLIENT_ROLES.includes(role)) {
        throw new CustomError('Invalid role. Must be one of: artist, buyer, guest', 400);
    }
    await respond(req, res, readChatRequest(req, userId, role));
});

/** Chat for signed-in users: the account comes from the access token. */
export const authenticatedChat = luciHandler(async (req, res) => {
    const { _id, role } = req.authUser!;
    await respond(req, res, readChatRequest(req, _id.toString(), role));
});

export const adminChat = luciHandler(async (req, res) => {
    const { message, includeHistory = false } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) throw new CustomError('message is required', 400);

    res.json(await answerAdmin(req.authUser!._id.toString(), message.trim(), !!includeHistory));
});

export const getAdminQuickActions = luciHandler(async (_req, res) => {
    res.json({ success: true, ...getAdminSuggestions() });
});
