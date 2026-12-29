import mongoose, { Schema, Document, Model } from 'mongoose';
import {
    ILicenseCustomizationRequest,
    LicenseCustomizationStatus,
    LicenseCustomizationRequesterRole,
    LicenseCustomizationRequestType,
    LicenseCustomizationPriority
} from '../interface/license-customization.interface';

interface ILicenseCustomizationRequestDocument extends Omit<ILicenseCustomizationRequest, 'id'>, Document { }

const LicenseCustomizationRequestSchema = new Schema<ILicenseCustomizationRequestDocument>({
    requesterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    requesterRole: { type: String, enum: ['artist', 'buyer'] satisfies LicenseCustomizationRequesterRole[], required: true },
    requestType: { type: String, enum: ['new_license', 'update_license', 'other'] satisfies LicenseCustomizationRequestType[], default: 'other', required: true },
    artworkId: { type: Schema.Types.ObjectId, ref: 'Artwork' },
    licenseConfigId: { type: Schema.Types.ObjectId, ref: 'License' },
    currentLicenseId: { type: Schema.Types.ObjectId, ref: 'License' },
    priority: { type: String, enum: ['low', 'medium', 'high'] satisfies LicenseCustomizationPriority[], default: 'medium', required: true },
    status: { type: String, enum: ['pending', 'in_review', 'approved', 'rejected', 'completed'] satisfies LicenseCustomizationStatus[], default: 'pending', required: true },
    payload: {
        message: { type: String, required: true },
        desiredLicenseType: { type: String }, // Flexible: allows any license type
        desiredPrice: { type: Number },
        desiredCurrency: { type: String },
        desiredDurationDays: { type: String },
        usageRights: { type: [String], enum: ['print', 'digital', 'web', 'social_media', 'advertising', 'merchandise', 'broadcast', 'unlimited'], default: [] },
        restrictions: { type: [String], enum: ['no_resale', 'attribution_required', 'no_modification', 'no_commercial', 'territory_restricted', 'time_limited'], default: [] },
    },
    adminNotes: { type: String },
    adminId: { type: Schema.Types.ObjectId, ref: 'User' },
    respondedAt: { type: Date },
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

LicenseCustomizationRequestSchema.index({ requesterId: 1, status: 1, createdAt: -1 });
LicenseCustomizationRequestSchema.index({ status: 1, createdAt: -1 });
LicenseCustomizationRequestSchema.index({ requestType: 1 });

const LicenseCustomizationRequestModel: Model<ILicenseCustomizationRequestDocument> =
    mongoose.models.LicenseCustomizationRequest || mongoose.model<ILicenseCustomizationRequestDocument>('LicenseCustomizationRequest', LicenseCustomizationRequestSchema);

export default LicenseCustomizationRequestModel;


