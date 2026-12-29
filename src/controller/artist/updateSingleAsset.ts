import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import { renameId } from '../../service/renameId';
import { invalidateArtworkCache } from '../common/getArtworkDetails';
import { uploadMultipleFilesToS3, invokeWatermarkLambda, createAssetsFromS3Keys } from '../../service/aws/s3Service';
import { ArtworkAsset } from '../../interface/artwork.interface';

/**
 * Update a single asset within a multi-asset artwork
 * PATCH /artist/artworks/:artworkId/assets/:assetIndex
 */
export const updateSingleAssetController = async (req: Request, res: Response) => {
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

        // Handle file upload (new file to replace the asset)
        const file = (req as any).file as Express.Multer.File | undefined;
        let newAsset: ArtworkAsset = existingArtwork.assets[assetIdx];

        if (file) {
            // Upload the new file to S3
            const uploadedFiles = await uploadMultipleFilesToS3([file], authUser._id.toString(), artworkId);

            if (uploadedFiles.length === 0) {
                return res.status(500).json({ success: false, message: 'File upload failed', data: [] });
            }

            // Create asset object from uploaded file
            const uploadedAsset = uploadedFiles[0];
            newAsset = {
                ...uploadedAsset.asset,
                metadata: {
                    artistId: authUser._id.toString(),
                    artworkId: artworkId
                }
            };

            // Invoke watermark Lambda for the new asset if it's an image
            if (newAsset.type === 'image' && newAsset.key) {
                try {
                    console.log(`[updateSingleAsset] Invoking watermark Lambda for asset at index ${assetIdx}`);
                    await invokeWatermarkLambda([newAsset.key]);
                    console.log(`[updateSingleAsset] Watermark Lambda invoked successfully`);
                } catch (lambdaError) {
                    console.error('[updateSingleAsset] Watermark Lambda error (non-blocking):', lambdaError);
                }
            }
        }

        // Handle S3 keys (if using direct S3 upload)
        const { s3Keys } = req.body;
        if (s3Keys) {
            try {
                const parsedKeys = typeof s3Keys === 'string' ? JSON.parse(s3Keys) : s3Keys;
                if (Array.isArray(parsedKeys) && parsedKeys.length > 0) {
                    if (parsedKeys.length > 1) {
                        return res.status(400).json({
                            success: false,
                            message: 'Can only replace one asset at a time',
                            data: []
                        });
                    }

                    const assetsFromS3 = await createAssetsFromS3Keys(parsedKeys, authUser._id.toString(), artworkId);
                    if (assetsFromS3.length > 0) {
                        newAsset = assetsFromS3[0];
                    }
                }
            } catch (e) {
                console.error('Error parsing s3Keys:', e);
            }
        }

        // Update the asset at the specified index
        existingArtwork.assets[assetIdx] = newAsset;

        // If replacing the primary asset, keep the primary index
        // (no change needed as we're just replacing the content)

        // Mark the assets array as modified
        existingArtwork.markModified('assets');

        // Save the updated artwork
        await existingArtwork.save();

        // Invalidate cache
        await invalidateArtworkCache(artworkId);

        console.log(`[updateSingleAsset] Successfully updated asset ${assetIdx} in artwork ${artworkId}`);

        return res.status(200).json({
            success: true,
            message: 'Asset updated successfully',
            data: renameId(existingArtwork.toObject())
        });

    } catch (error) {
        console.error('[updateSingleAsset] Error:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default updateSingleAssetController;

