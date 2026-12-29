import mongoose, { Schema, Document, Model } from 'mongoose';
import { IUserSecret } from '@interface/userSecret.interface';

interface IUserSecretDocument extends Omit<IUserSecret, 'id'>, Document { }

const UserSecretSchema = new Schema<IUserSecretDocument>({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    passwordHash: { type: String, required: true },
    passwordSalt: { type: String },
    resetTokenHash: { type: String },
    resetTokenExpiresAt: { type: Date },
    resetTokenUsed: { type: Boolean, default: false },
    // OTP verification fields
    otpHash: { type: String },
    otpExpiresAt: { type: Date },
    otpAttempts: { type: Number, default: 0 },
    lastOtpSentAt: { type: Date },
    otpWindowStartedAt: { type: Date },
    otpSentInWindow: { type: Number, default: 0 },
    // Reset attempts rate limiting
    resetAttempts: { type: Number, default: 0 },
    lastResetSentAt: { type: Date },
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_doc: any, ret: any) => {
            if (ret && ret._id) {
                ret.id = ret._id.toString();
                delete ret._id;
            }
            if (ret && ('__v' in ret)) delete ret.__v;
            return ret;
        }
    },
    toObject: { virtuals: true }
});

UserSecretSchema.index({ userId: 1 }, { unique: true });
// Note: TTL indexes were removed to prevent automatic deletion of UserSecret documents
// OTP and reset token expiration should be handled in application logic, not via MongoDB TTL
// This ensures passwordHash and other critical data are preserved even after tokens expire

const UserSecretModel: Model<IUserSecretDocument> = mongoose.models.UserSecret || mongoose.model<IUserSecretDocument>('UserSecret', UserSecretSchema);

export default UserSecretModel;

