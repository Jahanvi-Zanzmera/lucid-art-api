import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import Project from '../../model/project.model';
import { invalidateArtworkCache } from '../../service/artwork/artworkCache.service';

export const deleteArtworkController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = req.authUser!;
        const { artworkId } = req.params as any;

        const result = await Artwork.findOneAndDelete({ _id: artworkId, artistId: authUser._id }).lean();
        if (!result) {
            return res.status(404).json({ success: false, message: 'Artwork not found', data: [] });
        }

        // Remove this artwork reference from any projects that include it
        await Project.updateMany(
            { artistId: authUser._id, artworkIds: artworkId },
            { $pull: { artworkIds: artworkId } }
        );

        // If this artwork was used as a cover artwork, unset that cover reference
        await Project.updateMany(
            { artistId: authUser._id, coverArtworkId: artworkId },
            { $unset: { coverArtworkId: '' } }
        );

        // Invalidate cache for this artwork
        invalidateArtworkCache(artworkId).catch(err =>
            console.error('Cache invalidation error:', err)
        );

        return res.status(200).json({ success: true, message: 'Artwork deleted', data: [] });
    } catch (error) {
        console.error('deleteArtwork failed:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export const bulkDeleteArtworksController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = req.authUser!;
        const { artworkIds } = req.body as { artworkIds: string[] };

        if (!artworkIds || !Array.isArray(artworkIds) || artworkIds.length === 0) {
            return res.status(400).json({ success: false, message: 'artworkIds array is required and must not be empty', data: [] });
        }

        // Delete all artworks that belong to the authenticated artist
        const result = await Artwork.deleteMany({
            _id: { $in: artworkIds },
            artistId: authUser._id
        });

        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: 'No artworks found to delete', data: [] });
        }

        // Remove deleted artwork references from any projects that include them
        await Project.updateMany(
            { artistId: authUser._id, artworkIds: { $in: artworkIds } },
            { $pull: { artworkIds: { $in: artworkIds } } }
        );

        // If any deleted artworks were used as cover artworks, unset those cover references
        await Project.updateMany(
            { artistId: authUser._id, coverArtworkId: { $in: artworkIds } },
            { $unset: { coverArtworkId: '' } }
        );

        // Invalidate cache for all deleted artworks
        artworkIds.forEach(artworkId => {
            invalidateArtworkCache(artworkId).catch(err =>
                console.error('Cache invalidation error:', err)
            );
        });

        return res.status(200).json({
            success: true,
            message: `${result.deletedCount} artwork(s) deleted successfully`,
            data: { deletedCount: result.deletedCount }
        });
    } catch (error) {
        console.error('deleteArtwork failed:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default deleteArtworkController;

