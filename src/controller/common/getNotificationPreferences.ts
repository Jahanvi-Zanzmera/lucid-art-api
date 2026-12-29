import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import NotificationPreferences, { DEFAULT_ARTIST_PREFERENCES } from '../../model/notificationPreferences.model';
import { asyncHandler } from '../../middleware/errorHandler';

export const getNotificationPreferencesController = asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).authUser;
    const userId = authUser?._id;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'User not authenticated',
            data: null
        });
    }

    // Check if preferences exist, if not create with defaults
    let preferences:any = await NotificationPreferences.findOne({ userId }).lean();

    if (!preferences) {
        // Create default preferences for this user
        const newPreferences = new NotificationPreferences({
            userId,
            preferences: DEFAULT_ARTIST_PREFERENCES.preferences
        });
        await newPreferences.save();
        preferences = newPreferences.toObject();
    }

    // Transform to include id
    const transformed = {
        id: preferences?._id.toString(),
        userId: preferences?.userId.toString(),
        preferences: preferences?.preferences,
        createdAt: preferences?.createdAt,
        updatedAt: preferences?.updatedAt
    };

    return res.status(200).json({
        success: true,
        message: 'Notification preferences retrieved successfully',
        data: transformed
    });
});

export default getNotificationPreferencesController;

