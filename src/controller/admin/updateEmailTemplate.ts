import { Request, Response } from 'express';
import mongoose from 'mongoose';
import EmailTemplate from '../../model/emailTemplate.model';
import { asyncHandler } from '../../middleware/errorHandler';
import { renameIdDeep } from '../../service/renameId';
import { EmailTemplateCategory } from '../../interface/emailTemplate.interface';

export const updateEmailTemplateController = asyncHandler(async (req: Request, res: Response) => {
    try {
        const { templateId } = req.params;
        const { name, subject, htmlContent, textContent, variables, category, description, isActive } = req.body;
        const adminId = (req as any).authUser?._id;

        // Validate authentication
        if (!adminId) {
            return res.status(401).json({
                success: false,
                message: 'UNAUTHORIZED',
                data: null
            });
        }

        // Validate templateId format
        if (!templateId || !mongoose.Types.ObjectId.isValid(templateId)) {
            return res.status(400).json({
                success: false,
                message: 'INVALID_TEMPLATE_ID',
                data: null
            });
        }

        // Find the template
        const template = await EmailTemplate.findById(templateId);
        if (!template) {
            return res.status(404).json({
                success: false,
                message: 'TEMPLATE_NOT_FOUND',
                data: null
            });
        }

        // Validate and update name
        if (name !== undefined) {
            if (!name || typeof name !== 'string' || name.trim().length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'INVALID_NAME',
                    data: null
                });
            }
            const trimmedName = name.trim();
            // Check if name is being changed and if new name already exists
            if (trimmedName !== template.name) {
                const existingTemplate = await EmailTemplate.findOne({ name: trimmedName });
                if (existingTemplate) {
                    return res.status(409).json({
                        success: false,
                        message: 'TEMPLATE_NAME_EXISTS',
                        data: null
                    });
                }
                template.name = trimmedName;
            }
        }

        // Validate and update subject
        if (subject !== undefined) {
            if (!subject || typeof subject !== 'string' || subject.trim().length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'INVALID_SUBJECT',
                    data: null
                });
            }
            template.subject = subject.trim();
        }

        // Validate and update htmlContent
        if (htmlContent !== undefined) {
            if (!htmlContent || typeof htmlContent !== 'string' || htmlContent.trim().length === 0) {
                return res.status(400).json({
                    success: false,
                    message: 'INVALID_HTML_CONTENT',
                    data: null
                });
            }
            template.htmlContent = htmlContent;
        }

        // Validate and update textContent (optional)
        if (textContent !== undefined) {
            if (textContent !== null && (typeof textContent !== 'string' || textContent.trim().length === 0)) {
                return res.status(400).json({
                    success: false,
                    message: 'INVALID_TEXT_CONTENT',
                    data: null
                });
            }
            template.textContent = textContent === null || textContent === '' ? null : textContent.trim();
        }

        // Validate and update variables
        if (variables !== undefined) {
            if (!Array.isArray(variables)) {
                return res.status(400).json({
                    success: false,
                    message: 'INVALID_VARIABLES',
                    data: null
                });
            }
            // Validate that all variables are strings
            const invalidVariables = variables.some(v => typeof v !== 'string' || v.trim().length === 0);
            if (invalidVariables) {
                return res.status(400).json({
                    success: false,
                    message: 'INVALID_VARIABLES_FORMAT',
                    data: null
                });
            }
            template.variables = variables.map((v: string) => v.trim());
        }

        // Validate and update category
        if (category !== undefined) {
            const validCategories: EmailTemplateCategory[] = ['system', 'user', 'transaction', 'marketing', 'notification'];
            if (!validCategories.includes(category)) {
                return res.status(400).json({
                    success: false,
                    message: `INVALID_CATEGORY. Must be one of: ${validCategories.join(', ')}`,
                    data: null
                });
            }
            template.category = category;
        }

        // Validate and update description (optional)
        if (description !== undefined) {
            if (description !== null && (typeof description !== 'string')) {
                return res.status(400).json({
                    success: false,
                    message: 'INVALID_DESCRIPTION',
                    data: null
                });
            }
            template.description = description === null || description === '' ? null : description.trim();
        }

        // Validate and update isActive
        if (isActive !== undefined) {
            if (typeof isActive !== 'boolean') {
                return res.status(400).json({
                    success: false,
                    message: 'INVALID_IS_ACTIVE',
                    data: null
                });
            }
            template.isActive = isActive;
        }

        // Update lastModifiedBy
        template.lastModifiedBy = adminId;

        // Save the template
        try {
            await template.save();
        } catch (saveError: any) {
            console.error('Error saving email template:', saveError);
            // Handle validation errors from Mongoose
            if (saveError.name === 'ValidationError') {
                return res.status(400).json({
                    success: false,
                    message: 'VALIDATION_ERROR',
                    errors: Object.values(saveError.errors).map((err: any) => err.message),
                    data: null
                });
            }
            throw saveError; // Re-throw to be caught by outer catch
        }

        // Fetch updated template with populated fields
        const updatedTemplate = await EmailTemplate.findById(templateId)
            .populate('createdBy', 'username email')
            .populate('lastModifiedBy', 'username email')
            .lean();

        if (!updatedTemplate) {
            return res.status(404).json({
                success: false,
                message: 'TEMPLATE_NOT_FOUND_AFTER_UPDATE',
                data: null
            });
        }

        // Transform MongoDB _id to id
        const transformedTemplate = renameIdDeep(updatedTemplate);

        return res.status(200).json({
            success: true,
            message: 'TEMPLATE_UPDATED',
            data: transformedTemplate
        });
    } catch (error) {
        console.error('Error updating email template:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
});

