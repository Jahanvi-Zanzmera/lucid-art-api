import { Request, Response } from 'express';
import License from '../../model/license.model';

// Get license configuration statistics
export const getLicenseConfigStatsController = async (req: Request, res: Response) => {
    try {
        const [
            totalConfigurations,
            activeConfigurations,
            personalConfigurations,
            commercialConfigurations,
            exclusiveConfigurations,
            configurationsByType
        ] = await Promise.all([
            License.countDocuments({ isReusable: true }),
            License.countDocuments({ isReusable: true, status: 'active' }),
            License.countDocuments({ isReusable: true, licenseType: 'personal' }),
            License.countDocuments({ isReusable: true, licenseType: 'commercial' }),
            License.countDocuments({ isReusable: true, licenseType: 'exclusive' }),
            License.aggregate([
                { $match: { isReusable: true } },
                { $group: { _id: '$licenseType', count: { $sum: 1 } } }
            ])
        ]);

        return res.status(200).json({
            success: true,
            message: 'License configuration statistics fetched successfully',
            data: {
                totalConfigurations,
                activeConfigurations,
                personalConfigurations,
                commercialConfigurations,
                exclusiveConfigurations,
                configurationsByType
            }
        });
    } catch (error) {
        console.error('Error fetching license configuration statistics:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
};
