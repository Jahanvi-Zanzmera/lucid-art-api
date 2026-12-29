import jwt, { JwtPayload } from 'jsonwebtoken';
import { requireEnv } from '../../config/env';
import { UserRole } from '../../interface/user.interface';

const ACCESS_TOKEN_EXPIRES_IN = '24h';
const REFRESH_TOKEN_EXPIRES_IN = '7d';

const ACCESS_SECRET = requireEnv('JWT_ACCESS_SECRET');
const REFRESH_SECRET = requireEnv('JWT_REFRESH_SECRET');

export interface TokenPair {
    accessToken: string;
    refreshToken: string;
}

export function issueTokens(userId: string, role: UserRole): TokenPair {
    const payload = { userId, role };
    return {
        accessToken: jwt.sign(payload, ACCESS_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRES_IN }),
        refreshToken: jwt.sign(payload, REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRES_IN }),
    };
}

function verify(token: string, secret: string): JwtPayload {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof decoded === 'string') {
        throw new Error('Unexpected token payload');
    }
    return decoded;
}

export const verifyAccessToken = (token: string): JwtPayload => verify(token, ACCESS_SECRET);
export const verifyRefreshToken = (token: string): JwtPayload => verify(token, REFRESH_SECRET);

export function getTokenUserId(payload: JwtPayload): string | undefined {
    return payload.userId || payload.sub;
}

/** True when the token was issued before the user's sessions were last revoked (password change or reset). */
export function isTokenRevoked(payload: JwtPayload, tokensValidAfter?: Date | string | null): boolean {
    if (!tokensValidAfter) return false;
    const validAfterSeconds = Math.floor(new Date(tokensValidAfter).getTime() / 1000);
    return (payload.iat ?? 0) < validAfterSeconds;
}
