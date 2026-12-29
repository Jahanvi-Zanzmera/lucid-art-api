import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { QuestionnaireQuestionModel } from '../../model/questionnaire.model';

export const createQuestionnaireQuestionController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array(),
            data: []
        });
    }

    try {
        const {
            question,
            description,
            type,
            category,
            options,
            required,
            order
        } = req.body;

        // Create new question
        const questionData = {
            question,
            description: description || '',
            type,
            category,
            options: options || [],
            required: required !== undefined ? required : true,
            order: order || 0,
            isActive: true
        };

        const newQuestion = new QuestionnaireQuestionModel(questionData);
        await newQuestion.save();

        res.status(201).json({
            success: true,
            message: 'Questionnaire question created successfully',
            data: { question: newQuestion }
        });

    } catch (error) {
        console.error('Error creating questionnaire question:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: process.env.NODE_ENV === 'development' ? error : undefined,
            data: null
        });
    }
};
