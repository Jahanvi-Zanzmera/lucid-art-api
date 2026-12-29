import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LicenseAssignment from '../../model/license-assignment.model';
import { renameIdDeep } from '../../service/renameId';

// Get license assignments by artwork ID
export const getLicenseAssignmentsByArtworkController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const { artworkId } = req.params;
        const { page = 1, limit = 10 } = req.query as any;

        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 10));

        const [items, total] = await Promise.all([
            LicenseAssignment.find({ artworkId })
                .populate('licenseId', 'name description')
                .populate('assignedBy', 'username email')
                .sort({ createdAt: -1 })
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean(),
            LicenseAssignment.countDocuments({ artworkId })
        ]);

        return res.status(200).json({
            success: true,
            message: 'Artwork license assignments fetched successfully',
            data: {
                items: renameIdDeep(items),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum)
            }
        });
    } catch (error) {
        console.error('Error fetching artwork license assignments:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};
