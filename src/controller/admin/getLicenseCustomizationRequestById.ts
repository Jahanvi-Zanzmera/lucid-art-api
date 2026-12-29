import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LicenseCustomizationRequest from '../../model/license-customization.model';
import { renameIdDeep } from '../../service/renameId';

export const getLicenseCustomizationRequestByIdController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: 'Validation failed', errors: errors.array() });
    }

    try {
        const { id } = req.params;

        const request = await LicenseCustomizationRequest.findById(id)
            .populate('requesterId', 'username email role')
            .populate('artworkId', 'title')
            .lean();

        if (!request) {
            return res.status(404).json({
                success: false,
                message: 'License customization request not found',
                data: null
            });
        }

        return res.status(200).json({
            success: true,
            message: 'License customization request fetched successfully',
            data: renameIdDeep(request)
        });
    } catch (error) {
        console.error('Error fetching license customization request:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
};


