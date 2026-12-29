import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Project from '../../../model/project.model';
import { renameIdDeep } from '../../../service/renameId';

export const listProjectsController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = (req as any).authUser;
        const { q, status, page = 1, limit = 10, artistId } = req.query as any;

        // Check if authUser._id is valid (not null, undefined, or empty)
        const authUserId = authUser?._id;
        const isValidAuthUserId = authUserId !== null && authUserId !== undefined && authUserId !== '';

        // If artistId is provided, fetch that artist's published projects (for viewers)
        // Otherwise, fetch the authenticated user's own projects
        // If authUser._id is null/undefined/empty, use artistId from query
        const targetArtistId = isValidAuthUserId ? (artistId || authUserId) : artistId;
        const filter: any = { artistId: targetArtistId };

        // When viewing another artist's projects, only show published ones
        if (artistId && isValidAuthUserId && artistId !== String(authUserId)) {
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
        console.log('error ==', error)
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listProjectsController;

