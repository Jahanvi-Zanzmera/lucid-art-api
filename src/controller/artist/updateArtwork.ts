import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import Project from '../../model/project.model';
import License from '../../model/license.model';
import { renameId } from '../../service/renameId';
import { invalidateArtworkCache } from '../common/getArtworkDetails';
import { uploadMultipleFilesToS3, checkAndUpdateWatermarkedImages, updateWatermarkedUrls, createAssetsFromS3Keys, invokeWatermarkLambda } from '../../service/aws/s3Service';
import { Types } from 'mongoose';

export const updateArtworkController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = (req as any).authUser;
        const { artworkId } = req.params as any;

        // Find the artwork first to ensure it exists and belongs to the user
        const existingArtwork = await Artwork.findOne({ _id: artworkId, artistId: authUser._id });
        if (!existingArtwork) {
            return res.status(404).json({ success: false, message: 'Artwork not found', data: [] });
        }

        // Extract form data
        const {
            title,
            description,
            categories: categoriesRaw = [],
            tags: tagsRaw = [],
            orientation,
            license: licenseRaw = [],
            style: styleRaw = [],
            mood: moodRaw = [],
            model: modelRaw = [],  // Frontend sends as 'model', we store as 'subjectModel'
            fileSize,
            toolsUsed,
            realPersonTalent,
            projectId,
            allowPrint,
            minPrintPrice,
            removedAssetIndices: removedAssetIndicesRaw
        } = req.body || {};

        // Parse JSON strings to arrays with error handling
        let categories = existingArtwork.categories || [];
        let tags = existingArtwork.tags || [];
        let style = existingArtwork.style || [];
        let mood = existingArtwork.mood || [];
        let license = existingArtwork.license || [];
        let model = existingArtwork.subjectModel || [];  // Frontend uses 'model', DB uses 'subjectModel'

        if (categoriesRaw !== undefined) {
            try {
                categories = Array.isArray(categoriesRaw) ? categoriesRaw :
                    (typeof categoriesRaw === 'string' ? JSON.parse(categoriesRaw) : []);
            } catch (e) {
                console.error('Error parsing categories:', e);
            }
        }

        if (tagsRaw !== undefined) {
            try {
                tags = Array.isArray(tagsRaw) ? tagsRaw :
                    (typeof tagsRaw === 'string' ? JSON.parse(tagsRaw) : []);
            } catch (e) {
                console.error('Error parsing tags:', e);
            }
        }

        if (styleRaw !== undefined) {
            try {
                style = Array.isArray(styleRaw) ? styleRaw :
                    (typeof styleRaw === 'string' ? JSON.parse(styleRaw) : []);
            } catch (e) {
                console.error('Error parsing style:', e);
            }
        }

        if (moodRaw !== undefined) {
            try {
                mood = Array.isArray(moodRaw) ? moodRaw :
                    (typeof moodRaw === 'string' ? JSON.parse(moodRaw) : []);
            } catch (e) {
                console.error('Error parsing mood:', e);
            }
        }

        if (licenseRaw !== undefined) {
            try {
                license = Array.isArray(licenseRaw) ? licenseRaw :
                    (typeof licenseRaw === 'string' ? JSON.parse(licenseRaw) : []);
            } catch (e) {
                console.error('Error parsing license:', e);
            }
        }

        // Parse model/subjectModel (new field - frontend sends as 'model')
        if (modelRaw !== undefined) {
            try {
                model = Array.isArray(modelRaw) ? modelRaw :
                    (typeof modelRaw === 'string' ? JSON.parse(modelRaw) : []);
            } catch (e) {
                console.error('Error parsing model:', e);
            }
        }
        // Store as subjectModel in database (to avoid Mongoose 'model' conflict)
        const subjectModel = model;

        // Prepare update object
        const update: any = {};
        if (title !== undefined) update.title = title;
        if (description !== undefined) update.description = description;
        if (categories !== undefined) update.categories = categories;
        if (tags !== undefined) update.tags = tags;
        if (orientation !== undefined) update.orientation = orientation;
        if (license !== undefined) {
            update.license = Array.isArray(license) && license.length > 0
                ? (license as string[]).map((id: string) => new Types.ObjectId(id))
                : [];

            // Sync denormalized licenseTypes for fast filtering
            if (update.license.length > 0) {
                const licenses = await License.find({ _id: { $in: update.license } }).select('licenseType').lean();
                update.licenseTypes = [...new Set(licenses.map(l => l.licenseType))];
            } else {
                update.licenseTypes = [];
            }
        }
        if (style !== undefined) update.style = style;
        if (mood !== undefined) update.mood = mood;
        // New fields
        if (subjectModel !== undefined) update.subjectModel = subjectModel;  // Stored as subjectModel
        if (fileSize !== undefined) update.fileSize = fileSize;
        if (toolsUsed !== undefined) update.toolsUsed = toolsUsed;
        if (realPersonTalent !== undefined) update.realPersonTalent = realPersonTalent;
        if (projectId !== undefined) update.projectId = projectId ? new Types.ObjectId(projectId) : null;
        if (allowPrint !== undefined) update.allowPrint = allowPrint;
        if (minPrintPrice !== undefined) update.minPrintPrice = minPrintPrice;

        // Parse removed asset indices FIRST (before file upload logic)
        let removedAssetIndices: number[] = [];
        if (removedAssetIndicesRaw !== undefined) {
            try {
                removedAssetIndices = Array.isArray(removedAssetIndicesRaw)
                    ? removedAssetIndicesRaw
                    : (typeof removedAssetIndicesRaw === 'string' ? JSON.parse(removedAssetIndicesRaw) : []);
                // Ensure indices are valid numbers and sorted descending (to remove from end to start)
                removedAssetIndices = removedAssetIndices
                    .map((idx: any) => parseInt(String(idx), 10))
                    .filter((idx: number) => !isNaN(idx) && idx >= 0)
                    .sort((a: number, b: number) => b - a); // Sort descending for safe removal
                console.log(`[updateArtwork] Parsed removedAssetIndices:`, removedAssetIndices);
            } catch (e) {
                console.error('Error parsing removedAssetIndices:', e);
                removedAssetIndices = [];
            }
        }

        // Handle file uploads if provided (support both S3 keys and direct file uploads)
        const s3Keys = req.body.s3Keys;
        const files = req.files as Express.Multer.File[];
        const useS3Keys = s3Keys && (Array.isArray(s3Keys) ? s3Keys.length > 0 : true);
        const useFiles = files && files.length > 0;

        if (useS3Keys || useFiles) {
            // Validate files if using legacy file upload method
            if (useFiles) {
                const maxFileSize = 50 * 1024 * 1024; // 50MB per file
                const maxTotalSize = 200 * 1024 * 1024; // 200MB total
                const maxFiles = 10;
                const allowedImageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
                const allowedVideoTypes = ['video/mp4', 'video/mov', 'video/avi', 'video/webm'];

                if (files.length > maxFiles) {
                    return res.status(400).json({
                        success: false,
                        message: `Too many files. Maximum ${maxFiles} files allowed.`,
                        data: []
                    });
                }

                const totalSize = files.reduce((sum, file) => sum + file.size, 0);
                if (totalSize > maxTotalSize) {
                    return res.status(400).json({
                        success: false,
                        message: `Total file size too large. Maximum ${Math.round(maxTotalSize / (1024 * 1024))}MB total allowed.`,
                        data: []
                    });
                }

                for (const file of files) {
                    if (file.size > maxFileSize) {
                        return res.status(400).json({
                            success: false,
                            message: `File ${file.originalname} is too large. Maximum size is ${Math.round(maxFileSize / (1024 * 1024))}MB per file.`,
                            data: []
                        });
                    }

                    const isImage = allowedImageTypes.includes(file.mimetype);
                    const isVideo = allowedVideoTypes.includes(file.mimetype);

                    if (!isImage && !isVideo) {
                        return res.status(400).json({
                            success: false,
                            message: `File type ${file.mimetype} is not supported. Please upload images or videos only.`,
                            data: []
                        });
                    }
                }
            }

            // Validate S3 keys if using new method
            if (useS3Keys) {
                const keysArray = Array.isArray(s3Keys) ? s3Keys : [s3Keys];
                const maxFiles = 10;

                if (keysArray.length > maxFiles) {
                    return res.status(400).json({
                        success: false,
                        message: `Too many files. Maximum ${maxFiles} files allowed.`,
                        data: []
                    });
                }
            }
        }

        // Handle file uploads and/or asset removal
        if (useS3Keys || useFiles) {
            try {
                let newAssets: any[];

                if (useS3Keys) {
                    // New method: Create assets from S3 keys (files already uploaded via presigned URLs)
                    console.log(`Creating assets from S3 keys for artwork ${artworkId}`);
                    const keysArray = Array.isArray(s3Keys) ? s3Keys : [s3Keys];
                    newAssets = await createAssetsFromS3Keys(
                        keysArray,
                        authUser._id.toString(),
                        artworkId
                    );
                    console.log(`Created ${newAssets.length} assets from S3 keys`);
                } else {
                    // Legacy method: Upload files directly
                    console.log(`Starting S3 upload for artwork ${artworkId} with ${files.length} new files`);

                    // Upload new files to S3
                    const uploadTimeout = 300000; // 5 minutes
                    const uploadPromise = uploadMultipleFilesToS3(
                        files,
                        authUser._id.toString(),
                        artworkId
                    );

                    const uploadResults = await Promise.race([
                        uploadPromise,
                        new Promise((_, reject) =>
                            setTimeout(() => reject(new Error('Upload timeout - files too large or slow connection')), uploadTimeout)
                        )
                    ]) as any[];

                    console.log(`S3 upload completed for artwork ${artworkId}`);

                    // Get new assets
                    newAssets = uploadResults.map(result => result.asset);
                }

                // Prepare assets for watermarking
                const updatedNewAssets = await checkAndUpdateWatermarkedImages(newAssets);

                // Handle partial asset update: remove specified assets, keep others, add new ones
                let finalAssets: any[] = [];

                // If we have removed indices or new assets, process the asset array
                if (removedAssetIndices.length > 0 || updatedNewAssets.length > 0) {
                    // Start with existing assets
                    finalAssets = [...(existingArtwork.assets || [])];

                    // Remove assets at specified indices (remove from end to start to maintain indices)
                    for (const indexToRemove of removedAssetIndices) {
                        if (indexToRemove >= 0 && indexToRemove < finalAssets.length) {
                            console.log(`[updateArtwork] Removing asset at index ${indexToRemove}`);
                            finalAssets.splice(indexToRemove, 1);
                        }
                    }

                    // Add new assets
                    finalAssets = [...finalAssets, ...updatedNewAssets];

                    // Update primaryAssetIndex if it's out of bounds
                    if (finalAssets.length > 0) {
                        const currentPrimaryIndex = existingArtwork.primaryAssetIndex || 0;
                        if (currentPrimaryIndex >= finalAssets.length) {
                            update.primaryAssetIndex = 0;
                        } else {
                            // Adjust primaryAssetIndex if assets were removed before it
                            let adjustedIndex = currentPrimaryIndex;
                            for (const removedIdx of removedAssetIndices) {
                                if (removedIdx < currentPrimaryIndex) {
                                    adjustedIndex--;
                                }
                            }
                            update.primaryAssetIndex = Math.max(0, adjustedIndex);
                        }
                    } else {
                        update.primaryAssetIndex = 0;
                    }
                } else {
                    // No asset changes, keep existing assets
                    finalAssets = existingArtwork.assets || [];
                }

                update.assets = finalAssets;

                // Trigger Lambda to watermark the NEW uploaded assets only
                // This is done asynchronously so it doesn't block the response
                const keysToWatermark = updatedNewAssets
                    .filter(asset => asset.key && (asset.type === 'image' || asset.type === 'video'))
                    .map(asset => asset.key);

                if (keysToWatermark.length > 0) {
                    console.log(`Invoking watermark Lambda for ${keysToWatermark.length} new assets`);
                    // Don't await - let it run in background
                    invokeWatermarkLambda(keysToWatermark).catch(err => {
                        console.error('Background watermark Lambda invocation failed:', err);
                    });
                }

                // Try to update watermarked URLs for all assets (existing and new)
                try {
                    const assetsWithWatermarks = await updateWatermarkedUrls(finalAssets);
                    const updatedCount = assetsWithWatermarks.filter((a: any) => a.watermarkedUrl).length;
                    const hadWatermarksBefore = finalAssets.filter((a: any) => a.watermarkedUrl).length;

                    if (updatedCount > hadWatermarksBefore) {
                        finalAssets = assetsWithWatermarks;
                        update.assets = finalAssets;
                        console.log(`✓ Updated ${updatedCount - hadWatermarksBefore} new watermarked URLs (total: ${updatedCount})`);
                    } else {
                        console.log(`No new watermarked URLs available yet (${updatedCount} total)`);
                    }
                } catch (watermarkUpdateError) {
                    console.error('Non-critical error updating watermarked URLs:', watermarkUpdateError);
                }
            } catch (uploadError) {
                console.error('S3 upload error:', uploadError);
                const isTimeout = uploadError instanceof Error && uploadError.message.includes('timeout');
                return res.status(isTimeout ? 408 : 500).json({
                    success: false,
                    message: isTimeout
                        ? 'Upload timeout - files may be too large. Please try with smaller files or fewer files.'
                        : 'Failed to upload files to storage',
                    error: uploadError instanceof Error ? uploadError.message : 'Unknown upload error',
                    data: []
                });
            }
        }

        // Handle asset removal when no new files are being uploaded
        if (removedAssetIndices.length > 0 && !useFiles && !useS3Keys) {
            console.log(`[updateArtwork] Processing asset removal only (no new files)`);
            let finalAssets = [...(existingArtwork.assets || [])];

            // Remove assets at specified indices (remove from end to start to maintain indices)
            for (const indexToRemove of removedAssetIndices) {
                if (indexToRemove >= 0 && indexToRemove < finalAssets.length) {
                    console.log(`[updateArtwork] Removing asset at index ${indexToRemove}`);
                    finalAssets.splice(indexToRemove, 1);
                }
            }

            // Update primaryAssetIndex if needed
            if (finalAssets.length > 0) {
                const currentPrimaryIndex = existingArtwork.primaryAssetIndex || 0;
                if (currentPrimaryIndex >= finalAssets.length) {
                    update.primaryAssetIndex = 0;
                } else {
                    // Adjust primaryAssetIndex if assets were removed before it
                    let adjustedIndex = currentPrimaryIndex;
                    for (const removedIdx of removedAssetIndices) {
                        if (removedIdx < currentPrimaryIndex) {
                            adjustedIndex--;
                        }
                    }
                    update.primaryAssetIndex = Math.max(0, adjustedIndex);
                }
            } else {
                update.primaryAssetIndex = 0;
            }

            update.assets = finalAssets;
            console.log(`[updateArtwork] Final assets count after removal: ${finalAssets.length}`);
        }

        // Check if projectId is being changed
        const oldProjectId = existingArtwork.projectId?.toString();
        const newProjectId = projectId !== undefined ? (projectId ? projectId.toString() : null) : oldProjectId;
        const projectChanged = projectId !== undefined && oldProjectId !== newProjectId;

        // Update the artwork
        const doc = await Artwork.findOneAndUpdate(
            { _id: artworkId, artistId: authUser._id },
            { $set: update },
            { new: true }
        ).lean();

        if (!doc) {
            return res.status(404).json({ success: false, message: 'Artwork not found', data: [] });
        }

        // Handle project association changes
        if (projectChanged) {
            try {
                const updatePromises: Promise<any>[] = [];

                // Remove artwork from old project if it had one
                if (oldProjectId) {
                    updatePromises.push(
                        Project.findOneAndUpdate(
                            { _id: oldProjectId, artistId: authUser._id },
                            { $pull: { artworkIds: new Types.ObjectId(artworkId) } }
                        )
                    );
                    console.log(`Removing artwork ${artworkId} from old project ${oldProjectId}`);
                }

                // Add artwork to new project if one is specified
                if (newProjectId) {
                    updatePromises.push(
                        Project.findOneAndUpdate(
                            { _id: newProjectId, artistId: authUser._id },
                            { $addToSet: { artworkIds: new Types.ObjectId(artworkId) } }
                        )
                    );
                    console.log(`Adding artwork ${artworkId} to new project ${newProjectId}`);
                }

                if (updatePromises.length > 0) {
                    await Promise.all(updatePromises);
                }
            } catch (projectUpdateError) {
                console.error('Non-critical error updating project associations:', projectUpdateError);
                // Non-critical error - artwork was updated successfully, just log the error
            }
        }

        // Invalidate cache for this artwork
        invalidateArtworkCache(artworkId).catch(err =>
            console.error('Cache invalidation error:', err)
        );

        return res.status(200).json({ success: true, message: 'Artwork updated', data: renameId(doc) });
    } catch (error) {
        console.error('Update artwork error:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default updateArtworkController;

