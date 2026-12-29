import { Types } from 'mongoose';
import { LicenseType, UsageRight, RestrictionType } from './license.interface';

export type LicenseCustomizationStatus = 'pending' | 'in_review' | 'approved' | 'rejected' | 'completed';
export type LicenseCustomizationRequesterRole = 'artist' | 'buyer';
export type LicenseCustomizationRequestType = 'new_license' | 'update_license' | 'other';
export type LicenseCustomizationPriority = 'low' | 'medium' | 'high';

export interface LicenseCustomizationPayload {
    message: string;
    desiredLicenseType?: LicenseType;
    desiredPrice?: number;
    desiredCurrency?: string;
    desiredDurationDays?: number;
    usageRights?: UsageRight[];
    restrictions?: RestrictionType[];
}

export interface ILicenseCustomizationRequest {
    id: string;
    requesterId: Types.ObjectId;
    requesterRole: LicenseCustomizationRequesterRole;
    requestType: LicenseCustomizationRequestType;
    artworkId?: Types.ObjectId;
    licenseConfigId?: Types.ObjectId;
    currentLicenseId?: Types.ObjectId;
    priority: LicenseCustomizationPriority;
    status: LicenseCustomizationStatus;
    payload: LicenseCustomizationPayload;
    adminNotes?: string;
    adminId?: Types.ObjectId;
    respondedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateLicenseCustomizationRequestBody {
    requestType?: LicenseCustomizationRequestType;
    artworkId?: string;
    licenseConfigId?: string;
    currentLicenseId?: string;
    priority?: LicenseCustomizationPriority;
    message: string;
    desiredLicenseType?: LicenseType;
    desiredPrice?: number;
    desiredCurrency?: string;
    desiredDurationDays?: number;
    usageRights?: UsageRight[];
    restrictions?: RestrictionType[];
}

export interface UpdateLicenseCustomizationStatusBody {
    status?: LicenseCustomizationStatus;
    adminNotes?: string;
    requestType?: LicenseCustomizationRequestType;
    priority?: LicenseCustomizationPriority;
    payload?: Partial<LicenseCustomizationPayload>;
    artworkId?: string;
    licenseConfigId?: string;
    currentLicenseId?: string;
}


