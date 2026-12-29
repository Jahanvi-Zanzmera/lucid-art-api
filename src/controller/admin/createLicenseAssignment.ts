import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import type { CreateLicenseAssignmentRequest } from '../../interface/license-assignment.interface';
import { asyncHandler, CustomError } from '../../middleware/errorHandler';
import { assignLicenseManually } from '../../service/license/licenseAssignment.service';
import { renameIdDeep } from '../../service/renameId';

const REQUIRED_FIELDS = ['artworkId', 'buyerId', 'artistId', 'licenseType', 'price', 'currency'] as const;

export const createLicenseAssignmentController = asyncHandler(async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        res.status(400).json({ success: false, message: 'Validation failed', errors: errors.array() });
        return;
    }

    const request = req.body as CreateLicenseAssignmentRequest;
    if (REQUIRED_FIELDS.some(field => !request[field])) {
        throw new CustomError(`Missing required fields: ${REQUIRED_FIELDS.join(', ')}`, 400);
    }

    const assignment = await assignLicenseManually(request, req.authUser!._id.toString());
    res.status(201).json({
        success: true,
        message: 'License assignment created successfully',
        data: renameIdDeep(assignment),
    });
});
