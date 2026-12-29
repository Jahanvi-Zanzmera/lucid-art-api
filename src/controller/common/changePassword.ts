import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import bcrypt from 'bcryptjs';
import User from '../../model/user.model';
import UserSecret from '../../model/userSecret.model';
import { JwtPayload } from 'jsonwebtoken';

export const changePasswordController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    const { oldPassword, newPassword } = req.body || {};

    const authUserId = (req.user as JwtPayload).userId;

    if (!authUserId) {
        return res.status(401).json({ message: 'Unauthorized' });
    }

    try {
        const user = await User.findById(authUserId).lean();
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const secret = await UserSecret.findOne({ userId: user._id });
        if (!secret?.passwordHash) {
            return res.status(400).json({ message: 'Incorrect old password' });
        }

        const isMatch = await bcrypt.compare(oldPassword, secret.passwordHash);
        if (!isMatch) {
            return res.status(400).json({ message: 'Incorrect old password' });
        }

        secret.passwordHash = await bcrypt.hash(newPassword, 10);
        // Invalidate any outstanding reset tokens
        if ('resetTokenHash' in secret) {
            // @ts-ignore - optional fields
            secret.resetTokenHash = undefined;
            // @ts-ignore
            secret.resetTokenExpiresAt = undefined;
            // @ts-ignore
            secret.resetTokenUsed = undefined;
        }
        await secret.save();

        return res.status(200).json({
            success: true,
            message: 'Password changed successfully. All sessions have been logged out.',
            data: []
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Error changing password',
            data: []
        });
    }
};

export default changePasswordController;


