import mongoose from 'mongoose';
import { CustomError } from '../../middleware/errorHandler';
import ArtworkModel from '../../model/artwork.model';
import CartModel, { CartDocument } from '../../model/cart.model';
import LicenseModel from '../../model/license.model';
import { toPublicAsset } from '../artwork/publicAssets';
import { hasPurchasedAsset } from '../payment/checkout.service';

const MAX_QUANTITY = 20;

export interface NewCartItem {
    artworkId: string;
    licenseId?: string;
    quantity?: number;
    selectedAssetIndex?: number;
}

interface Offer {
    unitPrice: number;
    currency: string;
    licenseType?: string;
    licenseName?: string;
    licenseId?: mongoose.Types.ObjectId;
}

export const clampQuantity = (quantity: number): number => Math.min(Math.max(1, quantity), MAX_QUANTITY);

async function findPurchasableArtwork(artworkId: string) {
    const artwork = await ArtworkModel.findById(artworkId)
        .select('title artistId assets primaryAssetIndex status licenseOptions license')
        .lean();
    if (!artwork || artwork.status !== 'published') {
        throw new CustomError('Artwork not found or unavailable', 404);
    }
    return artwork;
}

type PurchasableArtwork = Awaited<ReturnType<typeof findPurchasableArtwork>>;

/** Reads the price from the chosen license, or from the artwork itself when there is none. */
async function getOffer(artwork: PurchasableArtwork, licenseId?: string): Promise<Offer> {
    if (licenseId) {
        const available: unknown = artwork.license;
        if (Array.isArray(available) && !available.some(id => String(id) === licenseId)) {
            throw new CustomError('Selected license is not available for this artwork', 400);
        }
        const license = await LicenseModel.findById(licenseId).select('price currency licenseType name status').lean();
        if (!license || license.status !== 'active') {
            throw new CustomError('Selected license is not available', 400);
        }
        const { price, currency, licenseType, name } = license;
        if (price !== undefined && currency !== undefined) {
            return { unitPrice: price, currency, licenseType, licenseName: name, licenseId: new mongoose.Types.ObjectId(licenseId) };
        }
    } else if (artwork.licenseOptions) {
        const { price, currency, type } = artwork.licenseOptions;
        if (price !== undefined && currency !== undefined) {
            return { unitPrice: price, currency, licenseType: type, licenseName: type };
        }
    }
    throw new CustomError('Pricing information unavailable for this artwork', 400);
}

async function getCartFor(buyerId: string, currency: string): Promise<CartDocument> {
    const cart = await CartModel.findOne({ buyerId });
    if (!cart) return new CartModel({ buyerId, currency, items: [] });
    if (cart.currency && cart.currency !== currency) {
        throw new CustomError(`Cart contains items priced in ${cart.currency}. Please checkout or clear your cart before adding items priced in ${currency}.`, 400);
    }
    return cart;
}

/** Adds an artwork to the cart, or raises the quantity when the same file and license are already in it. */
export async function addCartItem(buyerId: string, request: NewCartItem): Promise<CartDocument> {
    const { artworkId, licenseId, selectedAssetIndex } = request;
    const quantity = clampQuantity(request.quantity ?? 1);

    const artwork = await findPurchasableArtwork(artworkId);
    const { licenseId: offeredLicenseId, ...offer } = await getOffer(artwork, licenseId);
    const cart = await getCartFor(buyerId, offer.currency);

    const assets = artwork.assets ?? [];
    const assetIndex = selectedAssetIndex !== undefined && assets[selectedAssetIndex]
        ? selectedAssetIndex
        : artwork.primaryAssetIndex ?? 0;
    const asset = assets[assetIndex] as (typeof assets)[number] & { _id?: unknown } | undefined;
    const assetId = asset?._id ? String(asset._id) : undefined;
    const snapshot = {
        ...offer,
        artworkTitle: artwork.title,
        thumbnailUrl: asset?.thumbnailUrl || (asset && toPublicAsset(asset).url) || '',
    };

    const existingItem = cart.items.find(item =>
        String(item.artworkId) === artworkId
        && String(item.licenseId ?? '') === String(offeredLicenseId ?? '')
        // Items saved before assets had ids only know the position
        && (assetId && item.assetId ? item.assetId === assetId : (item.selectedAssetIndex ?? 0) === assetIndex));

    if (existingItem) {
        existingItem.set({ ...snapshot, quantity: Math.min(existingItem.quantity + quantity, MAX_QUANTITY) });
    } else {
        if (await hasPurchasedAsset(buyerId, artworkId, assetIndex)) {
            throw new CustomError(`You have already purchased a license for this specific asset (Asset ${assetIndex + 1}).`, 400, true, 'ALREADY_PURCHASED');
        }
        cart.items.push({
            ...snapshot,
            artworkId: new mongoose.Types.ObjectId(artworkId),
            licenseId: offeredLicenseId,
            artistId: artwork.artistId,
            quantity,
            selectedAssetIndex: assetIndex,
            assetId,
        });
    }

    cart.currency = offer.currency;
    cart.recalculateTotals();
    return cart.save();
}
