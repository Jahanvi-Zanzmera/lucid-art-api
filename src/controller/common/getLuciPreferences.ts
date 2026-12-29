import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LuciPreferences, { DEFAULT_LUCI_PREFERENCES } from '../../model/luciPreferences.model';
import { asyncHandler } from '../../middleware/errorHandler';

export const getLuciPreferencesController = asyncHandler(async (req: Request, res: Response) => {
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
    let preferences: any = await LuciPreferences.findOne({ userId }).lean();

    if (!preferences) {
        // Create default preferences for this user
        const newPreferences = new LuciPreferences({
            userId,
            sassinessLevel: DEFAULT_LUCI_PREFERENCES.sassinessLevel
        });
        await newPreferences.save();
        preferences = newPreferences.toObject();
    }

    // Transform to include id
    const transformed = {
        id: preferences?._id.toString(),
        userId: preferences?.userId.toString(),
        sassinessLevel: preferences?.sassinessLevel,
        createdAt: preferences?.createdAt,
        updatedAt: preferences?.updatedAt
    };

    return res.status(200).json({
        success: true,
        message: 'LUCI AI preferences retrieved successfully',
        data: transformed
    });
});

export default getLuciPreferencesController;
