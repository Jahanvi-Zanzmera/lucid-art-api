import mongoose, { Schema, Document, Model, Types } from 'mongoose';
import { ICart, CartItemSnapshot } from '@interface/cart.interface';

interface CartItemDocument extends Omit<CartItemSnapshot, 'id'>, Document { }

export interface CartDocument extends Omit<ICart, 'id' | 'items'>, Document {
    items: Types.DocumentArray<CartItemDocument>;
    recalculateTotals(): void;
}

const CartItemSchema = new Schema<CartItemDocument>({
    artworkId: { type: Schema.Types.ObjectId, ref: 'Artwork', required: true } as any,
    licenseId: { type: Schema.Types.ObjectId, ref: 'License', required: false } as any,
    licenseType: { type: String },
    licenseName: { type: String },
    artistId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    quantity: { type: Number, min: 1, default: 1 },
    unitPrice: { type: Number, min: 0, required: true },
    currency: { type: String, required: true },
    artworkTitle: { type: String, required: true },
    thumbnailUrl: { type: String },
    selectedAssetIndex: { type: Number },
    assetId: { type: String }, // Store the unique asset ID if available
}, {
    _id: true,
    id: false,
    timestamps: true,
});

const CartSchema = new Schema<CartDocument>({
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true } as any,
    currency: { type: String, default: 'USD' },
    items: { type: [CartItemSchema], default: [] },
    subtotal: { type: Number, default: 0 },
    discountTotal: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_doc: any, ret: any) => {
            if (ret && ret._id) {
                ret.id = ret._id.toString();
                delete ret._id;
            }
            if (ret && ('__v' in ret)) {
                delete ret.__v;
            }
            return ret;
        }
    },
    toObject: { virtuals: true }
});

CartSchema.methods.recalculateTotals = function recalculateTotals(this: CartDocument) {
    const subtotal = this.items.reduce((sum, item) => {
        return sum + (item.quantity ?? 0) * (item.unitPrice ?? 0);
    }, 0);
    this.subtotal = subtotal;
    this.total = Math.max(0, subtotal - (this.discountTotal || 0));
};

// Note: buyerId index is automatically created by unique: true in schema
// Updated index to include identifiers for multi-asset items
CartItemSchema.index({ artworkId: 1, licenseId: 1, assetId: 1, selectedAssetIndex: 1 });

const CartModel: Model<CartDocument> = mongoose.models.Cart || mongoose.model<CartDocument>('Cart', CartSchema);

export default CartModel;


