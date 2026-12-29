import { Request, Response } from 'express';
import PlatformSettingsModel from '../../../model/platform-settings.model';
import { getPlatformSettings } from '../../../service/payment/stripe.service';
import { renameIdDeep } from '../../../service/renameId';

export const getPlatformSettingsController = async (req: Request, res: Response) => {
    try {
        const settings = await getPlatformSettings();
        
        return res.status(200).json({
            success: true,
            message: 'Platform settings retrieved successfully',
            data: renameIdDeep(settings.toObject())
        });
    } catch (error: any) {
        console.error('Error getting platform settings:', error);
        return res.status(500).json({
            success: false,
            message: error.message || 'Failed to get platform settings',
            data: null
        });
    }
};

