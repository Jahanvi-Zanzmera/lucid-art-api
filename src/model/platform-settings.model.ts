import mongoose, { Schema, Document, Model } from 'mongoose';
import { IPlatformSettings, PlatformFeeConfig, PayoutConfig, RefundConfig, TaxConfig, Currency } from '@interface/platform-settings.interface';

interface IPlatformSettingsDocument extends Omit<IPlatformSettings, 'id'>, Document { }

const PlatformFeeConfigSchema = new Schema<PlatformFeeConfig>({
    percentage: { type: Number, required: true, min: 0, max: 100, default: 0 }, // No fee by default until configured
    minimumFee: { type: Number, required: true, min: 0, default: 0 }, // No minimum fee by default
    currency: { type: String, enum: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'], required: true, default: 'USD' }
}, { _id: false, id: false });

const PayoutConfigSchema = new Schema<PayoutConfig>({
    schedule: { type: String, enum: ['weekly', 'biweekly', 'monthly', 'on_demand'], required: true, default: 'monthly' },
    minimumPayoutAmount: { type: Number, required: true, min: 0, default: 1000 }, // in cents ($10.00)
    currency: { type: String, enum: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'], required: true, default: 'USD' },
    processingDays: { type: Number, required: true, min: 0, default: 3 },
    autoProcess: { type: Boolean, default: false }
}, { _id: false, id: false });

const RefundConfigSchema = new Schema<RefundConfig>({
    policy: { type: String, enum: ['full_refund', 'partial_refund', 'no_refund'], required: true, default: 'full_refund' },
    timeLimitDays: { type: Number, required: true, min: 0, default: 30 },
    partialRefundPercentage: { type: Number, min: 0, max: 100 },
    processingDays: { type: Number, required: true, min: 0, default: 5 }
}, { _id: false, id: false });

const TaxConfigSchema = new Schema<TaxConfig>({
    enabled: { type: Boolean, default: false },
    collectTax: { type: Boolean, default: false },
    taxRate: { type: Number, min: 0, max: 100 },
    taxProvider: { type: String }
}, { _id: false, id: false });

const StripeConnectConfigSchema = new Schema({
    enabled: { type: Boolean, default: true },
    mode: { type: String, enum: ['standard', 'express'], default: 'express' },
    onboardingRequired: { type: Boolean, default: true }
}, { _id: false, id: false });

const PaymentConfigSchema = new Schema({
    holdPeriod: { type: Number, min: 0, default: 0 }, // days
    autoAssignLicense: { type: Boolean, default: true },
    requireEmailConfirmation: { type: Boolean, default: false }
}, { _id: false, id: false });

const PlatformSettingsSchema = new Schema<IPlatformSettingsDocument>({
    platformFee: { type: PlatformFeeConfigSchema, required: true },
    payout: { type: PayoutConfigSchema, required: true },
    refund: { type: RefundConfigSchema, required: true },
    supportedCurrencies: { type: [String], enum: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'], default: ['USD'] },
    defaultCurrency: { type: String, enum: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'], required: true, default: 'USD' },
    tax: { type: TaxConfigSchema, required: true },
    stripeConnect: { type: StripeConnectConfigSchema, required: true },
    payment: { type: PaymentConfigSchema, required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' }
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

// Ensure only one settings document exists
PlatformSettingsSchema.index({}, { unique: true });

const PlatformSettingsModel: Model<IPlatformSettingsDocument> =
    mongoose.models.PlatformSettings || mongoose.model<IPlatformSettingsDocument>('PlatformSettings', PlatformSettingsSchema);

export default PlatformSettingsModel;

