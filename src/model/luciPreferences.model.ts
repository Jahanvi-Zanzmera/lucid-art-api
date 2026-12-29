import mongoose, { Schema, Document, Model } from 'mongoose';
import { ILuciPreferences, DEFAULT_LUCI_PREFERENCES } from '../interface/luciPreferences.interface';

interface ILuciPreferencesDocument extends Omit<ILuciPreferences, 'id'>, Document { }

const LuciPreferencesSchema = new Schema<ILuciPreferencesDocument>({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true } as any,
    sassinessLevel: { 
        type: String, 
        enum: ['minimal', 'general', 'max'], 
        default: DEFAULT_LUCI_PREFERENCES.sassinessLevel,
        required: true 
    },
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

// Note: userId index is automatically created by unique: true in schema

const LuciPreferencesModel: Model<ILuciPreferencesDocument> =
    mongoose.models.LuciPreferences ||
    mongoose.model<ILuciPreferencesDocument>('LuciPreferences', LuciPreferencesSchema);

export default LuciPreferencesModel;
export { DEFAULT_LUCI_PREFERENCES };
