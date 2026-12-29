import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import { renameId } from '../../service/renameId';
import { invalidateArtworkCache } from '../../service/artwork/artworkCache.service';

export const updateArtworkStatusController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const authUser = req.authUser!;
        const { artworkId } = req.params as { artworkId: string };
        const { status } = req.body as { status: 'draft' | 'published' | 'archived' | 'flagged' | 'removed' };

        // Validate status
        const validStatuses = ['draft', 'published', 'archived', 'flagged', 'removed'];
        if (!status || !validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
                data: []
            });
        }

        // Find the artwork and ensure it belongs to the user
        const artwork = await Artwork.findOne({ _id: artworkId, artistId: authUser._id });
        if (!artwork) {
            return res.status(404).json({ success: false, message: 'Artwork not found', data: [] });
        }

        // Only moderators can bring back an artwork they flagged or removed
        if (['flagged', 'removed'].includes(artwork.status)) {
            return res.status(403).json({ success: false, message: 'This artwork is under moderation', data: [] });
        }

        // Update status
        artwork.status = status;
        await artwork.save();

        // Invalidate cache for this artwork
        invalidateArtworkCache(artworkId).catch(err =>
            console.error('Cache invalidation error:', err)
        );

        return res.status(200).json({
            success: true,
            message: `Artwork status updated to ${status}`,
            data: renameId(artwork.toJSON())
        });
    } catch (error) {
        console.error('Update artwork status error:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default updateArtworkStatusController;

