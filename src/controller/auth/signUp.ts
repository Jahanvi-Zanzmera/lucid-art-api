import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../../model/user.model';
import UserSecret from '../../model/userSecret.model';
import { sendEmailViaBrevo } from '../../service/email/brevo';
import { renameId } from '../../service/renameId';

// Generate 6-digit OTP
const generateOTP = (): string => {
    return Math.floor(100000 + Math.random() * 900000).toString();
};

// Hash OTP for secure storage
const hashOTP = async (otp: string): Promise<string> => {
    return await bcrypt.hash(otp, 10);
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

export const signUpUserController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array(),
            data: []
        });
    }

    const { username, email, password, role, fullName } = req.body || {};

    try {
        const existingUserByEmail = await User.findOne({ email }).exec();

        if (existingUserByEmail) {
            return res.status(400).json({ success: false, message: 'EMAIL_ALREADY_EXISTS', data: [] });
        }
        
        // Only check username if it's provided (artists will have username, buyers might not)
        if (username) {
            const existingUserByUsername = await User.findOne({ username }).exec();
            if (existingUserByUsername) {
                return res.status(400).json({ success: false, message: 'USERNAME_ALREADY_EXISTS', data: [] });
            }
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const session = await mongoose.startSession();
        session.startTransaction();
        try {
            const userId = new mongoose.Types.ObjectId();
            const secretId = new mongoose.Types.ObjectId();

            // decide status and verification based on role
            const roleToUse = role || 'buyer';
            // Artists start with "pending" status until they complete onboarding
            const statusToSet: 'active' | 'pending' = roleToUse === 'artist' ? 'pending' : (roleToUse === 'admin' ? 'active' : 'active');
            const isVerifiedToSet = roleToUse === 'admin';

            await User.create([
                {
                    _id: userId,
                    email,
                    secretId,
                    role: roleToUse,
                    username,
                    fullName,
                    status: statusToSet,
                    isVerified: isVerifiedToSet,
                    termsAccepted: false,
                }
            ], { session });

            // Generate OTP for email verification (only for non-admin users)
            let otpHash: string | undefined;
            let otpExpiresAt: Date | undefined;
            let otpPlainForEmail: string | undefined; // keep the same OTP for emailing

            if (roleToUse !== 'admin') {
                otpPlainForEmail = generateOTP();
                otpHash = await hashOTP(otpPlainForEmail);
                otpExpiresAt = new Date(Date.now() + 6 * 60 * 1000); // 6 minutes from now
            }

            await UserSecret.create([
                {
                    _id: secretId,
                    userId,
                    passwordHash: hashedPassword,
                    otpHash,
                    otpExpiresAt,
                    otpAttempts: 0,
                    lastOtpSentAt: roleToUse !== 'admin' ? new Date() : undefined,
                }
            ], { session });

            await session.commitTransaction();
            session.endSession();

            // Send OTP email for non-admin users using the SAME OTP that was stored
            if (roleToUse !== 'admin' && otpPlainForEmail) {
                try {
                    // Use username if provided, otherwise use fullName or email
                    const displayName = username || fullName || email.split('@')[0];
                    await sendOTPEmail(email, otpPlainForEmail, displayName);
                } catch (emailError) {
                    console.error('Failed to send OTP email:', emailError);
                    // Don't fail the registration if email fails
                }
            }

            const created = await User.findById(userId);
            return res.status(201).json({
                success: true,
                message: roleToUse === 'admin'
                    ? 'User registered successfully.'
                    : 'User registered successfully. Please check your email for verification code.',
                data: created ? renameId(created) : null
            });
        } catch (e) {
            await session.abortTransaction();
            session.endSession();
            throw e;
        }
    } catch (error) {
        console.error('Error signing up user:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default signUpUserController;


