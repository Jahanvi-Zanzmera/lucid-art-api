import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LicenseCustomizationRequest from '../../../model/license-customization.model';
import { renameIdDeep } from '../../../service/renameId';

export const listMyLicenseCustomizationRequestsController = async (req: Request, res: Response): Promise<void> => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array()
        });
        return;
    }

    try {
        const authUser = (req as any).authUser;
        if (!authUser || !['artist', 'buyer'].includes(authUser.role)) {
            res.status(403).json({
                success: false,
                message: 'Only authenticated artists or buyers can view customization requests'
            });
            return;
        }

        const { status, artworkId, page = 1, limit = 10 } = req.query;
        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 10));

        const filter: Record<string, any> = {
            requesterId: authUser._id
        };

        if (status) {
            filter.status = status;
        }

        if (artworkId) {
            filter.artworkId = artworkId;
        }

        const [items, total] = await Promise.all([
            LicenseCustomizationRequest.find(filter)
                .populate('artworkId', 'title')
                .sort({ createdAt: -1 })
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean(),
            LicenseCustomizationRequest.countDocuments(filter)
        ]);

        res.status(200).json({
            success: true,
            message: 'License customization requests fetched successfully',
            data: {
                items: renameIdDeep(items),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum)
            }
        });
    } catch (error) {
        console.error('Error fetching license customization requests:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};


