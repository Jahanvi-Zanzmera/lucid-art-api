import mongoose, { Schema, Document, Model } from 'mongoose';
import { IQuestionnaireQuestion, IQuestionnaireTemplate, QuestionType, QuestionCategory } from '@interface/questionnaire.interface';

interface IQuestionnaireQuestionDocument extends Omit<IQuestionnaireQuestion, 'id'>, Document { }
interface IQuestionnaireTemplateDocument extends Omit<IQuestionnaireTemplate, 'id'>, Document { }

const QuestionOptionSchema = new Schema({
    id: { type: String, required: true },
    text: { type: String, required: true },
    value: { type: String, required: true },
}, { _id: false, id: false });

const QuestionnaireQuestionSchema = new Schema<IQuestionnaireQuestionDocument>({
    question: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    type: {
        type: String,
        enum: ['text', 'multiple_choice', 'rating', 'boolean'] satisfies QuestionType[],
        required: true
    },
    category: {
        type: String,
        enum: ['art_categories', 'referral_source', 'motivation', 'experience_level', 'platform_alignment', 'policy_agreement'] satisfies QuestionCategory[],
        required: true
    },
    options: { type: [QuestionOptionSchema], default: [] },
    required: { type: Boolean, default: true },
    order: { type: Number, required: true },
    isActive: { type: Boolean, default: true },
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_doc: any, ret: any) => {
            if (ret && ret._id) {
                ret.id = ret._id.toString();
                delete ret._id;
            }
            if (ret && ('__v' in ret)) {
                delete ret.__v;
            }
            return ret;
        }
    },
    toObject: { virtuals: true }
});

const QuestionnaireTemplateSchema = new Schema<IQuestionnaireTemplateDocument>({
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    version: { type: String, required: true, trim: true },
    questions: [{ type: Schema.Types.ObjectId, ref: 'QuestionnaireQuestion', required: true }],
    isActive: { type: Boolean, default: true },
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_doc: any, ret: any) => {
            if (ret && ret._id) {
                ret.id = ret._id.toString();
                delete ret._id;
            }
            if (ret && ('__v' in ret)) {
                delete ret.__v;
            }
            return ret;
        }
    },
    toObject: { virtuals: true }
});

// Indexes for QuestionnaireQuestion
QuestionnaireQuestionSchema.index({ category: 1 });
QuestionnaireQuestionSchema.index({ order: 1 });
QuestionnaireQuestionSchema.index({ isActive: 1 });



const QuestionnaireQuestionModel: Model<IQuestionnaireQuestionDocument> = mongoose.models.QuestionnaireQuestion || mongoose.model<IQuestionnaireQuestionDocument>('QuestionnaireQuestion', QuestionnaireQuestionSchema);



export { QuestionnaireQuestionModel };
