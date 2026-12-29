import { Request, Response } from 'express';
import User from '../../model/user.model';
import { renameIdDeep } from '../../service/renameId';

export const listUsersController = async (req: Request, res: Response) => {
    try {
        const {
            q,
            role,
            status,
            isVerified,
            isDeleted,
            page = '1',
            limit = '10',
            sortBy = 'createdAt',
            sortOrder = 'desc',
        } = req.query as Record<string, string>;

        const pageNum = Math.max(parseInt(page as string, 10) || 1, 1);
        const limitNum = Math.min(Math.max(parseInt(limit as string, 10) || 10, 1), 50); // Max 50 items per page
        const skip = (pageNum - 1) * limitNum;

        const filter: any = {};

        // Always exclude admin users from the list
        if (role && role !== 'admin') {
            // If role filter is provided and it's not admin, use it (admin is already excluded by not being selected)
            filter.role = role;
        } else {
            // No role filter or admin role requested - exclude admin users
            filter.role = { $ne: 'admin' };
        }

        if (status) filter.status = status;
        if (typeof isVerified !== 'undefined') filter.isVerified = isVerified === 'true';
        if (typeof isDeleted !== 'undefined') filter.isDeleted = isDeleted === 'true';

        let query = User.find(filter).select('-secretId');

        if (q && q.trim()) {
            query = User.find({ ...filter, $text: { $search: q.trim() } }).select('-secretId');
        }

        const sort: Record<string, 1 | -1> = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

        const baseFilter = q && q.trim() ? { ...filter, $text: { $search: q.trim() } } : filter;

        // For stats, exclude status filter to get overall counts (but keep all other filters)
        const statsFilter: any = { ...filter };
        delete statsFilter.status;
        const statsBaseFilter = q && q.trim() ? { ...statsFilter, $text: { $search: q.trim() } } : statsFilter;

        const [itemsRaw, total, activeCount, suspendedCount, pendingCount] = await Promise.all([
            query.sort(sort).skip(skip).limit(limitNum).lean(),
            User.countDocuments(baseFilter),
            User.countDocuments({ ...statsBaseFilter, status: 'active' }),
            User.countDocuments({ ...statsBaseFilter, status: 'suspended' }),
            User.countDocuments({ ...statsBaseFilter, status: 'pending' }),
        ]);

        const items = renameIdDeep(itemsRaw);

        return res.status(200).json({
            success: true,
            message: 'Users fetched successfully',
            data: {
                items,
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum),
                stats: {
                    total,
                    active: activeCount,
                    suspended: suspendedCount,
                    pending: pendingCount,
                },
            },
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listUsersController;