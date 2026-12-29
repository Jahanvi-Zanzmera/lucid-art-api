import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LicenseCustomizationRequest from '../../../model/license-customization.model';
import { CreateLicenseCustomizationRequestBody } from '../../../interface/license-customization.interface';
import { renameIdDeep } from '../../../service/renameId';
import User from '../../../model/user.model';
import Notification from '../../../model/notification.model';

export const createLicenseCustomizationRequestController = async (req: Request, res: Response): Promise<void> => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                message: 'Validation failed',
                errors: errors.array()
            });
            return;
        }

        const authUser = (req as any).authUser;
        if (!authUser || !['artist', 'buyer'].includes(authUser.role)) {
            res.status(403).json({
                success: false,
                message: 'Only authenticated artists or buyers can create customization requests'
            });
            return;
        }

        const {
            requestType = 'other',
            artworkId,
            licenseConfigId,
            currentLicenseId,
            priority = 'medium',
            message,
            desiredLicenseType,
            desiredPrice,
            desiredCurrency,
            desiredDurationDays,
            usageRights = [],
            restrictions = []
        } = req.body as CreateLicenseCustomizationRequestBody;

        const payload = {
            message,
            desiredLicenseType,
            desiredPrice,
            desiredCurrency,
            desiredDurationDays,
            usageRights,
            restrictions
        };

        const newRequest = await LicenseCustomizationRequest.create({
            requesterId: authUser._id,
            requesterRole: authUser.role,
            requestType,
            artworkId,
            licenseConfigId,
            currentLicenseId,
            priority,
            status: 'pending',
            payload
        });

        const requestObject = renameIdDeep(newRequest.toObject());

        // Notify all admins about the new request
        const adminIds = await User.find({ role: 'admin', isDeleted: false }, '_id').lean();
        if (adminIds.length) {
            const notifications = adminIds.map((admin) => ({
                userId: admin._id,
                type: 'system' as const,
                message: `New license customization request from ${authUser.username || 'a user'}.`
            }));

            await Notification.insertMany(notifications);
        }

        res.status(201).json({
            success: true,
            message: 'License customization request submitted successfully',
            data: requestObject
        });
    } catch (error) {
        console.error('Error creating license customization request:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};


