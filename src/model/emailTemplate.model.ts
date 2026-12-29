import mongoose, { Schema, Document, Model } from 'mongoose';
import { EmailTemplateCategory, IEmailTemplate } from '@interface/emailTemplate.interface';

interface IEmailTemplateDocument extends Omit<IEmailTemplate, 'id'>, Document { }

const EmailTemplateSchema = new Schema<IEmailTemplateDocument>({
    name: { type: String, required: true, unique: true, trim: true },
    subject: { type: String, required: true, trim: true },
    htmlContent: { type: String, required: true },
    textContent: { type: String, default: null },
    variables: [{ type: String }], // e.g., ['username', 'email', 'resetLink']
    category: {
        type: String,
        enum: ['system', 'user', 'transaction', 'marketing', 'notification'] satisfies EmailTemplateCategory[],
        default: 'system',
        required: true
    },
    isActive: { type: Boolean, default: true },
    description: { type: String, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    lastModifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null } as any,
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

// Note: name index is automatically created by unique: true in schema
EmailTemplateSchema.index({ category: 1 });
EmailTemplateSchema.index({ isActive: 1 });

const EmailTemplateModel: Model<IEmailTemplateDocument> = mongoose.models.EmailTemplate || mongoose.model<IEmailTemplateDocument>('EmailTemplate', EmailTemplateSchema);

export default EmailTemplateModel;

