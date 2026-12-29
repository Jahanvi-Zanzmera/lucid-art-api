import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LicenseCustomizationRequest from '../../model/license-customization.model';
import { renameIdDeep } from '../../service/renameId';

export const listLicenseCustomizationRequestsController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: 'Validation failed', errors: errors.array() });
    }

    try {
        const {
            status,
            requestType,
            requesterRole,
            priority,
            artworkId,
            q,
            page = 1,
            limit = 20
        } = req.query;

        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 20));

        const filter: Record<string, any> = {};
        if (status) filter.status = status;
        if (requestType) filter.requestType = requestType;
        if (requesterRole) filter.requesterRole = requesterRole;
        if (priority) filter.priority = priority;
        if (artworkId) filter.artworkId = artworkId;
        if (q) {
            filter.$or = [
                { 'payload.message': { $regex: q, $options: 'i' } },
            ];
        }

        const [items, total, pendingCount, approvedCount, rejectedCount] = await Promise.all([
            LicenseCustomizationRequest.find(filter)
                .populate('requesterId', 'username email role')
                .populate('artworkId', 'title')
                .sort({ createdAt: -1 })
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean(),
            LicenseCustomizationRequest.countDocuments(filter),
            LicenseCustomizationRequest.countDocuments({ ...filter, status: 'pending' }),
            LicenseCustomizationRequest.countDocuments({ ...filter, status: 'approved' }),
            LicenseCustomizationRequest.countDocuments({ ...filter, status: 'rejected' })
        ]);

        return res.status(200).json({
            success: true,
            message: 'License customization requests fetched successfully',
            data: {
                items: renameIdDeep(items),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum),
                stats: {
                    pending: pendingCount,
                    approved: approvedCount,
                    rejected: rejectedCount
                }
            }
        });
    } catch (error) {
        console.error('Error fetching license customization requests:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};


