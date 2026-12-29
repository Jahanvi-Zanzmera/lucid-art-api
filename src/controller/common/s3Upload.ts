import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import path from 'path';
import {
    initializeMultipartUpload,
    generatePartPresignedUrlsBatch,
    completeMultipartUpload,
    abortMultipartUpload
} from '../../service/aws/s3MultipartService';
import { generatePresignedUploadUrl } from '../../service/aws/s3Service';

/**
 * Generate presigned URL for direct file upload to S3
 */
export const generatePresignedUploadUrlController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        if (!authUser) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized',
                data: null
            });
        }

        const { filename, contentType, folder, metadata } = req.body;

        if (!filename || !contentType) {
            return res.status(400).json({
                success: false,
                message: 'Filename and contentType are required',
                data: null
            });
        }

        // Validate content type
        const isImage = contentType.startsWith('image/');
        const isVideo = contentType.startsWith('video/');

        if (!isImage && !isVideo) {
            return res.status(400).json({
                success: false,
                message: 'Only image and video files are allowed',
                data: null
            });
        }

        // Generate unique key
        const fileExtension = path.extname(filename);
        const uniqueId = randomUUID();
        const key = `${uniqueId}${fileExtension}`;

        // Determine folder
        const uploadFolder = folder || (isImage ? 'artworks' : 'artworks');

        // Generate presigned URL
        const result = await generatePresignedUploadUrl({
            key,
            contentType,
            folder: uploadFolder,
            artistId: authUser.id,
            metadata: metadata || {}
        });

        return res.status(200).json({
            success: true,
            message: 'Presigned URL generated successfully',
            data: result
        });
    } catch (error) {
        console.error('Error generating presigned upload URL:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to generate presigned upload URL',
            error: error instanceof Error ? error.message : 'Unknown error',
            data: null
        });
    }
};

/**
 * Initialize multipart upload for large files
 * 
 * This endpoint initializes a multipart upload and returns the uploadId and key.
 * Used by Uppy's @uppy/aws-s3-multipart plugin.
 */
export const initializeMultipartUploadController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        if (!authUser) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized',
                data: null
            });
        }

        const { filename, contentType, folder, metadata, fileSize } = req.body;

        if (!filename || !contentType) {
            return res.status(400).json({
                success: false,
                message: 'Filename and contentType are required',
                data: null
            });
        }

        // Validate content type
        const isImage = contentType.startsWith('image/');
        const isVideo = contentType.startsWith('video/');

        if (!isImage && !isVideo) {
            return res.status(400).json({
                success: false,
                message: 'Only image and video files are allowed',
                data: null
            });
        }

        // Initialize multipart upload using AWS SDK v3
        const result = await initializeMultipartUpload({
            filename,
            contentType,
            folder: folder || 'artworks',
            metadata: {
                ...(metadata || {}),
                'artist-id': authUser.id,
                'original-filename': filename
            }
        });

        return res.status(200).json({
            success: true,
            message: 'Multipart upload initialized successfully',
            data: result
        });
    } catch (error) {
        console.error('Error initializing multipart upload:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to initialize multipart upload',
            error: error instanceof Error ? error.message : 'Unknown error',
            data: null
        });
    }
};

/**
 * Generate presigned URL for a specific part of multipart upload
 * 
 * Note: This endpoint is kept for backward compatibility.
 * For better performance, use the batch endpoint instead.
 */
export const generateMultipartPartUrlController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        if (!authUser) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized',
                data: null
            });
        }

        const { key, uploadId, partNumber } = req.body;

        if (!key || !uploadId || !partNumber) {
            return res.status(400).json({
                success: false,
                message: 'Key, uploadId, and partNumber are required',
                data: null
            });
        }

        // Use batch function with single part for consistency
        const result = await generatePartPresignedUrlsBatch(key, uploadId, [partNumber]);
        const url = result[0]?.url;

        if (!url) {
            return res.status(500).json({
                success: false,
                message: 'Failed to generate part URL',
                data: null
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Part URL generated successfully',
            data: { url, partNumber }
        });
    } catch (error) {
        console.error('Error generating multipart part URL:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to generate part URL',
            error: error instanceof Error ? error.message : 'Unknown error',
            data: null
        });
    }
};

