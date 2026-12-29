import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LicenseAssignment from '../../model/license-assignment.model';
import { renameIdDeep } from '../../service/renameId';

// Get single license assignment by ID
export const getLicenseAssignmentByIdController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: null });
    }

    try {
        const { id } = req.params;

        const licenseAssignment = await LicenseAssignment.findById(id)
            .populate('licenseId', 'name description')
            .populate('assignedBy', 'username email')
            .lean();

        if (!licenseAssignment) {
            return res.status(404).json({
                success: false,
                message: 'License assignment not found',
                data: null
            });
        }

        return res.status(200).json({
            success: true,
            message: 'License assignment fetched successfully',
            data: renameIdDeep(licenseAssignment)
        });
    } catch (error) {
        console.error('Error fetching license assignment:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
};
