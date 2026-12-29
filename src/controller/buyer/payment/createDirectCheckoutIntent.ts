import { Request, Response } from 'express';
import ArtworkModel from '../../../model/artwork.model';
import LicenseModel from '../../../model/license.model';
import { createPaymentIntent, calculatePaymentBreakdown } from '../../../service/payment/stripe.service';
import { renameIdDeep } from '../../../service/renameId';
import mongoose from 'mongoose';

export const createDirectCheckoutIntentController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        const buyerId = authUser._id;
        const { artworkId, licenseIds, selectedAssetIndex } = req.body;

        if (!artworkId) {
            return res.status(400).json({
                success: false,
                message: 'Artwork ID is required',
                data: null
            });
        }

        if (!mongoose.Types.ObjectId.isValid(artworkId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid artwork ID',
                data: null
            });
        }

        // Get artwork - need license field to validate provided licenseIds are linked to this artwork
        const artwork = await ArtworkModel.findById(artworkId)
            .select('title status artistId license')
            .lean();

        if (!artwork || artwork.status !== 'published') {
            return res.status(404).json({
                success: false,
                message: 'Artwork not found or not available for purchase',
                data: null
            });
        }

        // Validate and get license details
        // IMPORTANT: Always fetch license prices from License model, not from artwork.licenseOptions
        const itemsForPayment: Array<{
            artworkId: string;
            licenseId?: string;
            licenseName?: string;
            licenseType?: string;
            artistId: string;
            unitPrice: number;
            quantity: number;
            currency: string;
        }> = [];

        // If licenseIds are provided, always process them (fetch prices from License model)
        if (licenseIds && Array.isArray(licenseIds) && licenseIds.length > 0) {
            // Get artwork's linked license IDs for validation
            const artworkLicenseIds = (artwork as any).license || [];
            const artworkLicenseIdsString = artworkLicenseIds.map((id: any) => String(id));

            for (const licenseId of licenseIds) {
                if (!mongoose.Types.ObjectId.isValid(licenseId)) {
                    return res.status(400).json({
                        success: false,
                        message: `Invalid license ID: ${licenseId}`,
                        data: null
                    });
                }

                // Validate that the license is linked to this artwork (if artwork has licenses linked)
                if (artworkLicenseIdsString.length > 0 && !artworkLicenseIdsString.includes(String(licenseId))) {
                    return res.status(400).json({
                        success: false,
                        message: `License ${licenseId} is not available for this artwork. Please select a valid license.`,
                        data: null
                    });
                }

                // Fetch license from License model - this is the single source of truth for license prices
                const license = await LicenseModel.findById(licenseId).lean();

                if (!license) {
                    console.error('License not found:', { licenseId, artworkId });
                    return res.status(400).json({
                        success: false,
                        message: `License not found. Please refresh the page and try again.`,
                        data: null
                    });
                }

                // Log full license object for debugging
                console.log('Full license object from DB:', {
                    licenseId,
                    _id: license._id,
                    name: license.name,
                    licenseType: license.licenseType,
                    price: license.price,
                    priceType: typeof license.price,
                    priceValue: license.price,
                    currency: license.currency,
                    status: license.status,
                    isTemplate: (license as any).isTemplate,
                    isReusable: (license as any).isReusable,
                    allFields: Object.keys(license)
                });

                if (license.status !== 'active') {
                    console.error('License not active:', { licenseId, status: license.status });
                    return res.status(400).json({
                        success: false,
                        message: `License "${license.name || licenseId}" is not available for purchase.`,
                        data: null
                    });
                }

                // Extract price - handle both direct price and potential nested structures
                let priceValue = license.price;

                // If price is undefined or null, check if it's in a different field
                if (priceValue === undefined || priceValue === null) {
                    console.error('Price is undefined/null, checking license structure:', license);
                    priceValue = (license as any).price || 0;
                }

                // Convert to number and validate
                const price = Number(priceValue);

                console.log('Price extraction and validation:', {
                    licenseId,
                    licenseName: license.name,
                    rawPrice: priceValue,
                    priceType: typeof priceValue,
                    convertedPrice: price,
                    isNaN: isNaN(price),
                    isLessThanOrEqualZero: price <= 0
                });

                if (isNaN(price) || price <= 0) {
                    console.error('Invalid license price after validation:', {
                        licenseId,
                        licenseName: license.name,
                        rawPrice: priceValue,
                        priceType: typeof priceValue,
                        convertedPrice: price,
                        fullLicense: license
                    });
                    return res.status(400).json({
                        success: false,
                        message: `License "${license.name || licenseId}" has no price set (price: ${priceValue}). Please contact the artist or select a different license.`,
                        data: null
                    });
                }

                // Validate currency
                if (!license.currency) {
                    console.error('License missing currency:', { licenseId, licenseName: license.name });
                    return res.status(400).json({
                        success: false,
                        message: `License "${license.name || licenseId}" has no currency specified. Please contact support.`,
                        data: null
                    });
                }

                // Final validation - ensure price is valid before adding
                if (price <= 0 || isNaN(price)) {
                    console.error('Final price validation failed:', {
                        licenseId,
                        licenseName: license.name,
                        originalPrice: license.price,
                        rawPriceValue: priceValue,
                        convertedPrice: price,
                        fullLicense: license
                    });
                    return res.status(400).json({
                        success: false,
                        message: `License "${license.name || licenseId}" has an invalid price (${priceValue}). Price must be greater than 0.`,
                        data: null
                    });
                }

                // Check if user already purchased this license for this SPECIFIC asset
                // We allow purchasing multiple assets of the same artwork, but prevent purchasing the same asset twice
                const targetAssetIndex = typeof selectedAssetIndex === 'number' ? selectedAssetIndex : 0;

                const alreadyPurchased = await import('../../../model/license-assignment.model').then(m => m.default.exists({
                    buyerId: authUser._id,
                    artworkId: artworkId,
                    status: 'active',
                    $or: [
                        { selectedAssetIndex: targetAssetIndex },
                        // Backwards compatibility: if checking for index 0, also match documents where field is missing/null
                        ...(targetAssetIndex === 0 ? [{ selectedAssetIndex: { $exists: false } }, { selectedAssetIndex: null }] : [])
                    ]
                }));

                if (alreadyPurchased) {
                    return res.status(400).json({
                        success: false,
                        message: `You have already purchased a license for this specific asset (Asset ${targetAssetIndex + 1}).`,
                        code: 'ALREADY_PURCHASED',
                        data: null
                    });
                }

                const itemToAdd = {
                    artworkId: String(artwork._id),
                    licenseId: String(license._id),
                    licenseName: license.name,
                    licenseType: license.licenseType,
                    artistId: String(artwork.artistId),
                    unitPrice: price, // Price in dollars (ensured to be a number > 0)
                    quantity: 1,
                    currency: license.currency
                };

                console.log('Adding item to payment (final check):', {
                    ...itemToAdd,
                    priceValidation: {
                        originalPrice: license.price,
                        priceValue,
                        convertedPrice: price,
                        isValid: price > 0 && !isNaN(price)
                    }
                });
                itemsForPayment.push(itemToAdd);
            }
        } else {
            // No license IDs provided - return error (licenses must be selected)
            return res.status(400).json({
                success: false,
                message: 'At least one license must be selected to purchase this artwork.',
                data: null
            });
        }

        if (itemsForPayment.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No items to purchase',
                data: null
            });
        }

        // Validate that all items have valid prices before calculating
        for (const item of itemsForPayment) {
            const price = Number(item.unitPrice);
            if (isNaN(price) || price <= 0) {
                console.error('Invalid item price in itemsForPayment:', {
                    item,
                    unitPrice: item.unitPrice,
                    unitPriceType: typeof item.unitPrice,
                    parsedPrice: price,
                    artworkId,
                    licenseIds
                });
                return res.status(400).json({
                    success: false,
                    message: `Invalid price for item (price: ${item.unitPrice}). Please ensure all licenses have valid prices greater than 0.`,
                    data: null
                });
            }
        }

        // Calculate payment breakdown
        const calculation = await calculatePaymentBreakdown(itemsForPayment);

        // Validate calculation result
        if (calculation.total <= 0) {
            console.error('Payment calculation resulted in zero total:', {
                itemsForPayment,
                calculation,
                artworkId,
                licenseIds
            });
            return res.status(400).json({
                success: false,
                message: 'Invalid payment calculation. Please ensure all licenses have valid prices.',
                data: null
            });
        }

        // Create payment intent with a temporary cart ID (using artwork ID as reference)
        const tempCartId = `direct_${artworkId}_${Date.now()}`;

        const metadata: any = {
            artworkId: artworkId,
            isDirectPurchase: 'true',
            licenseIds: licenseIds ? licenseIds.join(',') : '',
            cartTotal: calculation.total.toString(),
            platformFee: calculation.platformFee.toString()
        };

        if (selectedAssetIndex !== undefined && selectedAssetIndex !== null) {
            metadata.selectedAssetIndex = String(selectedAssetIndex);
        }

        const paymentIntent = await createPaymentIntent(
            String(buyerId),
            tempCartId,
            itemsForPayment,
            metadata
        );

        return res.status(200).json({
            success: true,
            message: 'Payment intent created successfully',
            data: {
                clientSecret: paymentIntent.client_secret,
                paymentIntentId: paymentIntent.id,
                amount: calculation.total,
                currency: calculation.currency,
                artworkId: artworkId,
                licenseIds: licenseIds || [],
                // Include license details for frontend to display in license review
                licenses: itemsForPayment.map(item => ({
                    id: item.licenseId,
                    name: item.licenseName,
                    type: item.licenseType
                })),
                isDirectPurchase: true,
                breakdown: {
                    subtotal: calculation.subtotal,
                    platformFee: calculation.platformFee,
                    total: calculation.total
                }
            }
        });
    } catch (error: any) {
        console.error('Error creating direct checkout intent:', error);

        // Check if it's a validation error (minimum charge, etc.)
        const isValidationError = error.message?.includes('minimum charge') ||
            error.message?.includes('below the minimum');

        return res.status(isValidationError ? 400 : 500).json({
            success: false,
            message: error.message || 'Failed to create checkout intent',
            data: null
        });
    }
};


// Trigger restart
