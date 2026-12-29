import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LicenseAssignment from '../../model/license-assignment.model';
import { renameIdDeep } from '../../service/renameId';

// Get all license assignments with pagination and filtering
export const listLicenseAssignmentsController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const {
            q,
            status,
            licenseType,
            buyerId,
            artistId,
            artworkId,
            page = 1,
            limit = 10,
            sortBy = 'createdAt',
            sortOrder = 'desc'
        } = req.query;

        const filter: Record<string, any> = {};

        // Apply filters
        if (status) filter.status = status;
        if (licenseType) filter.licenseType = licenseType;
        if (buyerId) filter.buyerId = buyerId;
        if (artistId) filter.artistId = artistId;
        if (artworkId) filter.artworkId = artworkId;

        // Text search
        if (q) {
            filter.$or = [
                { licenseType: { $regex: q, $options: 'i' } },
                { currency: { $regex: q, $options: 'i' } },
                { 'artwork.title': { $regex: q, $options: 'i' } },
                { 'buyer.username': { $regex: q, $options: 'i' } },
                { 'artist.username': { $regex: q, $options: 'i' } }
            ];
        }

        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 10));

        // Sort configuration
        const sortConfig: Record<string, 1 | -1> = {};
        sortConfig[sortBy as string] = sortOrder === 'asc' ? 1 : -1;

        const [items, total] = await Promise.all([
            LicenseAssignment.find(filter)
                .populate('licenseId', 'name description')
                .populate('assignedBy', 'username email')
                .sort(sortConfig)
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean(),
            LicenseAssignment.countDocuments(filter)
        ]);

        return res.status(200).json({
            success: true,
            message: 'License assignments fetched successfully',
            data: {
                items: renameIdDeep(items),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum)
            }
        });
    } catch (error) {
        console.error('Error fetching license assignments:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};
