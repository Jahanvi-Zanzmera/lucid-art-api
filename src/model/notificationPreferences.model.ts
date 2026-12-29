import mongoose, { Schema, Document, Model } from 'mongoose';
import { INotificationPreferences, DEFAULT_ARTIST_PREFERENCES } from '../interface/notificationPreferences.interface';

interface INotificationPreferencesDocument extends Omit<INotificationPreferences, 'id'>, Document { }

const NotificationPreferencesSchema = new Schema<INotificationPreferencesDocument>({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true } as any,
    preferences: {
        inApp: {
            commissionRequests: { type: Boolean, default: true },
            payoutUpdates: { type: Boolean, default: true },
            systemUpdates: { type: Boolean, default: true },
            messages: { type: Boolean, default: true },
            artworkSales: { type: Boolean, default: true },
            artworkFlagged: { type: Boolean, default: true },
        },
        email: {
            commissionRequests: { type: Boolean, default: true },
            payoutUpdates: { type: Boolean, default: true },
            systemUpdates: { type: Boolean, default: true },
            messages: { type: Boolean, default: false },
            artworkSales: { type: Boolean, default: false },
            artworkFlagged: { type: Boolean, default: true },
        },
    },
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
            return ret;
        }
    },
    toObject: { virtuals: true }
});

// Note: userId index is automatically created by unique: true in schema

const NotificationPreferencesModel: Model<INotificationPreferencesDocument> =
    mongoose.models.NotificationPreferences ||
    mongoose.model<INotificationPreferencesDocument>('NotificationPreferences', NotificationPreferencesSchema);

export default NotificationPreferencesModel;
export { DEFAULT_ARTIST_PREFERENCES };

