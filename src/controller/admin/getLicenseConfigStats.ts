import { Request, Response } from 'express';
import { getConfigurationStatistics } from '../../service/analytics/licenseStatistics.service';

export const getLicenseConfigStatsController = async (_req: Request, res: Response) => {
    const statistics = await getConfigurationStatistics();
    return res.status(200).json({ success: true, message: 'License configuration statistics fetched successfully', data: statistics });
};
