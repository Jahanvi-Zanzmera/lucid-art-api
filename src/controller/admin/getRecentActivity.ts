import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { getRecentActivity } from '../../service/analytics/recentActivity.service';

const MAX_ACTIVITIES = 100;

export const getRecentActivityController = asyncHandler(async (req: Request, res: Response) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), MAX_ACTIVITIES);

    res.status(200).json({
        success: true,
        message: 'Recent activity fetched successfully',
        data: await getRecentActivity(limit),
    });
});
