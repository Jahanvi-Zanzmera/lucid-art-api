import { Request, Response } from 'express';
import { QuestionnaireQuestionModel } from '../../model/questionnaire.model';

export const updateQuestionnaireQuestionController = async (req: Request, res: Response) => {
    try {
        const { questionId } = req.params;
        const updateData = req.body;

        // Validate question exists
        const existingQuestion = await QuestionnaireQuestionModel.findById(questionId);
        if (!existingQuestion) {
            return res.status(404).json({
                success: false,
                message: 'Questionnaire question not found',
                data: null
            });
        }

        // Validate question type if provided
        if (updateData.type) {
            const validTypes = ['text', 'multiple_choice', 'rating', 'boolean'];
            if (!validTypes.includes(updateData.type)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid question type. Must be one of: text, multiple_choice, rating, boolean',
                    data: null
                });
            }
        }

        // Validate category if provided
        if (updateData.category) {
            const validCategories = ['artistic_style', 'project_preferences', 'collaboration', 'business_goals', 'technical_skills'];
            if (!validCategories.includes(updateData.category)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid category. Must be one of: artistic_style, project_preferences, collaboration, business_goals, technical_skills',
                    data: null
                });
            }
        }

        // For multiple choice questions, validate options
        if (updateData.type === 'multiple_choice' && (!updateData.options || updateData.options.length === 0)) {
            return res.status(400).json({
                success: false,
                message: 'Multiple choice questions require options',
                data: null
            });
        }

        // Update question
        const updatedQuestion = await QuestionnaireQuestionModel.findByIdAndUpdate(
            questionId,
            updateData,
            { new: true, runValidators: true }
        );

        res.status(200).json({
            success: true,
            message: 'Questionnaire question updated successfully',
            data: { question: updatedQuestion }
        });

    } catch (error) {
        console.error('Error updating questionnaire question:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: process.env.NODE_ENV === 'development' ? error : undefined,
            data: null
        });
    }
};
