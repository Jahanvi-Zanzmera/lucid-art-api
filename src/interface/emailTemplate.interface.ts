import { Types } from 'mongoose';

export type EmailTemplateCategory = 'system' | 'user' | 'transaction' | 'marketing' | 'notification';

export interface IEmailTemplate {
    id: string;
    name: string; // unique identifier like 'welcome-email', 'password-reset'
    subject: string;
    htmlContent: string;
    textContent: string | null;
    variables: string[]; // list of variable names that can be replaced in the template
    category: EmailTemplateCategory;
    isActive: boolean;
    description: string | null;
    createdBy: Types.ObjectId; // ref → User (admin)
    lastModifiedBy: Types.ObjectId | null; // ref → User (admin)
    createdAt: Date;
    updatedAt: Date;
}

