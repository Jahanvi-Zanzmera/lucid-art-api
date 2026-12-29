import { Types } from 'mongoose';

export type RefundReason = 'buyer_dispute' | 'fraud' | 'error';
export type RefundStatus = 'requested' | 'processed' | 'failed';

export interface IRefund {
    id: string; // mirror of _id
    paymentId: Types.ObjectId; // ref → Payments
    amount: number;
    reason: RefundReason;
    status: RefundStatus;
    createdAt: Date;
    processedAt?: Date;
}

