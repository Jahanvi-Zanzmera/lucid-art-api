import mongoose, { Schema, Document, Model } from 'mongoose';
import { ILicense, LicenseType, LicenseStatus, UsageRight, RestrictionType } from '../interface/license.interface';

interface ILicenseDocument extends Omit<ILicense, 'id'>, Document { }

const LicenseSchema = new Schema<ILicenseDocument>({
    licenseType: { type: String, required: true }, // Flexible: allows any license type
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true },
    status: { type: String, enum: ['active', 'revoked', 'refunded', 'expired'] satisfies LicenseStatus[], default: 'active', required: true },
    receiptUrl: { type: String },

    // License expiration details
    durationYears: { type: Number, default: null }, // Duration in years (for license configurations - expiration calculated at purchase time)
    isPerpetual: { type: Boolean, default: false },
    autoRenew: { type: Boolean, default: false },

    // Content License Agreement terms
    usageRights: { type: [String], enum: ['print', 'digital', 'web', 'social_media', 'advertising', 'merchandise', 'broadcast', 'unlimited'] satisfies UsageRight[], default: [] },
    restrictions: { type: [String], enum: ['no_resale', 'attribution_required', 'no_modification', 'no_commercial', 'territory_restricted', 'time_limited'] satisfies RestrictionType[], default: [] },
    maxCopies: { type: Number, required: false, default: null },
    maxPrintSize: { type: String, required: false, default: null },

    // Territory and distribution rights
    territory: { type: [String], default: [] },
    distributionChannels: { type: [String], default: [] },

    // Attribution requirements
    attributionRequired: { type: Boolean, default: false },
    attributionText: { type: String },

    // Commercial use specifics
    commercialUseAllowed: { type: Boolean, default: false },
    resaleAllowed: { type: Boolean, default: false },
    modificationAllowed: { type: Boolean, default: false },

    // License metadata
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isReusable: { type: Boolean, default: false },
    name: { type: String },
    description: { type: String }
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

// Indexes for better performance
LicenseSchema.index({ licenseType: 1 });
LicenseSchema.index({ status: 1 });
LicenseSchema.index({ isReusable: 1 });
LicenseSchema.index({ name: 1 });
LicenseSchema.index({ createdBy: 1 });
LicenseSchema.index({ durationYears: 1 });

const LicenseModel: Model<ILicenseDocument> = mongoose.models.License || mongoose.model<ILicenseDocument>('License', LicenseSchema);

export default LicenseModel;

