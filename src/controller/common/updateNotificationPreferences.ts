import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import NotificationPreferences, { DEFAULT_ARTIST_PREFERENCES } from '../../model/notificationPreferences.model';
import { asyncHandler } from '../../middleware/errorHandler';

export const updateNotificationPreferencesController = asyncHandler(async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array(),
            data: null
        });
    }

    const authUser = (req as any).authUser;
    const userId = authUser?._id;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'User not authenticated',
            data: null
        });
    }

    const { preferences } = req.body;

    if (!preferences || !preferences.inApp || !preferences.email) {
        return res.status(400).json({
            success: false,
            message: 'Invalid preferences format. Must include inApp and email preferences.',
            data: null
        });
    }

    // Validate structure
    const requiredInAppFields = ['commissionRequests', 'payoutUpdates', 'systemUpdates'];
    const requiredEmailFields = ['commissionRequests', 'payoutUpdates', 'systemUpdates'];

    for (const field of requiredInAppFields) {
        if (typeof preferences.inApp[field] !== 'boolean') {
            return res.status(400).json({
                success: false,
                message: `Invalid value for inApp.${field}. Must be a boolean.`,
                data: null
            });
        }
    }

    for (const field of requiredEmailFields) {
        if (typeof preferences.email[field] !== 'boolean') {
            return res.status(400).json({
                success: false,
                message: `Invalid value for email.${field}. Must be a boolean.`,
                data: null
            });
        }
    }

    // Update or create preferences
    const updatedPreferences = await NotificationPreferences.findOneAndUpdate(
        { userId },
        {
            $set: {
                preferences: {
                    inApp: {
                        ...DEFAULT_ARTIST_PREFERENCES.preferences.inApp,
                        ...preferences.inApp
                    },
                    email: {
                        ...DEFAULT_ARTIST_PREFERENCES.preferences.email,
                        ...preferences.email
                    }
                }
            }
        },
        {
            upsert: true,
            new: true,
            runValidators: true
        }
    ).lean();

    // Transform to include id
    const transformed = {
        id: updatedPreferences._id.toString(),
        userId: updatedPreferences.userId.toString(),
        preferences: updatedPreferences.preferences,
        createdAt: updatedPreferences.createdAt,
        updatedAt: updatedPreferences.updatedAt
    };

    return res.status(200).json({
        success: true,
        message: 'Notification preferences updated successfully',
        data: transformed
    });
});

export default updateNotificationPreferencesController;

