import { Request, Response } from 'express';
import EmailTemplate from '../../model/emailTemplate.model';
import { asyncHandler } from '../../middleware/errorHandler';

export const createEmailTemplateController = asyncHandler(async (req: Request, res: Response) => {
    const { name, subject, htmlContent, textContent, variables, category, description } = req.body;
    const adminId = (req as any).authUser._id;

    if (!adminId) {
        return res.status(401).json({ success: false, message: 'UNAUTHORIZED', data: [] });
    }

    if (!name || !subject || !htmlContent) {
        return res.status(400).json({
            success: false,
            message: 'MISSING_REQUIRED_FIELDS',
            data: []
        });
    }

    // Check if template with same name exists
    const existingTemplate = await EmailTemplate.findOne({ name });
    if (existingTemplate) {
        return res.status(400).json({
            success: false,
            message: 'TEMPLATE_NAME_EXISTS',
            data: []
        });
    }

    const template = await EmailTemplate.create({
        name,
        subject,
        htmlContent,
        textContent: textContent || null,
        variables: variables || [],
        category: category || 'system',
        description: description || null,
        isActive: true,
        createdBy: adminId,
        lastModifiedBy: adminId
    });

    return res.status(201).json({
        success: true,
        message: 'TEMPLATE_CREATED',
        data: template
    });
});

