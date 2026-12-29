import { Request, Response } from 'express';
import License from '../../model/license.model';

// Get license template statistics
export const getLicenseTemplateStatsController = async (req: Request, res: Response) => {
    try {
        const [
            totalTemplates,
            activeTemplates,
            personalTemplates,
            commercialTemplates,
            exclusiveTemplates,
            templatesByType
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
            message: 'License template statistics fetched successfully',
            data: {
                totalTemplates,
                activeTemplates,
                personalTemplates,
                commercialTemplates,
                exclusiveTemplates,
                templatesByType
            }
        });
    } catch (error) {
        console.error('Error fetching license template statistics:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
};
