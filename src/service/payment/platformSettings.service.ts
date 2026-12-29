import PlatformSettingsModel, { IPlatformSettingsDocument } from '../../model/platform-settings.model';

/**
 * Get platform settings or create default if not exists
 */
export async function getPlatformSettings(): Promise<IPlatformSettingsDocument> {
    let settings = await PlatformSettingsModel.findOne();

    if (!settings) {
        // Create default settings (no platform fees until configured by admin)
        settings = new PlatformSettingsModel({
            platformFee: {
                percentage: 0, // No fee by default - admin must configure
                minimumFee: 0, // No minimum fee by default
                currency: 'USD'
            },
            payout: {
                schedule: 'monthly',
                minimumPayoutAmount: 1000, // $10.00
                currency: 'USD',
                processingDays: 3,
                autoProcess: false
            },
            refund: {
                policy: 'full_refund',
                timeLimitDays: 30,
                processingDays: 5
            },
            supportedCurrencies: ['USD'],
            defaultCurrency: 'USD',
            tax: {
                enabled: false,
                collectTax: false
            },
            stripeConnect: {
                enabled: true,
                mode: 'express',
                onboardingRequired: true
            },
            payment: {
                holdPeriod: 0,
                autoAssignLicense: true,
                requireEmailConfirmation: false
            }
        });
        await settings.save();
    } else {
        // Auto-fix: If platform fee is still at old default (15%), reset to 0
        // This handles existing databases that were created with the old default
        if (settings.platformFee.percentage === 15 && settings.platformFee.minimumFee === 50) {
            settings.platformFee.percentage = 0;
            settings.platformFee.minimumFee = 0;
            await settings.save();
        }
    }

    return settings;
}
