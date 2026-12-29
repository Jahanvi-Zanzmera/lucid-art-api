import LicenseAssignment from '../../model/license-assignment.model';
import License from '../../model/license.model';

export async function getAssignmentStatistics() {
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

    return {
        totalAssignments,
        activeAssignments,
        revokedAssignments,
        refundedAssignments,
        personalAssignments,
        commercialAssignments,
        exclusiveAssignments,
        totalRevenue: revenue,
    };
}

export async function getConfigurationStatistics() {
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

    return {
        totalConfigurations,
        activeConfigurations,
        personalConfigurations,
        commercialConfigurations,
        exclusiveConfigurations,
        configurationsByType,
    };
}
