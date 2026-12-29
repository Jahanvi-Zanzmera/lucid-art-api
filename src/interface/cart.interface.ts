import { Types } from 'mongoose';

export interface CartItemSnapshot {
    id: string;
    artworkId: Types.ObjectId;
    licenseId?: Types.ObjectId;
    licenseType?: string;
    licenseName?: string;
    artistId: Types.ObjectId;
    quantity: number;
    unitPrice: number;
    currency: string;
    artworkTitle: string;
    thumbnailUrl?: string;
    selectedAssetIndex?: number;
    assetId?: string;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface ICart {
    id: string;
    buyerId: Types.ObjectId;
    currency: string;
    items: CartItemSnapshot[];
    subtotal: number;
    discountTotal: number;
    total: number;
    createdAt: Date;
    updatedAt: Date;
}


