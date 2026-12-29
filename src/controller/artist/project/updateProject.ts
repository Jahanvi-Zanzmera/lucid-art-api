import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { Types } from 'mongoose';
import Project from '../../../model/project.model';
import Artwork from '../../../model/artwork.model';
import { renameId } from '../../../service/renameId';
import { uploadSingleFileToS3, createAssetFromS3Key } from '../../../service/aws/s3Service';

const normalizeIdsArray = (value: unknown): string[] => {
    if (!value) {
        return [];
    }

    // Already a proper array of strings
    if (Array.isArray(value)) {
        return value.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
    }

    // JSON stringified array or comma-separated string
    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) {
            return [];
        }

        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
                return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
            }
        } catch {
            // Not JSON, fall through
        }

        if (trimmed.includes(',')) {
            return trimmed
                .split(',')
                .map(id => id.trim())
                .filter(id => id.length > 0);
        }

        return [trimmed];
    }

    // URL-encoded form submissions may deliver arrays as objects with numeric keys
    if (typeof value === 'object') {
        try {
            return Object.values(value as Record<string, unknown>)
                .filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
        } catch {
            return [];
        }
    }

    return [];
};

export const updateProjectController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = (req as any).authUser;
        const { projectId } = req.params as any;
        const update: any = { ...req.body };
        const addArtworkIds = normalizeIdsArray(req.body?.addArtworkIds);
        const removeArtworkIds = normalizeIdsArray(req.body?.removeArtworkIds);

        // Remove addArtworkIds and removeArtworkIds from update object as we'll handle them separately
        if ('addArtworkIds' in update) {
            delete update.addArtworkIds;
        }
        if ('removeArtworkIds' in update) {
            delete update.removeArtworkIds;
        }

        // Handle cover image upload first (if provided) - this is async and can run in parallel with validation
        const coverImageFile = req.file;
        const coverImageS3Key = req.body.coverImageS3Key;
        let coverImagePromise: Promise<void> | null = null;

        if (coverImageS3Key) {
            // New method: Use S3 key (file already uploaded via presigned URL)
            coverImagePromise = (async () => {
                try {
                    console.log(`Creating cover image asset from S3 key: ${coverImageS3Key}`);
                    const asset = await createAssetFromS3Key(
                        coverImageS3Key,
                        authUser._id.toString()
                    );
                    update.coverImage = asset;
                    console.log(`Cover image asset created successfully from S3 key`);
                } catch (uploadError) {
                    console.error('Cover image S3 key error:', uploadError);
                    throw new Error('Failed to create cover image from S3 key');
                }
            })();
        } else if (coverImageFile) {
            // Legacy method: Upload file directly
            coverImagePromise = (async () => {
                try {
                    const uploadResult = await uploadSingleFileToS3(
                        coverImageFile,
                        authUser._id.toString(),
                        'project-covers'
                    );

                    update.coverImage = {
                        key: uploadResult.key,
                        url: uploadResult.url,
                        mimeType: coverImageFile.mimetype,
                        width: uploadResult.asset.width,
                        height: uploadResult.asset.height,
                        sizeBytes: coverImageFile.size,
                        originalFilename: coverImageFile.originalname
                    };
                } catch (uploadError) {
                    console.error('Cover image upload error:', uploadError);
                    throw new Error('Failed to upload cover image');
                }
            })();
        }

        // Handle removing artworks from project
        if (removeArtworkIds.length > 0) {
            // Convert and validate artwork IDs
            const artworkObjectIds = removeArtworkIds
                .filter(id => Types.ObjectId.isValid(id))
                .map(id => new Types.ObjectId(id));

            if (artworkObjectIds.length === 0) {
                return res.status(400).json({ success: false, message: 'Invalid artwork IDs provided for removal', data: [] });
            }

            // Fetch project to validate
            const project = await Project.findOne({ _id: projectId, artistId: authUser._id }).lean();

            if (!project) {
                return res.status(404).json({ success: false, message: 'Project not found', data: [] });
            }

            // Validate that artworks belong to this project and to the artist
            const artworks = await Artwork.find({
                _id: { $in: artworkObjectIds },
                artistId: authUser._id,
                projectId: new Types.ObjectId(projectId)
            }).select('_id').lean();

            if (artworks.length !== artworkObjectIds.length) {
                return res.status(400).json({ success: false, message: 'Some artworks not found, do not belong to you, or are not in this project', data: [] });
            }

            // Wait for cover image upload if in progress
            if (coverImagePromise) {
                await coverImagePromise;
            }

            // Build update query
            const updateQuery: any = {};
            if (Object.keys(update).length > 0) {
                updateQuery.$set = update;
            }
            updateQuery.$pull = { artworkIds: { $in: artworkObjectIds } };

            // Parallel: Update project (remove from artworkIds array) and artworks (clear projectId)
            const [doc] = await Promise.all([
                Project.findOneAndUpdate(
                    { _id: projectId, artistId: authUser._id },
                    updateQuery,
                    { new: true }
                ).lean(),
                Artwork.updateMany(
                    { _id: { $in: artworkObjectIds }, artistId: authUser._id },
                    { $unset: { projectId: '' } }
                )
            ]);

            if (!doc) {
                return res.status(404).json({ success: false, message: 'Project not found', data: [] });
            }

            return res.status(200).json({
                success: true,
                message: `${artworkObjectIds.length} artwork(s) removed from project successfully`,
                data: renameId(doc)
            });
        }

        // Handle adding artworks to project (for drag and drop)
        if (addArtworkIds.length > 0) {
            // Convert and validate artwork IDs in one step
            const artworkObjectIds = addArtworkIds
                .filter(id => Types.ObjectId.isValid(id))
                .map(id => new Types.ObjectId(id));

            if (artworkObjectIds.length === 0) {
                return res.status(400).json({ success: false, message: 'Invalid artwork IDs provided', data: [] });
            }

            // Parallel: Fetch project and validate artworks simultaneously
            const [project, artworks] = await Promise.all([
                Project.findOne({ _id: projectId, artistId: authUser._id }).lean(),
                Artwork.find({
                    _id: { $in: artworkObjectIds },
                    artistId: authUser._id
                }).select('_id').lean()
            ]);

            if (!project) {
                return res.status(404).json({ success: false, message: 'Project not found', data: [] });
            }

            if (artworks.length !== artworkObjectIds.length) {
                return res.status(400).json({ success: false, message: 'Some artworks not found or do not belong to you', data: [] });
            }

            // Get current artwork IDs and filter out duplicates
            const currentArtworkIds = new Set((project.artworkIds || []).map((id: any) => id.toString()));
            const newArtworkIds = addArtworkIds.filter(id => !currentArtworkIds.has(id));

            if (newArtworkIds.length === 0) {
                return res.status(400).json({ success: false, message: 'All selected artworks are already in this project', data: [] });
            }

            // Convert new artwork IDs to ObjectIds (already validated above)
            const newArtworkObjectIds = newArtworkIds
                .map(id => new Types.ObjectId(id));

            // Wait for cover image upload if in progress
            if (coverImagePromise) {
                await coverImagePromise;
            }

            // Build update query
            const updateQuery: any = {};
            if (Object.keys(update).length > 0) {
                updateQuery.$set = update;
            }
            updateQuery.$addToSet = { artworkIds: { $each: newArtworkObjectIds } };

            // Parallel: Update project and artworks simultaneously
            const [doc] = await Promise.all([
                Project.findOneAndUpdate(
                    { _id: projectId, artistId: authUser._id },
                    updateQuery,
                    { new: true }
                ).lean(),
                Artwork.updateMany(
                    { _id: { $in: newArtworkObjectIds }, artistId: authUser._id },
                    { $set: { projectId: new Types.ObjectId(projectId) } }
                )
            ]);

            if (!doc) {
                return res.status(404).json({ success: false, message: 'Project not found', data: [] });
            }

            return res.status(200).json({
                success: true,
                message: `${newArtworkObjectIds.length} artwork(s) added to project successfully`,
                data: renameId(doc)
            });
        }

        // Wait for cover image upload if in progress
        if (coverImagePromise) {
            await coverImagePromise;
        }

        // Regular update (no artwork additions)
        const doc = await Project.findOneAndUpdate(
            { _id: projectId, artistId: authUser._id },
            { $set: update },
            { new: true }
        ).lean();

        if (!doc) {
            return res.status(404).json({ success: false, message: 'Project not found', data: [] });
        }

        return res.status(200).json({ success: true, message: 'Project updated', data: renameId(doc) });
    } catch (error) {
        console.error('Update project error:', error);
        const errorMessage = error instanceof Error ? error.message : 'INTERNAL_SERVER_ERROR';
        return res.status(500).json({ success: false, message: errorMessage, data: [] });
    }
};

export default updateProjectController;

