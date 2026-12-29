import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import mongoose from 'mongoose';
import CartModel, { CartDocument } from '../../../model/cart.model';
import ArtworkModel from '../../../model/artwork.model';
import LicenseModel from '../../../model/license.model';
import { renameIdDeep } from '../../../service/renameId';

const MAX_QUANTITY = 20;

export const addCartItemController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const authUser = (req as any).authUser;
        const { artworkId, licenseId, quantity = 1, selectedAssetIndex } = req.body as { artworkId: string; licenseId?: string; quantity?: number; selectedAssetIndex?: number; };

        if (!mongoose.Types.ObjectId.isValid(artworkId)) {
            return res.status(400).json({ success: false, message: 'Invalid artworkId provided', data: [] });
        }
        if (licenseId && !mongoose.Types.ObjectId.isValid(licenseId)) {
            return res.status(400).json({ success: false, message: 'Invalid licenseId provided', data: [] });
        }

        const normalizedQuantity = Math.min(Math.max(1, quantity), MAX_QUANTITY);

        const artwork = await ArtworkModel.findById(artworkId)
            .select('title artistId assets primaryAssetIndex status licenseOptions license')
            .lean();

        if (!artwork || artwork.status !== 'published') {
            return res.status(404).json({ success: false, message: 'Artwork not found or unavailable', data: [] });
        }

        let unitPrice: number | undefined;
        let currency: string | undefined;
        let licenseType: string | undefined;
        let licenseName: string | undefined;
        let resolvedLicenseId: mongoose.Types.ObjectId | undefined;

        if (licenseId) {
            const licenseObjectId = new mongoose.Types.ObjectId(licenseId);

            if (Array.isArray(artwork.license) && !artwork.license.some((id: any) => String(id) === String(licenseObjectId))) {
                return res.status(400).json({ success: false, message: 'Selected license is not available for this artwork', data: [] });
            }

            const license = await LicenseModel.findById(licenseObjectId)
                .select('price currency licenseType name status')
                .lean();

            if (!license || license.status !== 'active') {
                return res.status(400).json({ success: false, message: 'Selected license is not available', data: [] });
            }

            unitPrice = license.price;
            currency = license.currency;
            licenseType = license.licenseType;
            licenseName = license.name;
            resolvedLicenseId = licenseObjectId;
        } else if (artwork.licenseOptions) {
            unitPrice = artwork.licenseOptions.price;
            currency = artwork.licenseOptions.currency;
            licenseType = artwork.licenseOptions.type;
            licenseName = artwork.licenseOptions.type;
        }

        if (unitPrice === undefined || currency === undefined) {
            return res.status(400).json({ success: false, message: 'Pricing information unavailable for this artwork', data: [] });
        }

        let cart: CartDocument | null = await CartModel.findOne({ buyerId: authUser._id });
        if (!cart) {
            cart = new CartModel({
                buyerId: authUser._id,
                currency,
                items: [],
                subtotal: 0,
                discountTotal: 0,
                total: 0,
            });
        } else if (cart.currency && cart.currency !== currency) {
            return res.status(400).json({
                success: false,
                message: `Cart contains items priced in ${cart.currency}. Please checkout or clear your cart before adding items priced in ${currency}.`,
                data: []
            });
        }

        // Use selectedAssetIndex if provided, otherwise fall back to primaryAssetIndex
        const assetIndexToUse = typeof selectedAssetIndex === 'number' && selectedAssetIndex >= 0 && Array.isArray(artwork.assets) && selectedAssetIndex < artwork.assets.length
            ? selectedAssetIndex
            : (typeof artwork.primaryAssetIndex === 'number' ? artwork.primaryAssetIndex : 0);
        const selectedAsset = Array.isArray(artwork.assets) ? artwork.assets[assetIndexToUse] : undefined;
        const thumbnailUrl = selectedAsset?.thumbnailUrl || selectedAsset?.url || '';

        // Check if the selected asset has an ID (new feature) or fall back to index logic
        const assetId = (selectedAsset as any)?._id?.toString() || (selectedAsset as any)?.id;

        const existingItem = cart.items.find((item) => {
            const sameArtwork = String(item.artworkId) === String(artworkId);
            const sameLicense = String(item.licenseId || '') === String(resolvedLicenseId || '');

            // Check based on Unique Asset ID if present in both
            if (assetId && item.assetId) {
                return sameArtwork && sameLicense && String(item.assetId) === String(assetId);
            }

            // Fallback to checking by index if IDs are not consistently available yet
            const sameAssetIndex = (item.selectedAssetIndex ?? 0) === (assetIndexToUse ?? 0);

            return sameArtwork && sameLicense && sameAssetIndex;
        });

        if (existingItem) {
            existingItem.quantity = Math.min(existingItem.quantity + normalizedQuantity, MAX_QUANTITY);
            existingItem.unitPrice = unitPrice;
            existingItem.currency = currency;
            existingItem.licenseType = licenseType;
            existingItem.licenseName = licenseName;
            existingItem.artworkTitle = artwork.title;
            existingItem.thumbnailUrl = thumbnailUrl;
        } else {
            // Check if user already purchased this license
            // Check if user already purchased this license for this SPECIFIC asset
            // We allow purchasing multiple assets of the same artwork, but prevent purchasing the same asset twice
            const alreadyPurchased = await import('../../../model/license-assignment.model').then(m => m.default.exists({
                buyerId: authUser._id,
                artworkId: artworkId,
                status: 'active',
                $or: [
                    { selectedAssetIndex: assetIndexToUse },
                    // Backwards compatibility: if checking for index 0, also match documents where field is missing/null
                    ...(assetIndexToUse === 0 ? [{ selectedAssetIndex: { $exists: false } }, { selectedAssetIndex: null }] : [])
                ]
            }));

            if (alreadyPurchased) {
                return res.status(400).json({
                    success: false,
                    message: `You have already purchased a license for this specific asset (Asset ${assetIndexToUse + 1}).`,
                    code: 'ALREADY_PURCHASED',
                    data: []
                });
            }

            cart.items.push({
                artworkId: new mongoose.Types.ObjectId(artworkId),
                licenseId: resolvedLicenseId,
                licenseType,
                licenseName,
                artistId: artwork.artistId,
                quantity: normalizedQuantity,
                unitPrice,
                currency,
                artworkTitle: artwork.title,
                thumbnailUrl,
                selectedAssetIndex: assetIndexToUse,
                assetId, // Save the asset ID if available
            } as any);
        }

        cart.currency = currency;
        cart.recalculateTotals();
        const saved = await cart.save();

        return res.status(200).json({
            success: true,
            message: 'Item added to cart',
            data: renameIdDeep(saved.toJSON())
        });
    } catch (error) {
        console.error('addCartItemController error', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default addCartItemController;


