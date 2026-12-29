import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LicenseAssignment from '../../model/license-assignment.model';
import { renameIdDeep } from '../../service/renameId';
import { UpdateLicenseAssignmentRequest } from '../../interface/license-assignment.interface';

// Update license assignment
export const updateLicenseAssignmentController = async (req: Request, res: Response): Promise<void> => {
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
        const updateData: UpdateLicenseAssignmentRequest = req.body;

        if (!id) {
            res.status(400).json({
                success: false,
                message: 'License assignment ID is required'
            });
            return;
        }

        const updatedAssignment = await LicenseAssignment.findByIdAndUpdate(
            id,
            updateData,
            { new: true, runValidators: true }
        ).populate('licenseId', 'name description')
            .populate('assignedBy', 'username email');

        if (!updatedAssignment) {
            res.status(404).json({
                success: false,
                message: 'License assignment not found'
            });
            return;
        }

        // Convert Mongoose document to plain object to avoid circular references
        const assignmentObject = updatedAssignment.toObject();

        res.status(200).json({
            success: true,
            message: 'License assignment updated successfully',
            data: renameIdDeep(assignmentObject)
        });
    } catch (error) {
        console.error('Error updating license assignment:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};
