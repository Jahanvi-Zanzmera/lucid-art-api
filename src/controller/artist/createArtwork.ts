import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import Project from '../../model/project.model';
import License from '../../model/license.model';
import { uploadMultipleFilesToS3, checkAndUpdateWatermarkedImages, updateWatermarkedUrls, createAssetsFromS3Keys, invokeWatermarkLambda } from '../../service/aws/s3Service';
import { Types } from 'mongoose';
import { renameId } from '../../service/renameId';

export const createArtworkController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array(),
            data: null
        });
    }

    try {
        const authUser = (req as any).authUser;
        if (!authUser || authUser.role !== 'artist') {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: Only artists can create artwork',
                data: null
            });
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
            model: modelRaw = [],  // Frontend sends as 'model', we'll store as 'subjectModel'
            fileSize,
            toolsUsed,
            realPersonTalent,
            projectId,
            allowPrint = false,
            minPrintPrice
        } = req.body || {};

        // Parse JSON strings to arrays with error handling
        let categories = [];
        let tags = [];
        let style = [];
        let mood = [];
        let license = [];
        let model = [];

        try {
            license = Array.isArray(licenseRaw) ? licenseRaw :
                (typeof licenseRaw === 'string' ? JSON.parse(licenseRaw) : []);
        } catch (e) {
            console.error('Error parsing license:', e);
            license = [];
        }

        try {
            categories = Array.isArray(categoriesRaw) ? categoriesRaw :
                (typeof categoriesRaw === 'string' ? JSON.parse(categoriesRaw) : []);
        } catch (e) {
            console.error('Error parsing categories:', e);
            categories = [];
        }

        try {
            tags = Array.isArray(tagsRaw) ? tagsRaw :
                (typeof tagsRaw === 'string' ? JSON.parse(tagsRaw) : []);
        } catch (e) {
            console.error('Error parsing tags:', e);
            tags = [];
        }

        try {
            style = Array.isArray(styleRaw) ? styleRaw :
                (typeof styleRaw === 'string' ? JSON.parse(styleRaw) : []);
        } catch (e) {
            console.error('Error parsing style:', e);
            style = [];
        }

        try {
            mood = Array.isArray(moodRaw) ? moodRaw :
                (typeof moodRaw === 'string' ? JSON.parse(moodRaw) : []);
        } catch (e) {
            console.error('Error parsing mood:', e);
            mood = [];
        }

        // Parse model/subjectModel (new field - frontend sends as 'model')
        try {
            model = Array.isArray(modelRaw) ? modelRaw :
                (typeof modelRaw === 'string' ? JSON.parse(modelRaw) : []);
        } catch (e) {
            console.error('Error parsing model:', e);
            model = [];
        }
        // Store as subjectModel in database (to avoid Mongoose 'model' conflict)
        const subjectModel = model;

        // Check for S3 keys (new method) or files (legacy method)
        const s3Keys = req.body.s3Keys;
        const files = req.files as Express.Multer.File[];

        // Support both S3 keys (new) and direct file uploads (legacy)
        const useS3Keys = s3Keys && (Array.isArray(s3Keys) ? s3Keys.length > 0 : true);
        const useFiles = files && files.length > 0;

        if (!useS3Keys && !useFiles) {
            return res.status(400).json({
                success: false,
                message: 'No files uploaded. Please upload at least one image or video.',
                data: null
            });
        }

        // Validate files if using legacy file upload method
        if (useFiles) {
            const maxFileSize = 50 * 1024 * 1024; // 50MB per file (reduced for Vercel)
            const maxTotalSize = 200 * 1024 * 1024; // 200MB total
            const maxFiles = 10; // Maximum 10 files
            const allowedImageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
            const allowedVideoTypes = ['video/mp4', 'video/mov', 'video/avi', 'video/webm'];

            // Check file count
            if (files.length > maxFiles) {
                return res.status(400).json({
                    success: false,
                    message: `Too many files. Maximum ${maxFiles} files allowed.`,
                    data: null
                });
            }

            // Check total size
            const totalSize = files.reduce((sum, file) => sum + file.size, 0);
            if (totalSize > maxTotalSize) {
                return res.status(400).json({
                    success: false,
                    message: `Total file size too large. Maximum ${Math.round(maxTotalSize / (1024 * 1024))}MB total allowed.`,
                    data: null
                });
            }

            for (const file of files) {
                if (file.size > maxFileSize) {
                    return res.status(400).json({
                        success: false,
                        message: `File ${file.originalname} is too large. Maximum size is ${Math.round(maxFileSize / (1024 * 1024))}MB per file.`,
                        data: null
                    });
                }

                const isImage = allowedImageTypes.includes(file.mimetype);
                const isVideo = allowedVideoTypes.includes(file.mimetype);

                if (!isImage && !isVideo) {
                    return res.status(400).json({
                        success: false,
                        message: `File type ${file.mimetype} is not supported. Please upload images or videos only.`,
                        data: null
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
                    data: null
                });
            }
        }

        // Fetch license types for denormalization (fast filtering without joins)
        let licenseTypes: string[] = [];
        if (license && license.length > 0) {
            const licenseIds = license.map((id: string) => new Types.ObjectId(id));
            const licenses = await License.find({ _id: { $in: licenseIds } }).select('licenseType').lean();
            licenseTypes = [...new Set(licenses.map(l => l.licenseType))]; // Unique types
        }

        // Create artwork document first to get the ID
        const artworkData = {
            artistId: authUser._id,
            title,
            description,
            categories,
            tags,
            orientation,
            license,
            licenseTypes, // Denormalized for fast filtering
            style,
            mood,
            // New fields
            subjectModel,  // Stored as subjectModel (frontend sends as 'model')
            fileSize: fileSize || undefined,
            toolsUsed: toolsUsed || undefined,
            realPersonTalent: realPersonTalent || undefined,
            projectId: projectId ? new Types.ObjectId(projectId) : undefined,
            allowPrint,
            minPrintPrice,
            assets: [], // Will be populated after S3 upload
            status: 'draft' as const
        };

        // Create the artwork document
        const artwork = await Artwork.create(artworkData);

        try {
            let assets: any[];

            if (useS3Keys) {
                // New method: Create assets from S3 keys (files already uploaded via presigned URLs)
                console.log(`Creating assets from S3 keys for artwork ${artwork.id}`);
                const keysArray = Array.isArray(s3Keys) ? s3Keys : [s3Keys];
                assets = await createAssetsFromS3Keys(
                    keysArray,
                    authUser._id.toString(),
                    (artwork._id as Types.ObjectId).toString()
                );
                console.log(`Created ${assets.length} assets from S3 keys`);
            } else {
                // Legacy method: Upload files directly
                console.log(`Starting S3 upload for artwork ${artwork.id} with ${files.length} files`);

                // Set a timeout for the entire upload process
                const uploadTimeout = 300000; // 5 minutes
                const uploadPromise = uploadMultipleFilesToS3(
                    files,
                    authUser._id.toString(),
                    (artwork._id as Types.ObjectId).toString()
                );

                // Race between upload and timeout
                const uploadResults = await Promise.race([
                    uploadPromise,
                    new Promise((_, reject) =>
                        setTimeout(() => reject(new Error('Upload timeout - files too large or slow connection')), uploadTimeout)
                    )
                ]) as any[];

                console.log(`S3 upload completed for artwork ${artwork.id}`);

                // Update artwork with asset information
                assets = uploadResults.map(result => result.asset);
            }

            // Prepare assets for watermarking by Lambda function
            console.log(`Setting up watermarking for ${assets.length} assets`);
            const updatedAssets = await checkAndUpdateWatermarkedImages(assets);

            // Save the artwork with the assets (watermarks will be created asynchronously by Lambda)
            // Use findByIdAndUpdate to ensure nested array is properly saved
            await Artwork.findByIdAndUpdate(
                artwork._id,
                {
                    $set: {
                        assets: updatedAssets,
                        primaryAssetIndex: 0
                    }
                },
                { new: false }
            );

            // Update local object for response
            artwork.assets = updatedAssets;
            artwork.primaryAssetIndex = 0;

            console.log(`Artwork ${artwork.id} saved successfully with ${updatedAssets.filter(a => a.watermarkedKey).length} assets prepared for watermarking`);

            // Trigger Lambda to watermark the uploaded assets
            // This is done asynchronously so it doesn't block the response
            const keysToWatermark = updatedAssets
                .filter(asset => asset.key && (asset.type === 'image' || asset.type === 'video'))
                .map(asset => asset.key);

            if (keysToWatermark.length > 0) {
                console.log(`Invoking watermark Lambda for ${keysToWatermark.length} assets`);
                // Don't await - let it run in background
                invokeWatermarkLambda(keysToWatermark).catch(err => {
                    console.error('Background watermark Lambda invocation failed:', err);
                });
            }

            // Try to update any watermarked URLs that might already be available
            // This is a best-effort update to provide watermarked URLs immediately if they exist
            try {
                const assetsWithWatermarks = await updateWatermarkedUrls(updatedAssets);

                // Check if any assets were updated with watermarked URLs
                const updatedCount = assetsWithWatermarks.filter(a => a.watermarkedUrl).length;
                const hadWatermarksBefore = updatedAssets.filter(a => a.watermarkedUrl).length;

                if (updatedCount > hadWatermarksBefore) {
                    // Convert assets to plain objects to ensure proper serialization
                    const assetsToSave = assetsWithWatermarks.map(asset => ({
                        type: asset.type,
                        key: asset.key,
                        url: asset.url,
                        mimeType: asset.mimeType,
                        width: asset.width,
                        height: asset.height,
                        durationSeconds: asset.durationSeconds,
                        thumbnailUrl: asset.thumbnailUrl,
                        sizeBytes: asset.sizeBytes,
                        checksum: asset.checksum,
                        originalFilename: asset.originalFilename,
                        watermarkedKey: asset.watermarkedKey,
                        watermarkedUrl: asset.watermarkedUrl, // This is the key field we're updating
                        metadata: asset.metadata
                    }));

                    // Log what we're about to save
                    console.log(`Saving ${assetsToSave.length} assets with ${updatedCount} watermarked URLs:`);
                    assetsToSave.forEach((asset, idx) => {
                        console.log(`  Asset ${idx}: key=${asset.key}, watermarkedKey=${asset.watermarkedKey}, watermarkedUrl=${asset.watermarkedUrl ? 'EXISTS' : 'MISSING'}`);
                    });

                    // Use findByIdAndUpdate with $set to ensure MongoDB properly updates the nested array
                    const updatedArtwork = await Artwork.findByIdAndUpdate(
                        artwork._id,
                        { $set: { assets: assetsToSave } },
                        { new: true }
                    );

                    if (updatedArtwork) {
                        // Update the local artwork object for the response
                        artwork.assets = assetsWithWatermarks;
                        console.log(`✓ Successfully updated ${updatedCount - hadWatermarksBefore} new watermarked URLs in database (total: ${updatedCount})`);

                        // Verify the save by checking the database
                        const verifyArtwork = await Artwork.findById(artwork._id).lean();
                        const verifiedCount = verifyArtwork?.assets?.filter((a: any) => a.watermarkedUrl).length || 0;
                        console.log(`✓ Verified: ${verifiedCount} watermarked URLs in database`);

                        // Log the actual saved URLs for debugging
                        verifyArtwork?.assets?.forEach((asset: any, idx: number) => {
                            if (asset.watermarkedUrl) {
                                console.log(`  Verified Asset ${idx}: watermarkedUrl exists (length: ${asset.watermarkedUrl.length})`);
                            }
                        });
                    } else {
                        console.error('Failed to update artwork with watermarked URLs');
                    }
                } else {
                    console.log(`No new watermarked URLs available yet (${updatedCount} total)`);
                }
            } catch (watermarkUpdateError) {
                console.error('Non-critical error updating watermarked URLs:', watermarkUpdateError);
                // Non-critical error, continue with response
            }

            // If projectId is provided, add the artwork ID to the project's artworkIds array
            if (projectId) {
                try {
                    await Project.findOneAndUpdate(
                        { _id: projectId, artistId: authUser._id },
                        { $addToSet: { artworkIds: artwork._id } }
                    );
                    console.log(`Added artwork ${artwork._id} to project ${projectId}`);
                } catch (projectUpdateError) {
                    console.error('Non-critical error adding artwork to project:', projectUpdateError);
                    // Non-critical error - artwork was created successfully, just log the error
                }
            }

            // Return success response
            return res.status(201).json({
                success: true,
                message: 'Artwork created successfully',
                data: {
                    artwork: renameId(artwork.toJSON()),
                    uploadedFiles: artwork.assets.map((asset, index) => ({
                        key: asset.key,
                        url: asset.url,
                        watermarkedKey: asset.watermarkedKey,
                        watermarkedUrl: asset.watermarkedUrl,
                        originalName: useFiles ? files.find(f => f.size === asset.sizeBytes)?.originalname : asset.originalFilename
                    }))
                }
            });

        } catch (uploadError) {
            console.error('S3 upload error:', uploadError);

            // If S3 upload fails, delete the artwork document
            try {
                await Artwork.findByIdAndDelete(artwork.id);
                console.log(`Cleaned up artwork ${artwork.id} after upload failure`);
            } catch (cleanupError) {
                console.error('Error cleaning up artwork:', cleanupError);
            }

            // Determine if it's a timeout error
            const isTimeout = uploadError instanceof Error && uploadError.message.includes('timeout');

            return res.status(isTimeout ? 408 : 500).json({
                success: false,
                message: isTimeout
                    ? 'Upload timeout - files may be too large. Please try with smaller files or fewer files.'
                    : 'Failed to upload files to storage ----------',
                error: uploadError instanceof Error ? uploadError.message : 'Unknown upload error',
                data: null
            });
        }

    } catch (error: any) {
        console.error('createArtwork error:', error);

        // Handle specific MongoDB errors
        if (error.name === 'ValidationError') {
            return res.status(400).json({
                success: false,
                message: 'Validation error',
                errors: Object.values(error.errors).map((err: any) => ({
                    field: err.path,
                    message: err.message
                })),
                data: null
            });
        }

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: 'Duplicate entry',
                data: null
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Internal server error',
            error: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong',
            data: null
        });
    }
};

export default createArtworkController;

