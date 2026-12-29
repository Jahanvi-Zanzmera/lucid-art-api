import mongoose, { Schema, Document, Model } from 'mongoose';
import { IUser, UserRole, UserStatus, SocialLinks, PayoutDetails } from '@interface/user.interface';

interface IUserDocument extends Omit<IUser, 'id'>, Document { }


const PayoutDetailsSchema = new Schema<PayoutDetails>({
    stripeAccountId: { type: String }
}, { _id: false, id: false });

const UserSchema = new Schema<IUserDocument>({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    secretId: { type: Schema.Types.ObjectId, ref: 'UserSecret', required: true } as any,
    role: { type: String, enum: ['buyer', 'artist', 'admin'] satisfies UserRole[], default: 'buyer', required: true },
    username: { type: String, required: false, unique: true, trim: true, default: null },
    fullName: { type: String, required: false, default: null, trim: true },
    bio: { type: String, default: null },
    avtarUrl: { type: String, default: null },
    featuredImageUrl: { type: String, default: null },
    location: { type: String, default: null },
    socialLinks: { type: Schema.Types.Mixed, default: null },
    status: { type: String, enum: ['active', 'suspended', 'pending'] satisfies UserStatus[], default: 'pending', required: true },
    payoutDetails: { type: PayoutDetailsSchema, default: null },
    isDeleted: { type: Boolean, default: false },
    isVerified: { type: Boolean, default: false },
    termsAccepted: { type: Boolean, default: false },
    termsAcceptedAt: { type: Date, default: null },
    availableForAssignment: { type: Boolean, default: true },


}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_doc: any, ret: any) => {
            if (ret && ret._id) {
                ret.id = ret._id.toString();
                delete ret._id;
            }
            if (ret && ('__v' in ret)) {
                delete ret.__v;
            }
            if (ret && ('secretId' in ret)) {
                // keep secretId visible or hide? If needed, uncomment to hide
                // delete ret.secretId;
            }
            return ret;
        }
    },
    toObject: { virtuals: true }
});

// Composite indexes for common query patterns
// Note: email and username indexes are automatically created by unique: true in schema
UserSchema.index({ role: 1, status: 1 });
UserSchema.index({ isDeleted: 1, createdAt: -1 });
UserSchema.index({ status: 1, isVerified: 1 });

// Full-text search index
UserSchema.index({ username: 'text', email: 'text', bio: 'text' }, { name: 'user_text_index', weights: { username: 5, email: 3, bio: 1 } });

const UserModel: Model<IUserDocument> = mongoose.models.User || mongoose.model<IUserDocument>('User', UserSchema);

export default UserModel;


