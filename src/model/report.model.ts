import mongoose, { Schema, Document, Model } from 'mongoose';
import { IReport, ReportStatus, ReportReason } from '@interface/report.interface';

interface IReportDocument extends Omit<IReport, 'id'>, Document { }

const ReportSchema = new Schema<IReportDocument>({
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    artworkId: { type: Schema.Types.ObjectId, ref: 'Artwork', required: true } as any,
    reason: { type: String, enum: ['inappropriate', 'copyright', 'spam', 'violence', 'nudity', 'hate_speech', 'other'] satisfies ReportReason[], required: true },
    description: { type: String },
    status: { type: String, enum: ['pending', 'reviewed', 'resolved', 'dismissed'] satisfies ReportStatus[], default: 'pending', required: true },
    adminNotes: { type: String },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' } as any,
    reviewedAt: { type: Date },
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

// Indexes
ReportSchema.index({ reporterId: 1 });
ReportSchema.index({ artworkId: 1 });
ReportSchema.index({ status: 1 });
ReportSchema.index({ createdAt: -1 });

const ReportModel: Model<IReportDocument> = mongoose.models.Report || mongoose.model<IReportDocument>('Report', ReportSchema);

export default ReportModel;