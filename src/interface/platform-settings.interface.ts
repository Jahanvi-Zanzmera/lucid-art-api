export type PayoutSchedule = 'weekly' | 'biweekly' | 'monthly' | 'on_demand';
export type RefundPolicy = 'full_refund' | 'partial_refund' | 'no_refund';
export type Currency = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD';

export interface PlatformFeeConfig {
    percentage: number; // e.g., 15 for 15%
    minimumFee: number; // in cents, e.g., 50 for $0.50
    currency: Currency;
}

export interface PayoutConfig {
    schedule: PayoutSchedule;
    minimumPayoutAmount: number; // in cents
    currency: Currency;
    processingDays: number; // days to process payout after schedule
    autoProcess: boolean; // automatically process payouts on schedule
}

export interface RefundConfig {
    policy: RefundPolicy;
    timeLimitDays: number; // days after purchase for refund eligibility
    partialRefundPercentage?: number; // if partial_refund, what percentage
    processingDays: number; // days to process refund
}

export interface TaxConfig {
    enabled: boolean;
    collectTax: boolean; // platform collects tax
    taxRate?: number; // percentage if fixed rate
    taxProvider?: string; // e.g., 'stripe', 'avalara'
}

export interface IPlatformSettings {
    id: string;
    // Platform fees
    platformFee: PlatformFeeConfig;
    
    // Payout configuration
    payout: PayoutConfig;
    
    // Refund policy
    refund: RefundConfig;
    
    // Currency support
    supportedCurrencies: Currency[];
    defaultCurrency: Currency;
    
    // Tax handling
    tax: TaxConfig;
    
    // Stripe Connect settings
    stripeConnect: {
        enabled: boolean;
        mode: 'standard' | 'express'; // Stripe Connect account type
        onboardingRequired: boolean; // require artists to complete Stripe onboarding
    };
    
    // Payment processing
    payment: {
        holdPeriod: number; // days to hold payment before releasing to artist
        autoAssignLicense: boolean; // automatically assign license after payment
        requireEmailConfirmation: boolean;
    };
    
    // Metadata
    updatedBy?: string; // admin user ID who last updated
    createdAt: Date;
    updatedAt: Date;
}

export interface UpdatePlatformSettingsRequest {
    platformFee?: Partial<PlatformFeeConfig>;
    payout?: Partial<PayoutConfig>;
    refund?: Partial<RefundConfig>;
    supportedCurrencies?: Currency[];
    defaultCurrency?: Currency;
    tax?: Partial<TaxConfig>;
    stripeConnect?: Partial<IPlatformSettings['stripeConnect']>;
    payment?: Partial<IPlatformSettings['payment']>;
}

