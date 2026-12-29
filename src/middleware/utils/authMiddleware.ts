import { Request, Response, NextFunction } from 'express';
import { JwtPayload } from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../../model/user.model';
import { UserRole } from '../../interface/user.interface';
import { AuthUser } from '../../types/auth';
import { getTokenUserId, isTokenRevoked, verifyAccessToken } from '../../service/auth/token.service';
import { cacheUser, getCachedUser } from '../../service/auth/userCache.service';

function getBearerToken(req: Request): string | undefined {
    const header = req.headers.authorization;
    return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : undefined;
}

async function loadUser(userId: string): Promise<AuthUser | null> {
    const cached = await getCachedUser<AuthUser>(userId);
    if (cached) return { ...cached, _id: new mongoose.Types.ObjectId(String(cached._id)) }; // JSON turned the id into a string

    const user = await User.findById(userId).select('-secretId').lean() as AuthUser | null;
    if (user) await cacheUser(userId, user);
    return user;
}

type AuthResult =
    | { ok: true; user: AuthUser; payload: JwtPayload }
    | { ok: false; status: 401 | 403; message: string; data?: object[] };

async function authenticate(token: string): Promise<AuthResult> {
    let payload: JwtPayload;
    try {
        payload = verifyAccessToken(token);
    } catch {
        return { ok: false, status: 403, message: 'Invalid token' };
    }

    const userId = getTokenUserId(payload);
    if (!userId) {
        return { ok: false, status: 403, message: 'Invalid token payload' };
    }

    const user = await loadUser(userId);
    if (!user || user.isDeleted) {
        return { ok: false, status: 401, message: 'Account is deactivated or unauthorized' };
    }
    if (isTokenRevoked(payload, user.tokensValidAfter)) {
        return { ok: false, status: 401, message: 'Session expired. Please sign in again' };
    }
    if (user.status === 'suspended') {
        return { ok: false, status: 403, message: 'Your account is suspended' };
    }
    if (!user.termsAccepted) {
        return { ok: false, status: 403, message: 'TERMS_NOT_ACCEPTED', data: [{ email: user.email }] };
    }
    return { ok: true, user, payload };
}

/** Requires a valid access token for an active account. */
export const authenticateToken = async (req: Request, res: Response, next: NextFunction) => {
    const token = getBearerToken(req);
    if (!token) {
        return res.status(401).json({ success: false, message: 'No token provided', data: [] });
    }

    const result = await authenticate(token);
    if (!result.ok) {
        return res.status(result.status).json({ success: false, message: result.message, data: result.data ?? [] });
    }

    req.authUser = result.user;
    req.user = result.payload;
    next();
};

/**
 * Identifies the caller when a valid token is present and otherwise continues as anonymous.
 * Handlers behind it must treat a missing `req.authUser` as an untrusted public visitor.
 */
export const optionalAuth = async (req: Request, _res: Response, next: NextFunction) => {
    const token = getBearerToken(req);
    if (token) {
        const result = await authenticate(token);
        if (result.ok) {
            req.authUser = result.user;
            req.user = result.payload;
        }
    }
    next();
};

export const authorizeRoles = (...roles: UserRole[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        if (!req.authUser || !roles.includes(req.authUser.role)) {
            return res.status(403).json({ success: false, message: 'Forbidden', data: [] });
        }
        next();
    };
};

export const isSelfOrAdmin = (req: Request, userId: unknown): boolean =>
    !!req.authUser && (req.authUser.role === 'admin' || String(req.authUser._id) === String(userId));

/** Restricts a `/:userId` route to that user or an admin. Use after `authenticateToken`. */
export const authorizeSelfOrAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (!isSelfOrAdmin(req, req.params.userId)) {
        return res.status(403).json({ success: false, message: 'Forbidden', data: [] });
    }
    next();
};

/**
 * Guards routes that also serve guests. An account id is only accepted from that account or an admin;
 * anything else is a guest id that the client generated for itself.
 */
const authorizeAccountId = (readUserId: (req: Request) => unknown) =>
    (req: Request, res: Response, next: NextFunction) => {
        const userId = readUserId(req);
        if (userId !== undefined && typeof userId !== 'string') {
            return res.status(400).json({ success: false, message: 'userId must be a string', data: [] });
        }
        if (userId && mongoose.isObjectIdOrHexString(userId) && !isSelfOrAdmin(req, userId)) {
            return res.status(req.authUser ? 403 : 401).json({
                success: false,
                message: 'Sign in to use this account',
                data: [],
            });
        }
        next();
    };

export const authorizeBodyUserId = authorizeAccountId(req => req.body?.userId);
export const authorizeParamUserId = authorizeAccountId(req => req.params.userId);
