import { Request, Response } from 'express';
import { getAssignmentStatistics } from '../../service/analytics/licenseStatistics.service';

export const getLicenseAssignmentStatsController = async (_req: Request, res: Response) => {
    const statistics = await getAssignmentStatistics();
    return res.status(200).json({ success: true, message: 'License assignment statistics fetched successfully', data: statistics });
};
