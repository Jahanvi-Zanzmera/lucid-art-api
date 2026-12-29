import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import User from '../../model/user.model';
import UserSecret from '../../model/userSecret.model';
import { sendEmailViaBrevo } from '../../service/email/brevo';

// Generate 6-digit OTP
const generateOTP = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

// Hash OTP for secure storage
const hashOTP = async (otp: string): Promise<string> => {
    return await bcrypt.hash(otp, 10);
};

// Verify OTP
const verifyOTP = async (otp: string, hashedOTP: string): Promise<boolean> => {
    return await bcrypt.compare(otp, hashedOTP);
};

// Send OTP via email
const sendOTPEmail = async (email: string, otp: string, username: string): Promise<void> => {
    const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #333; margin-bottom: 10px;">Verify Your Email</h1>
                <p style="color: #666; font-size: 16px;">Welcome to Lucid Art Intelligence, ${username}!</p>
            </div>
            
            <div style="background-color: #f8f9fa; padding: 30px; border-radius: 10px; text-align: center; margin-bottom: 30px;">
                <h2 style="color: #333; margin-bottom: 20px;">Your Verification Code</h2>
                <div style="background-color: #007bff; color: white; font-size: 32px; font-weight: bold; padding: 20px; border-radius: 8px; letter-spacing: 5px; margin: 20px 0;">
                    ${otp}
                </div>
                <p style="color: #666; margin: 0;">This code will expire in 6 minutes</p>
            </div>
            
            <div style="text-align: center; color: #666; font-size: 14px;">
                <p>If you didn't request this verification, please ignore this email.</p>
                <p>For security reasons, do not share this code with anyone.</p>
            </div>
        </div>
    `;

    await sendEmailViaBrevo({
        toEmail: email,
        toName: username,
        subject: 'Verify Your Email - Lucid Art Intelligence',
        htmlContent
    });
};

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

        // Check rate limiting (max 3 OTPs per hour)
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        const recentOtps = await UserSecret.countDocuments({
            userId: user._id,
            lastOtpSentAt: { $gte: oneHourAgo }
        });

        if (recentOtps >= 3) {
            return res.status(429).json({
                success: false,
                message: 'OTP_RATE_LIMIT_EXCEEDED',
                data: []
            });
        }

        // Generate and hash OTP
        const otp = generateOTP();
        const otpHash = await hashOTP(otp);
        const otpExpiresAt = new Date(Date.now() + 6 * 60 * 1000); // 6 minutes from now

        // Update user secret with OTP
        await UserSecret.findByIdAndUpdate(userSecret._id, {
            otpHash,
            otpExpiresAt,
            otpAttempts: 0,
            lastOtpSentAt: new Date()
        });

        // Send OTP via email
        await sendOTPEmail(user.email, otp, user.username);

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

        // Check rate limiting (max 3 OTPs per hour)
        const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        const recentOtps = await UserSecret.countDocuments({
            userId: user._id,
            lastOtpSentAt: { $gte: oneHourAgo }
        });

        if (recentOtps >= 3) {
            return res.status(429).json({
                success: false,
                message: 'OTP_RATE_LIMIT_EXCEEDED',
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

        // Generate and hash new OTP
        const otp = generateOTP();
        const otpHash = await hashOTP(otp);
        const otpExpiresAt = new Date(Date.now() + 6 * 60 * 1000); // 6 minutes from now

        // Update user secret with new OTP
        await UserSecret.findByIdAndUpdate(userSecret._id, {
            otpHash,
            otpExpiresAt,
            otpAttempts: 0,
            lastOtpSentAt: new Date()
        });

        // Send OTP via email
        await sendOTPEmail(user.email, otp, user.username);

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

        // Check attempt limit (max 5 attempts)
        if ((userSecret.otpAttempts || 0) >= 5) {
            return res.status(400).json({
                success: false,
                message: 'MAX_OTP_ATTEMPTS_EXCEEDED',
                data: []
            });
        }

        // Verify OTP
        const isValidOTP = await verifyOTP(otp, userSecret.otpHash);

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
