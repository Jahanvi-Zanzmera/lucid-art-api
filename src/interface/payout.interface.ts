import { Types } from 'mongoose';

export type PayoutProvider = 'Stripe' | 'PayPal' | 'Bank';
export type PayoutStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface IPayout {
    id: string; // mirror of _id
    artistId: Types.ObjectId; // ref → Users
    provider: PayoutProvider; // Stripe / PayPal / Bank
    providerPayoutId?: string; // e.g., Stripe payout id
    amount: number;
    currency: string; // e.g., USD
    status: PayoutStatus;
    payoutPeriod?: string; // e.g., Sep-2025
    requestedByArtist?: boolean; // yes/no
    createdAt: Date;
    processedAt?: Date;
}