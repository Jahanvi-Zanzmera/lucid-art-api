import { Request, Response } from 'express';
import { asyncHandler } from '../../middleware/errorHandler';
import { getPlatformAnalytics } from '../../service/analytics/analytics.service';

const MAX_TOP_ITEMS = 100;

export const getAnalyticsController = asyncHandler(async (req: Request, res: Response) => {
    const period = typeof req.query.period === 'string' ? req.query.period : '30d';
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), MAX_TOP_ITEMS);

    res.status(200).json({
        success: true,
        message: 'Analytics fetched successfully',
        data: await getPlatformAnalytics(period, limit),
    });
});
