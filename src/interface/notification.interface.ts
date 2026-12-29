import { Types } from 'mongoose';

export type NotificationType = 'sale' | 'payout' | 'flagged' | 'system';

export interface INotification {
    id: string; // mirror of _id
    userId: Types.ObjectId; // ref → Users
    type: NotificationType;
    message: string;
    imageUrl?: string; // Optional image URL for artwork notifications
    read: boolean; // yes/no
    createdAt: Date;
}


