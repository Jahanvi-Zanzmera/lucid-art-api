import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import License from '../../model/license.model';
import { renameIdDeep } from '../../service/renameId';

// Get single license configuration by ID
export const getLicenseConfigByIdController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: null });
    }

    try {
        const { id } = req.params;

        const license = await License.findById(id)
            .populate('createdBy', 'username email')
            .lean();

        if (!license) {
            return res.status(404).json({
                success: false,
                message: 'License configuration not found',
                data: null
            });
        }

        return res.status(200).json({
            success: true,
            message: 'License configuration fetched successfully',
            data: renameIdDeep(license)
        });
    } catch (error) {
        console.error('Error fetching license configuration:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
};
