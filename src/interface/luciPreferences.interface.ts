import { Types } from 'mongoose';

export interface ILuciPreferences {
    id: string; // mirror of _id
    userId: Types.ObjectId; // ref → User
    sassinessLevel: 'minimal' | 'general' | 'max';
    createdAt: Date;
    updatedAt: Date;
}

// Default preferences for new users
export const DEFAULT_LUCI_PREFERENCES: Omit<ILuciPreferences, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
    sassinessLevel: 'minimal'
};
