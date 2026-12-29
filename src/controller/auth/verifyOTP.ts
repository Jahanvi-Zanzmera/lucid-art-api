import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import bcrypt from 'bcryptjs';
import User from '../../model/user.model';
import UserSecret from '../../model/userSecret.model';
import { issueOtp, MAX_OTP_ATTEMPTS, sendOtpEmail } from '../../service/auth/otp.service';

// Send OTP Controller
export const sendOTPController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array(),
            data: []
        });
    }

    const { email } = req.body;

    try {
        // Find user by email
        const user = await User.findOne({ email }).exec();
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'USER_NOT_FOUND',
                data: []
            });
        }

        // Check if user is already verified
        if (user.isVerified) {
            return res.status(400).json({
                success: false,
                message: 'USER_ALREADY_VERIFIED',
                data: []
            });
        }

        // Find user secret
        const userSecret = await UserSecret.findOne({ userId: user._id }).exec();
        if (!userSecret) {
            return res.status(500).json({
                success: false,
                message: 'USER_SECRET_NOT_FOUND',
                data: []
            });
        }

        const otp = await issueOtp(userSecret);
        if (!otp) {
            return res.status(429).json({
                success: false,
                message: 'OTP_RATE_LIMIT_EXCEEDED',
                data: []
            });
        }

        // Send OTP via email
        await sendOtpEmail(user.email, otp, user.username);

        return res.status(200).json({
            success: true,
            message: 'OTP sent successfully',
            data: []
        });

    } catch (error) {
        console.error('Send OTP error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};

// Resend OTP Controller
export const resendOTPController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array(),
            data: []
        });
    }

    const { email } = req.body;

    try {
        // Find user by email
        const user = await User.findOne({ email }).exec();
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'USER_NOT_FOUND',
                data: []
            });
        }

        // Check if user is already verified
        if (user.isVerified) {
            return res.status(400).json({
                success: false,
                message: 'USER_ALREADY_VERIFIED',
                data: []
            });
        }

        // Find user secret
        const userSecret = await UserSecret.findOne({ userId: user._id }).exec();
        if (!userSecret) {
            return res.status(500).json({
                success: false,
                message: 'USER_SECRET_NOT_FOUND',
                data: []
            });
        }

        // Check if last OTP was sent less than 1 minute ago
        if (userSecret.lastOtpSentAt) {
            const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
            if (userSecret.lastOtpSentAt > oneMinuteAgo) {
                return res.status(429).json({
                    success: false,
                    message: 'PLEASE_WAIT_BEFORE_RESENDING',
                    data: []
                });
            }
        }

        const otp = await issueOtp(userSecret);
        if (!otp) {
            return res.status(429).json({
                success: false,
                message: 'OTP_RATE_LIMIT_EXCEEDED',
                data: []
            });
        }

        // Send OTP via email
        await sendOtpEmail(user.email, otp, user.username);

        return res.status(200).json({
            success: true,
            message: 'OTP resent successfully',
            data: []
        });

    } catch (error) {
        console.error('Resend OTP error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};

// Verify OTP Controller
export const verifyOTPController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array(),
            data: []
        });
    }

    const { email, otp } = req.body;

    try {
        // Find user by email
        const user = await User.findOne({ email }).exec();
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'USER_NOT_FOUND',
                data: []
            });
        }

        // Check if user is already verified
        if (user.isVerified) {
            return res.status(400).json({
                success: false,
                message: 'USER_ALREADY_VERIFIED',
                data: []
            });
        }

        // Find user secret
        const userSecret = await UserSecret.findOne({ userId: user._id }).exec();
        if (!userSecret) {
            return res.status(500).json({
                success: false,
                message: 'USER_SECRET_NOT_FOUND',
                data: []
            });
        }

        // Check if OTP exists and is not expired
        if (!userSecret.otpHash || !userSecret.otpExpiresAt) {
            return res.status(400).json({
                success: false,
                message: 'NO_OTP_FOUND',
                data: []
            });
        }

        if (userSecret.otpExpiresAt < new Date()) {
            return res.status(400).json({
                success: false,
                message: 'OTP_EXPIRED',
                data: []
            });
        }

        // Check attempt limit 
        if ((userSecret.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
            return res.status(400).json({
                success: false,
                message: 'MAX_OTP_ATTEMPTS_EXCEEDED',
                data: []
            });
        }

        // Verify OTP
        const isValidOTP = await bcrypt.compare(otp, userSecret.otpHash);

        if (!isValidOTP) {
            // Increment attempt counter
            await UserSecret.findByIdAndUpdate(userSecret._id, {
                $inc: { otpAttempts: 1 }
            });

            return res.status(400).json({
                success: false,
                message: 'INVALID_OTP',
                data: []
            });
        }

        // OTP is valid - verify user and clean up OTP data
        await Promise.all([
            User.findByIdAndUpdate(user._id, { isVerified: true }),
            UserSecret.findByIdAndUpdate(userSecret._id, {
                $unset: { otpHash: 1, otpExpiresAt: 1, otpAttempts: 1, lastOtpSentAt: 1 }
            })
        ]);

        // Fetch updated user to get termsAccepted status
        const updatedUser = await User.findById(user._id).lean();
        
        return res.status(200).json({
            success: true,
            message: 'Email verified successfully',
            data: [
                {
                    id: user._id,
                    email: user.email,
                    role: user.role,
                    status: user.status,
                    termsAccepted: updatedUser?.termsAccepted || false,
                }
            ]
        });

    } catch (error) {
        console.error('Verify OTP error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};

export default { sendOTPController, resendOTPController, verifyOTPController };
