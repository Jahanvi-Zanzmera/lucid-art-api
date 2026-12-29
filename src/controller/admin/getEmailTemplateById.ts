import { Request, Response } from 'express';
import mongoose from 'mongoose';
import EmailTemplate from '../../model/emailTemplate.model';
import { asyncHandler } from '../../middleware/errorHandler';

export const getEmailTemplateByIdController = asyncHandler(async (req: Request, res: Response) => {
    const { templateId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(templateId)) {
        return res.status(400).json({
            success: false,
            message: 'INVALID_TEMPLATE_ID',
            data: []
        });
    }

    const template = await EmailTemplate.findById(templateId)
        .populate('createdBy', 'username email')
        .populate('lastModifiedBy', 'username email')
        .lean();

    if (!template) {
        return res.status(404).json({
            success: false,
            message: 'TEMPLATE_NOT_FOUND',
            data: []
        });
    }

    return res.status(200).json({
        success: true,
        message: 'TEMPLATE_FETCHED',
        data: template
    });
});

