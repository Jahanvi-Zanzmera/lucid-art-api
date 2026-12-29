import mongoose, { Schema, Document, Model } from 'mongoose';
import { IRefund, RefundReason, RefundStatus } from '@interface/refund.interface';

interface IRefundDocument extends Omit<IRefund, 'id'>, Document { }

const RefundSchema = new Schema<IRefundDocument>({
    paymentId: { type: Schema.Types.ObjectId, ref: 'Payment', required: true } as any,
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, enum: ['buyer_dispute', 'fraud', 'error'] satisfies RefundReason[], required: true },
    status: { type: String, enum: ['requested', 'processed', 'failed'] satisfies RefundStatus[], default: 'requested', required: true },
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

RefundSchema.index({ paymentId: 1 });

const RefundModel: Model<IRefundDocument> = mongoose.models.Refund || mongoose.model<IRefundDocument>('Refund', RefundSchema);

export default RefundModel;

