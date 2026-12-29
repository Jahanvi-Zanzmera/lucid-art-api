import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import License from '../../model/license.model';
import { renameIdDeep } from '../../service/renameId';
import { CreateLicenseConfigRequest } from '../../interface/license.interface';


// Create new license template
export const createLicenseTemplateController = async (req: Request, res: Response): Promise<void> => {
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


        // Check if template name already exists
        // const existingTemplate = await License.findOne({
        //     licenseType,
        //     isReusable: true
        // });

        // if (existingTemplate) {
        //     res.status(409).json({
        //         success: false,
        //         message: 'License template with this name already exists'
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
            message: 'License template created successfully',
            data: renameIdDeep(licenseObject)
        });
    } catch (error) {
        console.error('Error creating license template:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};
