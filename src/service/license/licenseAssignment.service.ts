import type { CreateLicenseAssignmentRequest } from '../../interface/license-assignment.interface';
import { CustomError } from '../../middleware/errorHandler';
import Artwork from '../../model/artwork.model';
import LicenseAssignment from '../../model/license-assignment.model';
import License from '../../model/license.model';
import User from '../../model/user.model';

/** `licenseType` lives on the license, not on the assignment, so it has to be read through it. */
async function hasActiveLicense(artworkId: string, buyerId: string, licenseType: string): Promise<boolean> {
    const assignments = await LicenseAssignment.find({ artworkId, buyerId, status: 'active' })
        .populate<{ licenseId: { licenseType: string } | null }>('licenseId', 'licenseType')
        .lean();
    return assignments.some(({ licenseId }) => licenseId?.licenseType === licenseType);
}

/** Issues a license by hand. Terms missing from the request are inherited from the license configuration. */
export async function assignLicenseManually(request: CreateLicenseAssignmentRequest, assignedBy: string) {
    const {
        artworkId,
        buyerId,
        artistId,
        licenseType,
        price,
        currency,
        receiptUrl,
        notes,
        validUntil,
        licenseConfigId, // If provided, use config's durationYears
        usageRights = [],
        restrictions = [],
        maxCopies,
        maxPrintSize,
        territory = [],
        distributionChannels = [],
        attributionRequired = false,
        attributionText,
        commercialUseAllowed = false,
        resaleAllowed = false,
        modificationAllowed = false
    } = request;

    const [artwork, buyer, artist] = await Promise.all([
        Artwork.findById(artworkId),
        User.findById(buyerId),
        User.findById(artistId),
    ]);
    if (!artwork) throw new CustomError('Artwork not found', 404);
    if (!buyer) throw new CustomError('Buyer not found', 404);
    if (!artist) throw new CustomError('Artist not found', 404);
    if (await hasActiveLicense(artworkId, buyerId, licenseType)) {
        throw new CustomError('License assignment already exists for this artwork and buyer', 409);
    }

    // Get license config if provided to use durationYears
    let durationYears: number | null = null;
    let calculatedValidUntil: Date | undefined = undefined;
    const purchaseDate = new Date(); // Purchase date is now
    let finalUsageRights = usageRights;
    let finalRestrictions = restrictions;
    let finalMaxCopies = maxCopies;
    let finalMaxPrintSize = maxPrintSize;
    let finalTerritory = territory;
    let finalDistributionChannels = distributionChannels;
    let finalAttributionRequired = attributionRequired;
    let finalAttributionText = attributionText;
    let finalCommercialUseAllowed = commercialUseAllowed;
    let finalResaleAllowed = resaleAllowed;
    let finalModificationAllowed = modificationAllowed;

    if (licenseConfigId) {
        const licenseConfig = await License.findById(licenseConfigId);
        if (licenseConfig && licenseConfig.isReusable) {
            durationYears = licenseConfig.durationYears || null;
            // Use config's values if not provided in request
            if (finalUsageRights.length === 0 && licenseConfig.usageRights) {
                finalUsageRights = licenseConfig.usageRights;
            }
            if (finalRestrictions.length === 0 && licenseConfig.restrictions) {
                finalRestrictions = licenseConfig.restrictions;
            }
            if (!finalMaxCopies && licenseConfig.maxCopies) {
                finalMaxCopies = licenseConfig.maxCopies;
            }
            if (!finalMaxPrintSize && licenseConfig.maxPrintSize) {
                finalMaxPrintSize = licenseConfig.maxPrintSize;
            }
            if (finalTerritory.length === 0 && licenseConfig.territory) {
                finalTerritory = licenseConfig.territory;
            }
            if (finalDistributionChannels.length === 0 && licenseConfig.distributionChannels) {
                finalDistributionChannels = licenseConfig.distributionChannels;
            }
            if (finalAttributionRequired === false && licenseConfig.attributionRequired) {
                finalAttributionRequired = licenseConfig.attributionRequired;
            }
            if (!finalAttributionText && licenseConfig.attributionText) {
                finalAttributionText = licenseConfig.attributionText;
            }
            if (finalCommercialUseAllowed === false && licenseConfig.commercialUseAllowed) {
                finalCommercialUseAllowed = licenseConfig.commercialUseAllowed;
            }
            if (finalResaleAllowed === false && licenseConfig.resaleAllowed) {
                finalResaleAllowed = licenseConfig.resaleAllowed;
            }
            if (finalModificationAllowed === false && licenseConfig.modificationAllowed) {
                finalModificationAllowed = licenseConfig.modificationAllowed;
            }
        }
    }

    // Calculate validUntil from durationYears if provided
    if (durationYears && durationYears > 0) {
        calculatedValidUntil = new Date(purchaseDate);
        calculatedValidUntil.setFullYear(calculatedValidUntil.getFullYear() + durationYears);
    } else if (validUntil) {
        // Use provided validUntil if no durationYears
        calculatedValidUntil = new Date(validUntil);
    }

    // Create the core license first
    const newLicense = new License({
        licenseType,
        price,
        currency,
        status: 'active',
        receiptUrl,
        isPerpetual: !calculatedValidUntil,
        autoRenew: false,
        usageRights: finalUsageRights,
        restrictions: finalRestrictions,
        maxCopies: finalMaxCopies,
        maxPrintSize: finalMaxPrintSize,
        territory: finalTerritory,
        distributionChannels: finalDistributionChannels,
        attributionRequired: finalAttributionRequired,
        attributionText: finalAttributionText,
        commercialUseAllowed: finalCommercialUseAllowed,
        resaleAllowed: finalResaleAllowed,
        modificationAllowed: finalModificationAllowed,
        createdBy: assignedBy,
        isReusable: false
    });

    const savedLicense = await newLicense.save();

    // Create the license assignment with populated data
    const newAssignment = new LicenseAssignment({
        licenseId: savedLicense._id,
        artworkId,
        buyerId,
        artistId,
        licenseType,
        price,
        currency,
        status: 'active',
        receiptUrl,
        usageRights: finalUsageRights,
        restrictions: finalRestrictions,
        maxCopies: finalMaxCopies,
        maxPrintSize: finalMaxPrintSize,
        territory: finalTerritory,
        distributionChannels: finalDistributionChannels,
        attributionRequired: finalAttributionRequired,
        attributionText: finalAttributionText,
        commercialUseAllowed: finalCommercialUseAllowed,
        resaleAllowed: finalResaleAllowed,
        modificationAllowed: finalModificationAllowed,
        assignedBy: assignedBy,
        assignedAt: purchaseDate,
        expiresAt: calculatedValidUntil,
        notes,

        // Store populated data for easy access
        artwork: {
            id: String(artwork._id),
            title: artwork.title,
            description: artwork.description,
            status: artwork.status,
            orientation: artwork.orientation,
            assets: artwork.assets || [],
            primaryAssetIndex: artwork.primaryAssetIndex || 0
        },

        buyer: {
            id: String(buyer._id),
            username: buyer.username,
            email: buyer.email,
            bio: buyer.bio,
            avatarUrl: buyer.avtarUrl,
            location: buyer.location,
            status: buyer.status,
            isVerified: buyer.isVerified
        },

        artist: {
            id: String(artist._id),
            username: artist.username,
            email: artist.email,
            bio: artist.bio,
            avatarUrl: artist.avtarUrl,
            location: artist.location,
            status: artist.status,
            isVerified: artist.isVerified
        }
    });

    const savedAssignment = await newAssignment.save();

    return savedAssignment.toObject();
}
