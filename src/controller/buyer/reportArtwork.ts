import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Report from '../../model/report.model';
import Artwork from '../../model/artwork.model';
import { renameId } from '../../service/renameId';

export const reportArtworkController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = (req as any).authUser;
        const { artworkId, reason, description } = req.body as any;

        // Check if artwork exists
        const artwork = await Artwork.findById(artworkId).lean();
        if (!artwork) {
            return res.status(404).json({ success: false, message: 'Artwork not found', data: [] });
        }

        // Check if user already reported this artwork
        const existingReport = await Report.findOne({
            reporterId: authUser._id,
            artworkId: artworkId
        }).lean();

        if (existingReport) {
            return res.status(400).json({
                success: false,
                message: 'You have already reported this artwork',
                data: []
            });
        }

        const doc = await Report.create({
            reporterId: authUser._id,
            artworkId: artworkId,
            reason,
            description,
        });

        return res.status(201).json({ success: true, message: 'Artwork reported successfully', data: renameId(doc.toJSON()) });
    } catch (error) {
        console.error('reportArtwork error', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default reportArtworkController;