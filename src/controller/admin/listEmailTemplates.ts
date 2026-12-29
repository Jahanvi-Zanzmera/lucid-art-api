import { Request, Response } from 'express';
import EmailTemplate from '../../model/emailTemplate.model';
import { asyncHandler } from '../../middleware/errorHandler';
import { renameIdDeep } from '../../service/renameId';

export const listEmailTemplatesController = asyncHandler(async (req: Request, res: Response) => {
    try {
        const {
            category,
            isActive,
            search,
            page = 1,
            limit = 20,
            sortBy = 'createdAt',
            sortOrder = 'desc',
        } = req.query as Record<string, string>;

        // Validate and sanitize pagination parameters
        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 20)); // Max 100 items per page

        // Build filter query
        const filter: Record<string, any> = {};

        // Category filter
        if (category) {
            const validCategories = ['system', 'user', 'transaction', 'marketing', 'notification'];
            if (validCategories.includes(category)) {
                filter.category = category;
            }
        }

        // Active status filter
        if (isActive !== undefined) {
            filter.isActive = String(isActive) === 'true';
        }

        // Search filter - search across name, subject, and description
        if (search && String(search).trim()) {
            const searchTerm = String(search).trim();
            filter.$or = [
                { name: { $regex: searchTerm, $options: 'i' } },
                { subject: { $regex: searchTerm, $options: 'i' } },
                { description: { $regex: searchTerm, $options: 'i' } },
            ];
        }

        // Sort configuration
        const sortConfig: Record<string, 1 | -1> = {};
        const validSortFields = ['name', 'subject', 'category', 'isActive', 'createdAt', 'updatedAt'];
        const sortField = validSortFields.includes(sortBy) ? sortBy : 'createdAt';
        sortConfig[sortField] = sortOrder === 'asc' ? 1 : -1;

        // Execute queries in parallel for better performance
        const [templates, total] = await Promise.all([
            EmailTemplate.find(filter)
                .populate('createdBy', 'username email')
                .populate('lastModifiedBy', 'username email')
                .sort(sortConfig)
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean(),
            EmailTemplate.countDocuments(filter),
        ]);

        // Transform MongoDB _id to id using renameIdDeep
        const transformedTemplates = renameIdDeep(templates);

        return res.status(200).json({
            success: true,
            message: 'TEMPLATES_FETCHED',
            data: {
                templates: transformedTemplates,
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum),
            },
        });
    } catch (error) {
        console.error('Error fetching email templates:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: {
                templates: [],
                page: 1,
                limit: 20,
                total: 0,
                totalPages: 0,
            },
        });
    }
});

