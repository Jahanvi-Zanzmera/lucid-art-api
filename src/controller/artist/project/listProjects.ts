import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Project from '../../../model/project.model';
import { isSelfOrAdmin } from '../../../middleware/utils/authMiddleware';
import { renameIdDeep } from '../../../service/renameId';

export const listProjectsController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const { q, status, page = 1, limit = 10, artistId } = req.query as any;

        const targetArtistId = artistId || req.authUser?._id;
        if (!targetArtistId) {
            return res.status(401).json({ success: false, message: 'No token provided', data: [] });
        }

        const filter: any = { artistId: targetArtistId };

        // Visitors only see published projects
        if (!isSelfOrAdmin(req, targetArtistId)) {
            filter.status = 'published';
        } else if (status) {
            filter.status = status;
        }

        if (q) {
            filter.$text = { $search: String(q) };
        }

        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 10));

        const [items, total] = await Promise.all([
            Project.find(filter).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum).lean(),
            Project.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            message: 'Projects fetched',
            data: {
                items: renameIdDeep(items),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum)
            }
        });
    } catch (error) {
        console.error('Error listing projects:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listProjectsController;

