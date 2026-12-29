import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Report from '../../model/report.model';
import { renameIdDeep } from '../../service/renameId';

export const listReportsController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const { status, reason, reporterId, artworkId, page = 1, limit = 10 } = req.query as any;

        const filter: any = {};
        if (status) filter.status = status;
        if (reason) filter.reason = reason;
        if (reporterId) filter.reporterId = reporterId;
        if (artworkId) filter.artworkId = artworkId;

        // For stats, exclude status filter to get overall counts
        const statsFilter: any = { ...filter };
        delete statsFilter.status;

        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 10));

        const [items, total, pendingCount, resolvedCount, dismissedCount] = await Promise.all([
            Report.find(filter)
                .sort({ createdAt: -1 })
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .populate('reporterId', 'username email role avatarUrl bio location isVerified')
                .populate({
                    path: 'artworkId',
                    select: 'title description status assets primaryAssetIndex artistId categories tags style mood createdAt',
                    populate: {
                        path: 'artistId',
                        select: 'username email role avatarUrl bio location isVerified'
                    }
                })
                .lean(),
            Report.countDocuments(filter),
            Report.countDocuments({ ...statsFilter, status: 'pending' }),
            Report.countDocuments({ ...statsFilter, status: 'resolved' }),
            Report.countDocuments({ ...statsFilter, status: 'dismissed' }),
        ]);

        return res.status(200).json({
            success: true,
            message: 'Reports fetched',
            data: {
                items: renameIdDeep(items),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum),
                stats: {
                    total,
                    pending: pendingCount,
                    resolved: resolvedCount,
                    dismissed: dismissedCount,
                },
            }
        });
    } catch (error) {
        console.error('listReports failed:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listReportsController;

