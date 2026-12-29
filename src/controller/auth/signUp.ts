import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../../model/user.model';
import UserSecret from '../../model/userSecret.model';
import { createOtp, sendOtpEmail } from '../../service/auth/otp.service';
import { renameId } from '../../service/renameId';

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

            // Validation restricts role to buyer or artist. Admins are promoted with `npm run admin:promote`.
            const roleToUse: 'buyer' | 'artist' = role === 'artist' ? 'artist' : 'buyer';
            // Artists start with "pending" status until they complete onboarding
            const statusToSet = roleToUse === 'artist' ? 'pending' : 'active';

            await User.create([
                {
                    _id: userId,
                    email,
                    secretId,
                    role: roleToUse,
                    username,
                    fullName,
                    status: statusToSet,
                    isVerified: false,
                    termsAccepted: false,
                }
            ], { session });

            const { otp, otpHash, otpExpiresAt } = await createOtp();

            await UserSecret.create([
                {
                    _id: secretId,
                    userId,
                    passwordHash: hashedPassword,
                    otpHash,
                    otpExpiresAt,
                    otpAttempts: 0,
                    lastOtpSentAt: new Date(),
                }
            ], { session });

            await session.commitTransaction();
            session.endSession();

            try {
                const displayName = username || fullName || email.split('@')[0];
                await sendOtpEmail(email, otp, displayName);
            } catch (emailError) {
                // The account exists and the user can request another code, so registration still succeeds
                console.error('Failed to send OTP email:', emailError);
            }

            const created = await User.findById(userId);
            return res.status(201).json({
                success: true,
                message: 'User registered successfully. Please check your email for verification code.',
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


