import { Request, Response } from 'express';
import { getReviewQueue } from '../../service/moderation/reviewQueue.service';
import { renameIdDeep } from '../../service/renameId';

export const getReviewQueueController = async (req: Request, res: Response) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 20));
    const type = typeof req.query.type === 'string' ? req.query.type : 'all';

    const { items, total } = await getReviewQueue(type, page, limit);
    return res.status(200).json({
        success: true,
        message: 'Review queue fetched successfully',
        data: { items: renameIdDeep(items), page, limit, total, totalPages: Math.ceil(total / limit) },
    });
};
