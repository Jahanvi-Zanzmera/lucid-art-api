import { Request, Response } from 'express';
import PlatformSettingsModel from '../../../model/platform-settings.model';
import { getPlatformSettings } from '../../../service/payment/stripe.service';
import { UpdatePlatformSettingsRequest } from '../../../interface/platform-settings.interface';
import { renameIdDeep } from '../../../service/renameId';

export const updatePlatformSettingsController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        const updates: UpdatePlatformSettingsRequest = req.body;

        let settings = await getPlatformSettings();

        // Update fields if provided
        if (updates.platformFee) {
            settings.platformFee = { ...settings.platformFee, ...updates.platformFee };
        }
        if (updates.payout) {
            settings.payout = { ...settings.payout, ...updates.payout };
        }
        if (updates.refund) {
            settings.refund = { ...settings.refund, ...updates.refund };
        }
        if (updates.supportedCurrencies) {
            settings.supportedCurrencies = updates.supportedCurrencies;
        }
        if (updates.defaultCurrency) {
            settings.defaultCurrency = updates.defaultCurrency;
        }
        if (updates.tax) {
            settings.tax = { ...settings.tax, ...updates.tax };
        }
        if (updates.stripeConnect) {
            settings.stripeConnect = { ...settings.stripeConnect, ...updates.stripeConnect };
        }
        if (updates.payment) {
            settings.payment = { ...settings.payment, ...updates.payment };
        }

        settings.updatedBy = authUser._id;
        await settings.save();

        return res.status(200).json({
            success: true,
            message: 'Platform settings updated successfully',
            data: renameIdDeep(settings.toObject())
        });
    } catch (error: any) {
        console.error('Error updating platform settings:', error);
        return res.status(500).json({
            success: false,
            message: error.message || 'Failed to update platform settings',
            data: null
        });
    }
};

