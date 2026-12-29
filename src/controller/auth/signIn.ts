import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../../model/user.model';
import UserSecret from '../../model/userSecret.model';
import { renameId } from '../../service/renameId';

const ACCESS_TOKEN_EXPIRES_IN = '24h';
const REFRESH_TOKEN_EXPIRES_IN = '7d';

// Validate JWT secrets on module load
const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

if (!JWT_ACCESS_SECRET || !JWT_REFRESH_SECRET) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be configured in environment variables');
}

function signAccessToken(payload: object) {
    return jwt.sign(payload, JWT_ACCESS_SECRET || '', { expiresIn: ACCESS_TOKEN_EXPIRES_IN });
}

function signRefreshToken(payload: object) {
    return jwt.sign(payload, JWT_REFRESH_SECRET || '', { expiresIn: REFRESH_TOKEN_EXPIRES_IN });
}

export const signInUserController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    const { emailOrUsername, password } = req.body || {};

    try {
        // Try to find user by email first, then by username
        const user = await User.findOne({
            $or: [
                { email: emailOrUsername },
                { username: emailOrUsername }
            ]
        }).lean();
        if (!user) {
            return res.status(401).json({ success: false, message: 'INVALID_CREDENTIALS', data: [] });
        }

        const secret = await UserSecret.findOne({ userId: user._id }).lean();
        if (!secret?.passwordHash) {
            return res.status(401).json({ success: false, message: 'INVALID_CREDENTIALS', data: [] });
        }

        const ok = await bcrypt.compare(password, secret.passwordHash);
        if (!ok) {
            return res.status(401).json({ success: false, message: 'INVALID_CREDENTIALS', data: [] });
        }

        // Check if user account is verified
        if (!user.isVerified) {
            return res.status(403).json({
                success: false,
                message: 'ACCOUNT_NOT_VERIFIED',
                data: [{
                    email: user.email // Include email so frontend can send OTP
                }]
            });
        }

        // Check if terms are accepted
        if (!user.termsAccepted) {
            return res.status(403).json({
                success: false,
                message: 'TERMS_NOT_ACCEPTED',
                data: [{
                    email: user.email // Include email so frontend can redirect to terms page
                }]
            });
        }

        if (user.status === 'suspended') {
            return res.status(403).json({
                success: false,
                message: 'Your account is suspended',
                data: []
            });
        }

        const payload = {
            userId: user._id.toString(),
            role: user.role,
        };


        const accessToken = signAccessToken(payload);
        const refreshToken = signRefreshToken(payload);

        return res.status(200).json({
            success: true,
            message: 'Login successful',
            data: {
                accessToken,
                refreshToken,
                user: renameId({
                    id: user._id,
                    email: user.email,
                    username: user.username,
                    role: user.role,
                    status: user.status,
                    termsAccepted: user.termsAccepted
                })
            }
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default signInUserController;


