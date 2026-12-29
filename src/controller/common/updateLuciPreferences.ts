import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LuciPreferences, { DEFAULT_LUCI_PREFERENCES } from '../../model/luciPreferences.model';
import { asyncHandler } from '../../middleware/errorHandler';

export const updateLuciPreferencesController = asyncHandler(async (req: Request, res: Response) => {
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

    const { sassinessLevel } = req.body;

    if (!sassinessLevel) {
        return res.status(400).json({
            success: false,
            message: 'sassinessLevel is required',
            data: null
        });
    }

    if (!['minimal', 'general', 'max'].includes(sassinessLevel)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid sassinessLevel. Must be one of: minimal, general, max',
            data: null
        });
    }

    // Update or create preferences
    const updatedPreferences = await LuciPreferences.findOneAndUpdate(
        { userId },
        {
            $set: {
                sassinessLevel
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
        sassinessLevel: updatedPreferences.sassinessLevel,
        createdAt: updatedPreferences.createdAt,
        updatedAt: updatedPreferences.updatedAt
    };

    return res.status(200).json({
        success: true,
        message: 'LUCI AI preferences updated successfully',
        data: transformed
    });
});

export default updateLuciPreferencesController;
