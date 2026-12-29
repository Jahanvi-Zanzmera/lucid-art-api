import { Request, Response } from 'express';
import LicenseAssignment from '../../model/license-assignment.model';

// Get license assignment statistics
export const getLicenseAssignmentStatsController = async (req: Request, res: Response) => {
    try {
        const [
            totalAssignments,
            activeAssignments,
            revokedAssignments,
            refundedAssignments,
            personalAssignments,
            commercialAssignments,
            exclusiveAssignments,
            totalRevenue
        ] = await Promise.all([
            LicenseAssignment.countDocuments(),
            LicenseAssignment.countDocuments({ status: 'active' }),
            LicenseAssignment.countDocuments({ status: 'revoked' }),
            LicenseAssignment.countDocuments({ status: 'refunded' }),
            LicenseAssignment.countDocuments({ licenseType: 'personal' }),
            LicenseAssignment.countDocuments({ licenseType: 'commercial' }),
            LicenseAssignment.countDocuments({ licenseType: 'exclusive' }),
            LicenseAssignment.aggregate([
                { $match: { status: 'active' } },
                { $group: { _id: null, total: { $sum: '$price' } } }
            ])
        ]);

        const revenue = totalRevenue.length > 0 ? totalRevenue[0].total : 0;

        return res.status(200).json({
            success: true,
            message: 'License assignment statistics fetched successfully',
            data: {
                totalAssignments,
                activeAssignments,
                revokedAssignments,
                refundedAssignments,
                personalAssignments,
                commercialAssignments,
                exclusiveAssignments,
                totalRevenue: revenue
            }
        });
    } catch (error) {
        console.error('Error fetching license assignment statistics:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
};
