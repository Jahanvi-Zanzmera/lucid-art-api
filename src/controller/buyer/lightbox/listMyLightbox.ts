import { Request, Response } from 'express';
import LightBox from '../../../model/lightBox.model';
import { renameId } from '../../../service/renameId';

export const listMyLightboxController = async (req: Request, res: Response) => {
    try {
        const authUser = req.authUser!;
        const doc = await LightBox.findOne({ buyerId: authUser._id }).lean();
        return res.status(200).json({ success: true, message: 'Lightbox fetched', data: doc ? renameId(doc) : { artworks: [] } });
    } catch (error) {
        console.error('listMyLightbox failed:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listMyLightboxController;

