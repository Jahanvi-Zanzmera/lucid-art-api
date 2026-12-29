import { Types } from 'mongoose';

export type PaymentType = 'license' | 'print';
export type PaymentProvider = 'Stripe' | 'PayPal';
export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded';

export interface IPayment {
    id: string; // mirror of _id
    buyerId: Types.ObjectId; // ref → Users
    artistId: Types.ObjectId; // ref → Users
    artworkId: Types.ObjectId; // ref → Artworks
    type: PaymentType; // license / print
    referenceId: Types.ObjectId; // links to License or PrintOrder
    provider: PaymentProvider; // Stripe / PayPal
    providerPaymentId: string; // e.g., Stripe payment_intent id or PayPal capture id
    amount: number;
    currency: string; // e.g., USD
    status: PaymentStatus;
    receiptUrl?: string;
    createdAt: Date;
    updatedAt: Date;
}