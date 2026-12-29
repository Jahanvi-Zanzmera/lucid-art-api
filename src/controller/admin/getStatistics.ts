import { Request, Response } from 'express';
import { asyncHandler, CustomError } from '../../middleware/errorHandler';
import { getAdminStatistics, getArtistStatistics, getBuyerStatistics } from '../../service/analytics/statistics.service';

/** Returns the dashboard figures that fit the role of the signed-in user. */
export const getStatisticsController = asyncHandler(async (req: Request, res: Response) => {
    const { _id, role } = req.authUser!;
    const statisticsByRole: Record<string, (userId: string) => Promise<object>> = {
        admin: getAdminStatistics,
        artist: getArtistStatistics,
        buyer: getBuyerStatistics,
    };
    const getStatistics = statisticsByRole[role];
    if (!getStatistics) throw new CustomError('Forbidden', 403);

    res.status(200).json({
        success: true,
        message: 'Statistics fetched successfully',
        data: await getStatistics(_id.toString()),
    });
});
