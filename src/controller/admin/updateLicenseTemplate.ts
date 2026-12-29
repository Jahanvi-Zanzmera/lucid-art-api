import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import License from '../../model/license.model';
import { renameIdDeep } from '../../service/renameId';
import { UpdateLicenseConfigRequest } from '../../interface/license.interface';

// Update license template
export const updateLicenseTemplateController = async (req: Request, res: Response): Promise<void> => {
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

        const { id } = req.params;
        const updateData: UpdateLicenseConfigRequest = req.body;

        if (!id) {
            res.status(400).json({
                success: false,
                message: 'License template ID is required'
            });
            return;
        }

        // // Check if configuration name already exists (if being updated)
        // if (updateData.name) {
        //     const existingTemplate = await License.findOne({
        //         name: updateData.name,
        //         isReusable: true,
        //         _id: { $ne: id }
        //     });

        //     if (existingTemplate) {
        //         res.status(409).json({
        //             success: false,
        //             message: 'License template with this name already exists'
        //         });
        //         return;
        //     }
        // }

        const updatedLicense = await License.findByIdAndUpdate(
            id,
            updateData,
            { new: true, runValidators: true }
        ).populate('createdBy', 'username email');

        if (!updatedLicense) {
            res.status(404).json({
                success: false,
                message: 'License template not found'
            });
            return;
        }

        // Convert Mongoose document to plain object to avoid circular references
        const licenseObject = updatedLicense.toObject();

        res.status(200).json({
            success: true,
            message: 'License template updated successfully',
            data: renameIdDeep(licenseObject)
        });
    } catch (error) {
        console.error('Error updating license template:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};
