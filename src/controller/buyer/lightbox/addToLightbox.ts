import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LightBox from '../../../model/lightBox.model';
import Artwork from '../../../model/artwork.model';
import { renameId } from '../../../service/renameId';

export const addToLightboxController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = req.authUser!;
        const { artworkId } = req.body as any;

        // Check if artwork is already in lightbox
        const existingLightbox = await LightBox.findOne({ buyerId: authUser._id, artworks: artworkId }).lean();

        const doc = await LightBox.findOneAndUpdate(
            { buyerId: authUser._id },
            { $addToSet: { artworks: artworkId } },
            { upsert: true, new: true }
        ).lean();

        // Increment savesCount only if artwork wasn't already in lightbox
        if (!existingLightbox) {
            Artwork.findByIdAndUpdate(artworkId, { $inc: { savesCount: 1 } }, { writeConcern: { w: 0 } })
                .exec()
                .catch(err => console.error('Error incrementing saves count:', err));
        }

        return res.status(200).json({ success: true, message: 'Added to lightbox', data: renameId(doc) });
    } catch (error) {
        console.error('addToLightbox failed:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default addToLightboxController;

