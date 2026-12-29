import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import User from '../../model/user.model';

const ACCESS_TOKEN_EXPIRES_IN = '24h';
const REFRESH_TOKEN_EXPIRES_IN = '7d';

function signAccessToken(payload: object) {
    const secret = process.env.JWT_ACCESS_SECRET || 'access_secret_dev';
    return jwt.sign(payload, secret, { expiresIn: ACCESS_TOKEN_EXPIRES_IN });
}

function signRefreshToken(payload: object) {
    const secret = process.env.JWT_REFRESH_SECRET || 'refresh_secret_dev';
    return jwt.sign(payload, secret, { expiresIn: REFRESH_TOKEN_EXPIRES_IN });
}

export const refreshTokenController = async (req: Request, res: Response) => {
    try {
        const { refreshToken } = req.body || {};
        if (!refreshToken || typeof refreshToken !== 'string') {
            return res.status(400).json({ success: false, message: 'REFRESH_TOKEN_REQUIRED', data: [] });
        }

        let payload: any;
        try {
            payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET || 'refresh_secret_dev');
        } catch (_e) {
            return res.status(401).json({ success: false, message: 'INVALID_REFRESH_TOKEN', data: [] });
        }

        const userId = (payload as any)?.userId || (payload as any)?.sub;
        if (!userId) {
            return res.status(401).json({ success: false, message: 'INVALID_TOKEN_PAYLOAD', data: [] });
        }

        const user = await User.findById(userId).lean();
        if (!user || user.isDeleted) {
            return res.status(401).json({ success: false, message: 'UNAUTHORIZED', data: [] });
        }

        // Optionally ensure status/verified for non-admin users
        if (user.role !== 'admin' && (!user.isVerified || user.status !== 'active')) {
            return res.status(403).json({ success: false, message: 'ACCOUNT_NOT_ACTIVE', data: [] });
        }

        const newPayload = { userId: user._id.toString(), role: user.role };
        const accessToken = signAccessToken(newPayload);
        const newRefreshToken = signRefreshToken(newPayload);

        return res.status(200).json({
            success: true,
            message: 'Token refreshed',
            data: {
                accessToken,
                refreshToken: newRefreshToken,
            }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default refreshTokenController;