import { Request, Response } from 'express';
import { JwtPayload } from 'jsonwebtoken';
import User from '../../model/user.model';
import { getTokenUserId, isTokenRevoked, issueTokens, verifyRefreshToken } from '../../service/auth/token.service';

export const refreshTokenController = async (req: Request, res: Response) => {
    try {
        const { refreshToken } = req.body || {};
        if (!refreshToken || typeof refreshToken !== 'string') {
            return res.status(400).json({ success: false, message: 'REFRESH_TOKEN_REQUIRED', data: [] });
        }

        let payload: JwtPayload;
        try {
            payload = verifyRefreshToken(refreshToken);
        } catch {
            return res.status(401).json({ success: false, message: 'INVALID_REFRESH_TOKEN', data: [] });
        }

        const userId = getTokenUserId(payload);
        if (!userId) {
            return res.status(401).json({ success: false, message: 'INVALID_TOKEN_PAYLOAD', data: [] });
        }

        const user = await User.findById(userId).lean();
        if (!user || user.isDeleted || isTokenRevoked(payload, user.tokensValidAfter)) {
            return res.status(401).json({ success: false, message: 'UNAUTHORIZED', data: [] });
        }

        if (user.role !== 'admin' && (!user.isVerified || user.status !== 'active')) {
            return res.status(403).json({ success: false, message: 'ACCOUNT_NOT_ACTIVE', data: [] });
        }

        return res.status(200).json({
            success: true,
            message: 'Token refreshed',
            data: issueTokens(user._id.toString(), user.role)
        });
    } catch (error) {
        console.error('Refresh token error:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default refreshTokenController;
