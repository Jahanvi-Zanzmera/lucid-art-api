import { Types } from 'mongoose';

export type UserRole = 'buyer' | 'artist' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'pending';

export interface SocialLinks {
    website?: string;
    twitter?: string;
    instagram?: string;
    facebook?: string;
    youtube?: string;
    tiktok?: string;
    [key: string]: string | undefined;
}

export interface PayoutDetails {
    stripeAccountId?: string; // Stripe connected account ID
}

export interface IUser {
    id: string; // mirror of _id as string
    email: string;
    secretId: Types.ObjectId; // ref to UserSecret
    role: UserRole;
    username: string;
    fullName: string;
    bio?: string;
    avtarUrl?: string;
    featuredImageUrl?: string;
    location?: string;
    socialLinks?: SocialLinks;
    status: UserStatus;
    payoutDetails?: PayoutDetails;
    isDeleted: boolean;
    isVerified: boolean;
    termsAccepted: boolean;
    termsAcceptedAt?: Date;
    tokensValidAfter?: Date; // sessions issued before this moment are rejected
    availableForAssignment?: boolean; // Artist availability for assignment requests
    createdAt: Date;
    updatedAt: Date;
}

