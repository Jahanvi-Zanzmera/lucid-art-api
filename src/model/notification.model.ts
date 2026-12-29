import mongoose, { Schema, Document, Model } from 'mongoose';
import { INotification, NotificationType } from '@interface/notification.interface';

interface INotificationDocument extends Omit<INotification, 'id'>, Document { }

const NotificationSchema = new Schema<INotificationDocument>({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    type: { type: String, enum: ['sale', 'payout', 'flagged', 'system'] satisfies NotificationType[], required: true },
    message: { type: String, required: true },
    imageUrl: { type: String, required: false },
    read: { type: Boolean, default: false },
}, {
    timestamps: { createdAt: true, updatedAt: false },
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

NotificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

const NotificationModel: Model<INotificationDocument> = mongoose.models.Notification || mongoose.model<INotificationDocument>('Notification', NotificationSchema);

export default NotificationModel;


