import { Types } from 'mongoose';

export type LicenseType = string; // Flexible: allows any license type (e.g., 'personal', 'commercial', 'exclusive', 'editorial', etc.)
export type LicenseStatus = 'active' | 'revoked' | 'refunded' | 'expired';
export type UsageRight = 'print' | 'digital' | 'web' | 'social_media' | 'advertising' | 'merchandise' | 'broadcast' | 'unlimited';
export type RestrictionType = 'no_resale' | 'attribution_required' | 'no_modification' | 'no_commercial' | 'territory_restricted' | 'time_limited';

export interface ILicense {
    id: string; // mirror of _id
    licenseType: LicenseType;
    price: number;
    currency: string; // e.g., USD, EUR, GBP
    status: LicenseStatus;
    receiptUrl?: string;

    // License expiration details
    durationYears?: number; // Duration in years (for license configurations - expiration calculated at purchase time: purchaseDate + durationYears)
    isPerpetual: boolean; // If true, license never expires
    autoRenew: boolean; // If license should auto-renew

    // Content License Agreement terms
    usageRights: UsageRight[]; // Array of specific usage rights
    restrictions: RestrictionType[]; // Array of specific restrictions
    maxCopies?: number; // Maximum number of copies allowed
    maxPrintSize?: string; // Maximum print size allowed (e.g., "A4", "A3", "unlimited")

    // Territory and distribution rights
    territory?: string[]; // Allowed territories (e.g., ['US', 'EU', 'Global'])
    distributionChannels?: string[]; // Allowed distribution channels

    // Attribution requirements
    attributionRequired: boolean;
    attributionText?: string; // Custom attribution text

    // Commercial use specifics
    commercialUseAllowed: boolean;
    resaleAllowed: boolean;
    modificationAllowed: boolean;

    // License metadata
    createdBy: Types.ObjectId; // Admin who created this license configuration
    isReusable: boolean; // If this configuration is reusable
    name?: string; // Name of the license configuration
    description?: string; // Description of the license terms

    createdAt: Date;
    updatedAt: Date;
}

// Request interfaces for License Management API
export interface CreateLicenseConfigRequest {
    licenseType: LicenseType;
    price: number;
    currency: string;
    name: string;
    description?: string;
    durationYears?: number; // Duration in years (for license configurations)
    validUntil?: Date; // Deprecated for configs - use durationYears instead
    isPerpetual?: boolean;
    autoRenew?: boolean;
    usageRights?: UsageRight[];
    restrictions?: RestrictionType[];
    maxCopies?: number;
    maxPrintSize?: string;
    territory?: string[];
    distributionChannels?: string[];
    attributionRequired?: boolean;
    attributionText?: string;
    commercialUseAllowed?: boolean;
    resaleAllowed?: boolean;
    modificationAllowed?: boolean;
}

export interface UpdateLicenseConfigRequest {
    licenseType?: LicenseType;
    price?: number;
    currency?: string;
    name?: string;
    description?: string;
    status?: LicenseStatus;
    durationYears?: number; // Duration in years (for license configurations)
    validUntil?: Date; // Deprecated for configs - use durationYears instead
    isPerpetual?: boolean;
    autoRenew?: boolean;
    usageRights?: UsageRight[];
    restrictions?: RestrictionType[];
    maxCopies?: number;
    maxPrintSize?: string;
    territory?: string[];
    distributionChannels?: string[];
    attributionRequired?: boolean;
    attributionText?: string;
    commercialUseAllowed?: boolean;
    resaleAllowed?: boolean;
    modificationAllowed?: boolean;
}


