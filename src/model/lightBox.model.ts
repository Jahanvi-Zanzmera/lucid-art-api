import mongoose, { Schema, Document, Model } from 'mongoose';
import { ILightBox } from '@interface/lightBox.interface';

interface ILightBoxDocument extends Omit<ILightBox, 'id'>, Document { }

const LightBoxSchema = new Schema<ILightBoxDocument>({
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    artworks: [{ type: Schema.Types.ObjectId, ref: 'Artwork', required: true }] as any,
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

LightBoxSchema.index({ buyerId: 1 });

const LightBoxModel: Model<ILightBoxDocument> = mongoose.models.LightBox || mongoose.model<ILightBoxDocument>('LightBox', LightBoxSchema);

export default LightBoxModel;

