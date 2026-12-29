import mongoose, { Schema, Document, Model } from 'mongoose';
import { IPayout, PayoutProvider, PayoutStatus } from '@interface/payout.interface';

interface IPayoutDocument extends Omit<IPayout, 'id'>, Document { }

const PayoutSchema = new Schema<IPayoutDocument>({
    artistId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    provider: { type: String, enum: ['Stripe', 'PayPal', 'Bank'] satisfies PayoutProvider[], required: true },
    providerPayoutId: { type: String },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true },
    status: { type: String, enum: ['pending', 'processing', 'completed', 'failed'] satisfies PayoutStatus[], default: 'pending', required: true },
    payoutPeriod: { type: String },
    requestedByArtist: { type: Boolean, default: false },
    processedAt: { type: Date },
}, {
    timestamps: { createdAt: true, updatedAt: false },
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

PayoutSchema.index({ artistId: 1, status: 1 });

const PayoutModel: Model<IPayoutDocument> = mongoose.models.Payout || mongoose.model<IPayoutDocument>('Payout', PayoutSchema);

export default PayoutModel;

