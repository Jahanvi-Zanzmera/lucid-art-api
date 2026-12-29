import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import License from '../../model/license.model';

// Delete license configuration
export const deleteLicenseConfigController = async (req: Request, res: Response): Promise<void> => {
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

        if (!id) {
            res.status(400).json({
                success: false,
                message: 'License configuration ID is required'
            });
            return;
        }

        const license = await License.findById(id);
        if (!license) {
            res.status(404).json({
                success: false,
                message: 'License configuration not found'
            });
            return;
        }

        // Check if this configuration is being used in any assignments
        const LicenseAssignment = require('../../model/license-assignment.model').default;
        const assignmentsUsingConfiguration = await LicenseAssignment.countDocuments({
            licenseId: id
        });

        if (assignmentsUsingConfiguration > 0) {
            res.status(409).json({
                success: false,
                message: `Cannot delete license configuration. It is being used in ${assignmentsUsingConfiguration} license assignment(s).`
            });
            return;
        }

        // Delete the license configuration
        await License.findByIdAndDelete(id);

        res.status(200).json({
            success: true,
            message: 'License configuration deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting license configuration:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};
