import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Project from '../../../model/project.model';
import { renameId } from '../../../service/renameId';
import { uploadSingleFileToS3, createAssetFromS3Key } from '../../../service/aws/s3Service';
import { Types } from 'mongoose';

export const createProjectController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = (req as any).authUser;
        let { title, description, categories, tags, artworkIds, coverArtworkId, status } = req.body || {};

        // Handle FormData array fields - ensure they're arrays
        // When FormData sends multiple values with the same key, they might come as arrays or comma-separated strings
        // if (categories && !Array.isArray(categories)) {
        //     categories = typeof categories === 'string' ? [categories] : [];
        // }
        // if (tags && !Array.isArray(tags)) {
        //     tags = typeof tags === 'string' ? [tags] : [];
        // }
        if (artworkIds && !Array.isArray(artworkIds)) {
            artworkIds = typeof artworkIds === 'string' ? [artworkIds] : [];
        }

        // Handle cover image upload if provided (support both S3 key and direct file upload)
        let coverImageData = undefined;
        const coverImageFile = req.file;
        const coverImageS3Key = req.body.coverImageS3Key;

        if (coverImageS3Key) {
            // New method: Use S3 key (file already uploaded via presigned URL)
            console.log(`Creating cover image asset from S3 key: ${coverImageS3Key}`);
            try {
                const asset = await createAssetFromS3Key(
                    coverImageS3Key,
                    authUser._id.toString()
                );
                coverImageData = asset;
                console.log(`Cover image asset created successfully from S3 key`);
            } catch (uploadError) {
                console.error('Cover image S3 key error:', uploadError);
                return res.status(500).json({
                    success: false,
                    message: 'Failed to create cover image from S3 key',
                    data: []
                });
            }
        } else if (coverImageFile) {
            // Legacy method: Upload file directly
            console.log(`Starting S3 upload for project cover image: ${coverImageFile.originalname}`);
            try {
                const uploadResult = await uploadSingleFileToS3(
                    coverImageFile,
                    authUser._id.toString(),
                    'project-covers'
                );

                coverImageData = {
                    key: uploadResult.key,
                    url: uploadResult.url,
                    mimeType: coverImageFile.mimetype,
                    width: uploadResult.asset.width,
                    height: uploadResult.asset.height,
                    sizeBytes: coverImageFile.size,
                    originalFilename: coverImageFile.originalname
                };

                console.log(`Cover image uploaded successfully: ${uploadResult.url}`);
            } catch (uploadError) {
                console.error('Cover image upload error:', uploadError);
                return res.status(500).json({
                    success: false,
                    message: 'Failed to upload cover image',
                    data: []
                });
            }
        }

        const doc = await Project.create({
            artistId: authUser._id,
            title,
            description,
            categories,
            tags,
            artworkIds,
            coverArtworkId,
            coverImage: coverImageData,
            status,
        });

        return res.status(201).json({ success: true, message: 'Project created', data: renameId(doc.toJSON()) });
    } catch (error) {
        console.error('Create project error:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default createProjectController;

