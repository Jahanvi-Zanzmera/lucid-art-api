import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import License from '../../model/license.model';
import { renameIdDeep } from '../../service/renameId';
import { CreateLicenseConfigRequest } from '../../interface/license.interface';


// Create new license configuration
export const createLicenseConfigController = async (req: Request, res: Response): Promise<void> => {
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

        const {
            licenseType,
            price,
            currency,
            name,
            description,
            durationYears,
            validUntil, // Legacy support
            isPerpetual = false,
            autoRenew = false,
            usageRights = [],
            restrictions = [],
            maxCopies,
            maxPrintSize,
            territory = [],
            distributionChannels = [],
            attributionRequired = false,
            attributionText,
            commercialUseAllowed = false,
            resaleAllowed = false,
            modificationAllowed = false
        }: CreateLicenseConfigRequest = req.body;


        // Check if configuration name already exists
        // const existingConfiguration = await License.findOne({
        //     licenseType,
        //     isReusable: true
        // });

        // if (existingConfiguration) {
        //     res.status(409).json({
        //         success: false,
        //         message: 'License configuration with this name already exists'
        //     });
        //     return;
        // }


        // Create the license configuration
        const newLicense = new License({
            licenseType,
            price,
            currency,
            status: 'active',
            durationYears: isPerpetual ? null : (durationYears || undefined), // Only set if not perpetual
            isPerpetual,
            autoRenew,
            usageRights,
            restrictions,
            maxCopies,
            maxPrintSize,
            territory,
            distributionChannels,
            attributionRequired,
            attributionText,
            commercialUseAllowed,
            resaleAllowed,
            modificationAllowed,
            createdBy: authUser._id,
            isReusable: true,
            name,
            description
        });

        const savedLicense = await newLicense.save();

        // Convert Mongoose document to plain object to avoid circular references
        const licenseObject = savedLicense.toObject();

        res.status(201).json({
            success: true,
            message: 'License configuration created successfully',
            data: renameIdDeep(licenseObject)
        });
    } catch (error) {
        console.error('Error creating license configuration:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};
