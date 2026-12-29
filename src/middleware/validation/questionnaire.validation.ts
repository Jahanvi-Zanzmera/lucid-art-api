import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';

// Validation for creating questionnaire question
export const validateCreateQuestionnaireQuestion = (req: Request, res: Response, next: NextFunction) => {
    const schema = Joi.object({
        question: Joi.string().min(5).max(500).required(),
        description: Joi.string().max(1000).optional(),
        type: Joi.string().valid('text', 'multiple_choice', 'rating', 'boolean').required(),
        category: Joi.string().valid('art_categories', 'referral_source', 'motivation', 'experience_level', 'platform_alignment', 'policy_agreement').required(),
        options: Joi.array().items(
            Joi.object({
                id: Joi.string().required(),
                text: Joi.string().required(),
                value: Joi.string().required()
            })
        ).optional(),
        required: Joi.boolean().default(true),
        order: Joi.number().integer().min(0).default(0)
    });

    const { error } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({
            success: false,
            message: 'Validation error',
            errors: error.details.map(detail => ({
                field: detail.path.join('.'),
                message: detail.message
            })),
            data: null
        });
    }

    next();
};

// Validation for updating questionnaire question
export const validateUpdateQuestionnaireQuestion = (req: Request, res: Response, next: NextFunction) => {
    const schema = Joi.object({
        question: Joi.string().min(5).max(500).optional(),
        description: Joi.string().max(1000).optional(),
        type: Joi.string().valid('text', 'multiple_choice', 'rating', 'boolean').optional(),
        category: Joi.string().valid('artistic_style', 'project_preferences', 'collaboration', 'business_goals', 'technical_skills').optional(),
        options: Joi.array().items(
            Joi.object({
                id: Joi.string().required(),
                text: Joi.string().required(),
                value: Joi.string().required()
            })
        ).optional(),
        required: Joi.boolean().optional(),
        order: Joi.number().integer().min(0).optional(),
        isActive: Joi.boolean().optional()
    });

    const { error } = schema.validate(req.body);
    if (error) {
        return res.status(400).json({
            success: false,
            message: 'Validation error',
            errors: error.details.map(detail => ({
                field: detail.path.join('.'),
                message: detail.message
            })),
            data: null
        });
    }

    next();
};
