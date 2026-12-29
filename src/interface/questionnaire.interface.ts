import { Types } from 'mongoose';

export type QuestionType = 'text' | 'multiple_choice' | 'rating' | 'boolean';
export type QuestionCategory = 'art_categories' |'referral_source' | 'motivation' | 'experience_level' | 'platform_alignment' | 'policy_agreement' | 'business_goals' | 'technical_skills';

export interface QuestionOption {
    id: string;
    text: string;
    value: string;
}

export interface IQuestionnaireQuestion {
    id: string; // mirror of _id as string
    question: string;
    description?: string;
    type: QuestionType;
    category: QuestionCategory;
    options?: QuestionOption[]; // For multiple choice questions
    required: boolean;
    order: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface IQuestionnaireTemplate {
    id: string; // mirror of _id as string
    name: string;
    description: string;
    version: string;
    questions: Types.ObjectId[]; // ref to QuestionnaireQuestion
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}