/**
 * Generate presigned URLs for multiple parts in parallel (OPTIMIZATION)
 * 
 * This endpoint generates all presigned URLs in one request, avoiding
 * sequential URL generation bottleneck. Used by Uppy's @uppy/aws-s3-multipart plugin.
 * 
 * This is the recommended endpoint for multipart uploads as it's more efficient.
 */
export const generateMultipartPartUrlsBatchController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        if (!authUser) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized',
                data: null
            });
        }

        const { key, uploadId, partNumbers } = req.body;

        if (!key || !uploadId || !partNumbers || !Array.isArray(partNumbers)) {
            return res.status(400).json({
                success: false,
                message: 'Key, uploadId, and partNumbers array are required',
                data: null
            });
        }

        // Validate part numbers
        if (partNumbers.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'At least one part number is required',
                data: null
            });
        }

        // Generate all URLs in parallel using AWS SDK v3
        const partUrls = await generatePartPresignedUrlsBatch(key, uploadId, partNumbers);

        return res.status(200).json({
            success: true,
            message: 'Part URLs generated successfully',
            data: { partUrls }
        });
    } catch (error) {
        console.error('Error generating multipart part URLs batch:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to generate part URLs',
            error: error instanceof Error ? error.message : 'Unknown error',
            data: null
        });
    }
};

/**
 * Complete multipart upload
 * 
 * This endpoint completes a multipart upload by combining all uploaded parts.
 * Used by Uppy's @uppy/aws-s3-multipart plugin.
 * 
 * After completion, the file is available in S3 and watermarking will be
 * triggered automatically by the Lambda function.
 */
export const completeMultipartUploadController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        if (!authUser) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized',
                data: null
            });
        }

        const { key, uploadId, parts } = req.body;

        if (!key || !uploadId || !parts || !Array.isArray(parts)) {
            return res.status(400).json({
                success: false,
                message: 'Key, uploadId, and parts array are required',
                data: null
            });
        }

        // Validate parts array
        if (parts.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'At least one part is required',
                data: null
            });
        }

        // Validate each part has required fields
        for (const part of parts) {
            if (!part.ETag || !part.PartNumber) {
                return res.status(400).json({
                    success: false,
                    message: 'Each part must have ETag and PartNumber',
                    data: null
                });
            }
        }

        // Complete multipart upload using AWS SDK v3
        const result = await completeMultipartUpload({
            key,
            uploadId,
            parts
        });

        return res.status(200).json({
            success: true,
            message: 'Multipart upload completed successfully',
            data: result
        });
    } catch (error) {
        console.error('Error completing multipart upload:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to complete multipart upload',
            error: error instanceof Error ? error.message : 'Unknown error',
            data: null
        });
    }
};

/**
 * Abort multipart upload
 * 
 * This endpoint aborts a multipart upload and cleans up any uploaded parts.
 * Used by Uppy's @uppy/aws-s3-multipart plugin when uploads fail or are cancelled.
 */
export const abortMultipartUploadController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        if (!authUser) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized',
                data: null
            });
        }

        const { key, uploadId } = req.body;

        if (!key || !uploadId) {
            return res.status(400).json({
                success: false,
                message: 'Key and uploadId are required',
                data: null
            });
        }

        // Abort multipart upload using AWS SDK v3
        // Note: This function doesn't throw errors - it's best effort cleanup
        await abortMultipartUpload(key, uploadId);

        return res.status(200).json({
            success: true,
            message: 'Multipart upload aborted successfully',
            data: null
        });
    } catch (error) {
        console.error('Error aborting multipart upload:', error);
        // Still return success since abort is best effort
        return res.status(200).json({
            success: true,
            message: 'Multipart upload abort requested',
            data: null
        });
    }
};

