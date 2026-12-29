import { Types } from 'mongoose';

export interface IUserSecret {
    id: string; // mirror of _id
    userId: Types.ObjectId; // back-reference to user
    passwordHash: string;
    passwordSalt?: string;
    // Password reset token (store only hash)
    resetTokenHash?: string;
    resetTokenExpiresAt?: Date;
    resetTokenUsed?: boolean;
    // OTP verification fields
    otpHash?: string;
    otpExpiresAt?: Date;
    otpAttempts?: number;
    lastOtpSentAt?: Date;
    otpWindowStartedAt?: Date;
    otpSentInWindow?: number;
    // Reset attempts rate limiting
    resetAttempts?: number;
    lastResetSentAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

