import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import License from '../../model/license.model';
import LicenseAssignment from '../../model/license-assignment.model';

// Delete license assignment
export const deleteLicenseAssignmentController = async (req: Request, res: Response): Promise<void> => {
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
                message: 'License assignment ID is required'
            });
            return;
        }

        const licenseAssignment = await LicenseAssignment.findById(id);
        if (!licenseAssignment) {
            res.status(404).json({
                success: false,
                message: 'License assignment not found'
            });
            return;
        }

        // Delete the license assignment
        await LicenseAssignment.findByIdAndDelete(id);

        // Optionally delete the core license if no other assignments reference it
        const remainingAssignments = await LicenseAssignment.countDocuments({
            licenseId: licenseAssignment.licenseId
        });

        if (remainingAssignments === 0) {
            await License.findByIdAndDelete(licenseAssignment.licenseId);
        }

        res.status(200).json({
            success: true,
            message: 'License assignment deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting license assignment:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};
