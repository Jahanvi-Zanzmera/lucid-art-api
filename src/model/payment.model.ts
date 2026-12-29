import mongoose, { Schema, Document, Model } from 'mongoose';
import { IPayment, PaymentProvider, PaymentStatus, PaymentType } from '@interface/payment.interface';

interface IPaymentDocument extends Omit<IPayment, 'id'>, Document { }

const PaymentSchema = new Schema<IPaymentDocument>({
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    artistId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    artworkId: { type: Schema.Types.ObjectId, ref: 'Artwork', required: true } as any,
    type: { type: String, enum: ['license', 'print'] satisfies PaymentType[], required: true },
    referenceId: { type: Schema.Types.ObjectId, required: true } as any,
    provider: { type: String, enum: ['Stripe', 'PayPal'] satisfies PaymentProvider[], required: true },
    providerPaymentId: { type: String, required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true },
    status: { type: String, enum: ['pending', 'completed', 'failed', 'refunded'] satisfies PaymentStatus[], default: 'pending', required: true },
    receiptUrl: { type: String },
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

PaymentSchema.index({ buyerId: 1, artistId: 1, artworkId: 1, type: 1 });

const PaymentModel: Model<IPaymentDocument> = mongoose.models.Payment || mongoose.model<IPaymentDocument>('Payment', PaymentSchema);

export default PaymentModel;

