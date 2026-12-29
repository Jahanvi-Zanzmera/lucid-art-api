import { Request, Response } from 'express';
import { QuestionnaireQuestionModel } from '../../model/questionnaire.model';

export const deleteQuestionnaireQuestionController = async (req: Request, res: Response) => {
    try {
        const { questionId } = req.params;

        // Check if question exists
        const question = await QuestionnaireQuestionModel.findById(questionId);
        if (!question) {
            return res.status(404).json({
                success: false,
                message: 'Questionnaire question not found',
                data: null
            });
        }

        // Soft delete by setting isActive to false
        await QuestionnaireQuestionModel.findByIdAndUpdate(questionId, {
            isActive: false
        });

        res.status(200).json({
            success: true,
            message: 'Questionnaire question deleted successfully',
            data: null
        });

    } catch (error) {
        console.error('Error deleting questionnaire question:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: process.env.NODE_ENV === 'development' ? error : undefined,
            data: null
        });
    }
};
