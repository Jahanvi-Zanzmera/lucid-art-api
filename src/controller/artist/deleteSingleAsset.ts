import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import { renameId } from '../../service/renameId';
import { invalidateArtworkCache } from '../common/getArtworkDetails';

/**
 * Delete a single asset from a multi-asset artwork
 * DELETE /artist/artworks/:artworkId/assets/:assetIndex
 */
export const deleteSingleAssetController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const authUser = (req as any).authUser;
        const { artworkId, assetIndex } = req.params as any;
        const assetIdx = parseInt(assetIndex, 10);

        if (isNaN(assetIdx) || assetIdx < 0) {
            return res.status(400).json({ success: false, message: 'Invalid asset index', data: [] });
        }

        // Find the artwork
        const existingArtwork = await Artwork.findOne({ _id: artworkId, artistId: authUser._id });
        if (!existingArtwork) {
            return res.status(404).json({ success: false, message: 'Artwork not found', data: [] });
        }

        // Validate asset index exists
        if (!existingArtwork.assets || assetIdx >= existingArtwork.assets.length) {
            return res.status(400).json({ success: false, message: 'Asset index out of range', data: [] });
        }

        // Check if this is the last asset - cannot delete if only one asset remains
        if (existingArtwork.assets.length === 1) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete the last asset. Artwork must have at least one asset.',
                data: []
            });
        }

        // Remove the asset at the specified index
        existingArtwork.assets.splice(assetIdx, 1);

        // Adjust primaryAssetIndex if necessary
        const primaryIdx = existingArtwork.primaryAssetIndex ?? 0;
        if (assetIdx === primaryIdx) {
            // If deleting the primary asset, set primary to the first remaining asset
            existingArtwork.primaryAssetIndex = 0;
        } else if (assetIdx < primaryIdx) {
            // If deleting before the primary, shift the primary index down by 1
            existingArtwork.primaryAssetIndex = primaryIdx - 1;
        }
        // If deleting after the primary, no change needed

        // Mark the assets array as modified
        existingArtwork.markModified('assets');
        existingArtwork.markModified('primaryAssetIndex');

        // Save the updated artwork
        await existingArtwork.save();

        // Invalidate cache
        await invalidateArtworkCache(artworkId);

        console.log(`[deleteSingleAsset] Successfully deleted asset ${assetIdx} from artwork ${artworkId}`);
        console.log(`[deleteSingleAsset] Remaining assets: ${existingArtwork.assets.length}`);

        return res.status(200).json({
            success: true,
            message: 'Asset deleted successfully',
            data: renameId(existingArtwork.toObject())
        });

    } catch (error) {
        console.error('[deleteSingleAsset] Error:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default deleteSingleAssetController;

