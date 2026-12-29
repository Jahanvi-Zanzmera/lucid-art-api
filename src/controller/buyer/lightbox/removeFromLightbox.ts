import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import LightBox from '../../../model/lightBox.model';
import Artwork from '../../../model/artwork.model';
import { renameId } from '../../../service/renameId';

export const removeFromLightboxController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = req.authUser!;
        const { artworkId } = req.body as any;

        // Check if artwork is in lightbox before removing
        const existingLightbox = await LightBox.findOne({ buyerId: authUser._id, artworks: artworkId }).lean();

        const doc = await LightBox.findOneAndUpdate(
            { buyerId: authUser._id },
            { $pull: { artworks: artworkId } },
            { new: true }
        ).lean();

        // Decrement savesCount only if artwork was actually in lightbox
        // Use aggregation pipeline to ensure savesCount never goes below 0
        if (existingLightbox) {
            Artwork.findByIdAndUpdate(
                artworkId,
                [{ $set: { savesCount: { $max: [{ $subtract: ['$savesCount', 1] }, 0] } } }],
                { writeConcern: { w: 0 } }
            )
                .exec()
                .catch(err => console.error('Error decrementing saves count:', err));
        }

        return res.status(200).json({ success: true, message: 'Removed from lightbox', data: doc ? renameId(doc) : null });
    } catch (error) {
        console.error('removeFromLightbox failed:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default removeFromLightboxController;

