import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import User from '../../model/user.model';
import UserSecret from '../../model/userSecret.model';
import { sendEmailViaBrevo } from '../../service/email/brevo';
import { escapeHtml } from '../../utils/html';

const RESET_TOKEN_TTL_MINUTES = 30;
const MAX_RESET_ATTEMPTS = 3;
const RESET_LOCKOUT_HOURS = 4;

export const forgotPasswordController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const { email } = req.body;

        const user = await User.findOne({ email }).lean();
        if (!user) {
            // Respond success to avoid user enumeration
            return res.status(200).json({ success: true, message: 'If the email exists, a reset link was sent', data: [] });
        }

        // Check rate limiting
        const secret = await UserSecret.findOne({ userId: user._id });
        if (secret?.resetAttempts && secret.resetAttempts >= MAX_RESET_ATTEMPTS) {
            if (secret.lastResetSentAt) {
                const timeSinceLast = Date.now() - secret.lastResetSentAt.getTime();
                const lockoutMs = RESET_LOCKOUT_HOURS * 60 * 60 * 1000;
                if (timeSinceLast < lockoutMs) {
                    return res.status(429).json({
                        success: false,
                        message: 'TOO_MANY_RESET_ATTEMPTS',
                        data: []
                    });
                } else {
                    // Reset attempts after lockout
                    await UserSecret.updateOne(
                        { userId: user._id },
                        { $set: { resetAttempts: 0 } }
                    );
                }
            }
        }

        const plainToken = crypto.randomBytes(32).toString('hex');
        const resetTokenHash = await bcrypt.hash(plainToken, 10);
        const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000);

        const appUrl = process.env.APP_URL || 'http://localhost:3000';
        const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(plainToken)}&uid=${user._id}`;

        await sendEmailViaBrevo({
            toEmail: user.email,
            subject: 'Reset your password',
            htmlContent: `
				<p>Hello ${escapeHtml(user.username)},</p>
				<p>You requested to reset your password. Click the link below to proceed (valid for ${RESET_TOKEN_TTL_MINUTES} minutes):</p>
				<p><a href="${resetUrl}">Reset Password</a></p>
				<p>If you did not request this, you can ignore this email.</p>
			`,
        });

        // Update secret with token and increment attempts
        await UserSecret.updateOne(
            { userId: user._id },
            {
                $set: {
                    resetTokenHash,
                    resetTokenExpiresAt: expiresAt,
                    resetTokenUsed: false,
                    lastResetSentAt: new Date()
                },
                $inc: { resetAttempts: 1 }
            },
            { upsert: true }
        );

        return res.status(200).json({ success: true, message: 'If the email exists, a reset link was sent', data: [] });
    } catch (error) {
        console.error('Error sending reset email:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default forgotPasswordController;