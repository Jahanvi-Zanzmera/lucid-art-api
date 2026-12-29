import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import License from '../../model/license.model';
import { renameIdDeep } from '../../service/renameId';

// Get all license configurations with pagination and filtering
export const listLicenseConfigsController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const {
            q,
            status,
            licenseType,
            isReusable,
            page = 1,
            limit = 10,
            sortBy = 'createdAt',
            sortOrder = 'desc'
        } = req.query;

        const filter: Record<string, any> = {};

        // Apply filters
        if (status) filter.status = status;
        if (licenseType) filter.licenseType = licenseType;
        if (isReusable !== undefined) filter.isReusable = isReusable === 'true';

        // For stats, exclude status filter to get overall counts
        const statsFilter: Record<string, any> = { ...filter };
        delete statsFilter.status;

        // Text search
        if (q) {
            filter.$or = [
                { name: { $regex: q, $options: 'i' } },
                { description: { $regex: q, $options: 'i' } },
                { licenseType: { $regex: q, $options: 'i' } }
            ];
        }

        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 10));

        // Sort configuration
        const sortConfig: Record<string, 1 | -1> = {};
        sortConfig[sortBy as string] = sortOrder === 'asc' ? 1 : -1;

        const [items, total, activeCount, revokedCount, expiredCount] = await Promise.all([
            License.find(filter)
                .populate('createdBy', 'username email')
                .sort(sortConfig)
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean(),
            License.countDocuments(filter),
            License.countDocuments({ ...statsFilter, status: 'active' }),
            License.countDocuments({ ...statsFilter, status: 'revoked' }),
            License.countDocuments({ ...statsFilter, status: 'expired' }),
        ]);

        return res.status(200).json({
            success: true,
            message: 'License configurations fetched successfully',
            data: {
                items: renameIdDeep(items),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum),
                stats: {
                    total,
                    active: activeCount,
                    revoked: revokedCount,
                    expired: expiredCount,
                },
            }
        });
    } catch (error) {
        console.error('Error fetching license configurations:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};
