import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import License from '../../model/license.model';
import LicenseAssignment from '../../model/license-assignment.model';
import User from '../../model/user.model';
import Artwork from '../../model/artwork.model';
import { renameIdDeep } from '../../service/renameId';
import { CreateLicenseAssignmentRequest } from '../../interface/license-assignment.interface';

// Create new license assignment
export const createLicenseAssignmentController = async (req: Request, res: Response): Promise<void> => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
            return;
        }

        const {
            artworkId,
            buyerId,
            artistId,
            licenseType,
            price,
            currency,
            receiptUrl,
            assignedBy,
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
        }: CreateLicenseAssignmentRequest = req.body;

        // Validate required fields
        if (!artworkId || !buyerId || !artistId || !licenseType || !price || !currency) {
            res.status(400).json({
                success: false,
                message: 'Missing required fields: artworkId, buyerId, artistId, licenseType, price, currency'
            });
            return;
        }

        // Verify that artwork exists and get its details
        const artwork = await Artwork.findById(artworkId);
        if (!artwork) {
            res.status(404).json({
                success: false,
                message: 'Artwork not found'
            });
            return;
        }

        // Verify that buyer exists and get their details
        const buyer = await User.findById(buyerId);
        if (!buyer) {
            res.status(404).json({
                success: false,
                message: 'Buyer not found'
            });
            return;
        }

        // Verify that artist exists and get their details
        const artist = await User.findById(artistId);
        if (!artist) {
            res.status(404).json({
                success: false,
                message: 'Artist not found'
            });
            return;
        }

        // Check if license assignment already exists for this artwork and buyer
        const existingAssignment = await LicenseAssignment.findOne({
            artworkId,
            buyerId,
            licenseType
        });

        if (existingAssignment) {
            res.status(409).json({
                success: false,
                message: 'License assignment already exists for this artwork and buyer'
            });
            return;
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
            createdBy: assignedBy || req.user?.id,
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
            assignedBy: assignedBy || req.user?.id,
            assignedAt: purchaseDate,
            expiresAt: calculatedValidUntil,
            notes,

            // Store populated data for easy access
            artwork: {
                id: (artwork._id as any).toString(),
                title: artwork.title,
                description: artwork.description,
                status: artwork.status,
                orientation: artwork.orientation,
                assets: artwork.assets || [],
                primaryAssetIndex: artwork.primaryAssetIndex || 0
            },

            buyer: {
                id: (buyer._id as any).toString(),
                username: buyer.username,
                email: buyer.email,
                bio: buyer.bio,
                avatarUrl: buyer.avtarUrl,
                location: buyer.location,
                status: buyer.status,
                isVerified: buyer.isVerified
            },

            artist: {
                id: (artist._id as any).toString(),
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

        // Convert Mongoose document to plain object to avoid circular references
        const assignmentObject = savedAssignment.toObject();

        res.status(201).json({
            success: true,
            message: 'License assignment created successfully',
            data: renameIdDeep(assignmentObject)
        });
    } catch (error) {
        console.error('Error creating license assignment:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};
