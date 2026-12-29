import { Request, Response } from 'express';
import { isProduction } from '../../config/env';
import { verifyAccessToken, verifyRefreshToken } from '../../service/auth/token.service';

const ACCESS_COOKIE = 'accessToken';
const REFRESH_COOKIE = 'refreshToken';

const cookieOptions = {
  httpOnly: true as const,
  secure: isProduction(),
  sameSite: 'lax' as const,
  path: '/',
};

export const setSessionController = async (req: Request, res: Response) => {
  try {
    const { accessToken, refreshToken } = req.body || {};
    if (!accessToken || !refreshToken) {
      return res.status(400).json({ success: false, message: 'MISSING_TOKENS', data: [] });
    }

    // Verify tokens before setting to cookies (basic safety)
    try {
      verifyAccessToken(accessToken);
      verifyRefreshToken(refreshToken);
    } catch {
      return res.status(401).json({ success: false, message: 'INVALID_TOKENS', data: [] });
    }

    // Set cookies
    // Access token ~24h, Refresh token ~7d
    res.cookie(ACCESS_COOKIE, accessToken, { ...cookieOptions, maxAge: 24 * 60 * 60 * 1000 });
    res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });

    return res.status(200).json({ success: true, message: 'SESSION_SET', data: [] });
  } catch (error) {
    console.error('Session cookie error:', error);
    return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
  }
};

export const clearSessionController = async (_req: Request, res: Response) => {
  try {
    res.cookie(ACCESS_COOKIE, '', { ...cookieOptions, maxAge: 0 });
    res.cookie(REFRESH_COOKIE, '', { ...cookieOptions, maxAge: 0 });
    return res.status(200).json({ success: true, message: 'SESSION_CLEARED', data: [] });
  } catch (error) {
    console.error('Session cookie error:', error);
    return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
  }
};