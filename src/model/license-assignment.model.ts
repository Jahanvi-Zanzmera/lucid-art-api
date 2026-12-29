import mongoose, { Schema, Document, Model } from 'mongoose';
import { ILicenseAssignment } from '../interface/license-assignment.interface';

export interface ILicenseAssignmentDocument extends Omit<ILicenseAssignment, 'id'>, Document { }

const LicenseAssignmentSchema = new Schema<ILicenseAssignmentDocument>({
    licenseId: { type: Schema.Types.ObjectId, ref: 'License', required: true },
    artworkId: { type: Schema.Types.ObjectId, ref: 'Artwork', required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    artistId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['active', 'revoked', 'refunded'], default: 'active', required: true },
    selectedAssetIndex: { type: Number },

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
LicenseAssignmentSchema.index({ licenseId: 1 });
LicenseAssignmentSchema.index({ artworkId: 1 });
LicenseAssignmentSchema.index({ buyerId: 1 });
LicenseAssignmentSchema.index({ artistId: 1 });

const LicenseAssignmentModel: Model<ILicenseAssignmentDocument> =
    mongoose.models.LicenseAssignment || mongoose.model<ILicenseAssignmentDocument>('LicenseAssignment', LicenseAssignmentSchema);

export default LicenseAssignmentModel;
