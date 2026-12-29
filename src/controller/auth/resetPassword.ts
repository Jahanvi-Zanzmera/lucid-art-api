import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import bcrypt from 'bcryptjs';
import { revokeUserSessions } from '../../service/auth/session.service';
import User from '../../model/user.model';
import UserSecret from '../../model/userSecret.model';

export const resetPasswordController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const { uid, token, newPassword } = req.body;
        const user = await User.findById(uid).lean();
        if (!user) {
            return res.status(400).json({ success: false, message: 'INVALID_USER', data: [] });
        }

        const secret = await UserSecret.findOne({ userId: user._id });
        if (!secret || !secret.resetTokenHash || !secret.resetTokenExpiresAt) {
            return res.status(400).json({ success: false, message: 'INVALID_OR_EXPIRED_TOKEN', data: [] });
        }
        if (secret.resetTokenUsed) {
            return res.status(400).json({ success: false, message: 'TOKEN_ALREADY_USED', data: [] });
        }
        if (secret.resetTokenExpiresAt.getTime() < Date.now()) {
            return res.status(400).json({ success: false, message: 'TOKEN_EXPIRED', data: [] });
        }

        const match = await bcrypt.compare(token, secret.resetTokenHash);
        if (!match) {
            return res.status(400).json({ success: false, message: 'INVALID_OR_EXPIRED_TOKEN', data: [] });
        }

        const newHash = await bcrypt.hash(newPassword, 10);
        secret.passwordHash = newHash;
        secret.resetTokenUsed = true;
        secret.resetTokenHash = undefined;
        secret.resetTokenExpiresAt = undefined;
        secret.resetAttempts = 0;
        secret.lastResetSentAt = undefined;
        await secret.save();
        await revokeUserSessions(String(user._id));

        return res.status(200).json({ success: true, message: 'Password reset successful', data: [] });
    } catch (error) {
        console.error('Reset password error:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default resetPasswordController;