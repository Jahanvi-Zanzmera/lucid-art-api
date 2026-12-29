import { Types } from 'mongoose';
import { LicenseType, LicenseStatus, UsageRight, RestrictionType } from './license.interface';

export interface ILicenseAssignment {
    id: string; // mirror of _id
    licenseId: Types.ObjectId; // ref → License
    artworkId: Types.ObjectId; // ref → Artwork
    buyerId: Types.ObjectId; // ref → User
    artistId: Types.ObjectId; // ref → User
    status: any;
    selectedAssetIndex?: number;
    createdAt: Date;
    updatedAt: Date;
}

// Request interfaces for License Assignment API
export interface CreateLicenseAssignmentRequest {
    artworkId: string;
    buyerId: string;
    artistId: string;
    licenseType: LicenseType;
    price: number;
    currency: string;
    receiptUrl?: string;
    assignedBy?: string;
    notes?: string;
    licenseConfigId?: string; // If provided, use config's durationYears and other settings
    validUntil?: Date; // Optional - will be calculated from licenseConfigId's durationYears if provided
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

export interface UpdateLicenseAssignmentRequest {
    licenseType?: LicenseType;
    price?: number;
    currency?: string;
    status?: LicenseStatus;
    receiptUrl?: string;
    validUntil?: Date;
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
    notes?: string;
}
