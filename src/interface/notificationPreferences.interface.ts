import { Types } from 'mongoose';

export interface INotificationPreferences {
    id: string; // mirror of _id
    userId: Types.ObjectId; // ref → User
    preferences: {
        inApp: {
            commissionRequests: boolean;
            payoutUpdates: boolean;
            systemUpdates: boolean;
            messages?: boolean;
            artworkSales?: boolean;
            artworkFlagged?: boolean;
        };
        email: {
            commissionRequests: boolean;
            payoutUpdates: boolean;
            systemUpdates: boolean;
            messages?: boolean;
            artworkSales?: boolean;
            artworkFlagged?: boolean;
        };
    };
    createdAt: Date;
    updatedAt: Date;
}

// Default preferences for new users
export const DEFAULT_ARTIST_PREFERENCES: Omit<INotificationPreferences, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
    preferences: {
        inApp: {
            commissionRequests: true,
            payoutUpdates: true,
            systemUpdates: true,
            messages: true,
            artworkSales: true,
            artworkFlagged: true,
        },
        email: {
            commissionRequests: true,
            payoutUpdates: true,
            systemUpdates: true,
            messages: false,
            artworkSales: false,
            artworkFlagged: true,
        },
    },
};

