/**
 * Async Artwork Creation Controller
 * Uses job queue to handle artwork creation asynchronously
 * Bypasses Vercel 60-second timeout limitation
 */

import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import { queueArtworkCreation, getJobStatus } from '../../service/queue/artworkQueue';

/**
 * Create artwork asynchronously using job queue
 * Files should already be uploaded to S3 before calling this endpoint
 */
export const createArtworkAsyncController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array(),
            data: null,
        });
    }

    try {
        const authUser = (req as any).authUser;
        if (!authUser) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized',
                data: null,
            });
        }

        const {
            title,
            description,
            orientation,
            license,
            categories,
            style,
            model,
            fileSize,
            projectId,
            toolsUsed,
            realPersonTalent,
            s3Keys, // Array of S3 keys (files already uploaded)
        } = req.body;

        // Validate required fields
        if (!title || !description || !orientation || !license) {
            return res.status(400).json({
                success: false,
                message: 'Title, description, orientation, and license are required',
                data: null,
            });
        }

        // Validate S3 keys
        if (!s3Keys || !Array.isArray(s3Keys) || s3Keys.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'At least one S3 key is required',
                data: null,
            });
        }

        // Create artwork document (without assets initially)
        const artworkData: any = {
            title,
            description,
            orientation,
            license: Array.isArray(license) ? license : JSON.parse(license || '[]'),
            categories: categories
                ? Array.isArray(categories)
                    ? categories
                    : JSON.parse(categories || '[]')
                : [],
            style: style
                ? Array.isArray(style)
                    ? style
                    : JSON.parse(style || '[]')
                : [],
            model: model
                ? Array.isArray(model)
                    ? model
                    : JSON.parse(model || '[]')
                : [],
            fileSize,
            toolsUsed,
            realPersonTalent,
            artistId: authUser._id,
            assets: [], // Will be populated by worker
            primaryAssetIndex: 0,
            status: 'draft', // keep within enum
        };

        // Add project if provided
        if (projectId) {
            artworkData.project = projectId;
        }

        // Create artwork
        const artwork: any = await Artwork.create(artworkData);

        // Queue artwork creation job
        const job = await queueArtworkCreation(
            artwork._id.toString(),
            s3Keys,
            authUser._id.toString(),
            authUser._id.toString()
        );

        // Return response immediately with job ID
        return res.status(202).json({
            success: true,
            message: 'Artwork creation queued successfully',
            data: {
                artwork: {
                    id: artwork._id,
                    title: artwork.title,
                    status: artwork.status,
                },
                jobId: job.id,
                jobStatus: 'queued',
                // Provide endpoint to check job status
                statusUrl: `/api/artist/artwork/${artwork._id}/status`,
            },
        });
    } catch (error) {
        console.error('Error creating artwork async:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to create artwork',
            error: error instanceof Error ? error.message : 'Unknown error',
            data: null,
        });
    }
};

/**
 * Get artwork creation status
 */
export const getArtworkStatusController = async (req: Request, res: Response) => {
    try {
        const { artworkId } = req.params;
        const authUser = (req as any).authUser;

        if (!authUser) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized',
                data: null,
            });
        }

        // Find artwork
        const artwork = await Artwork.findById(artworkId);
        if (!artwork) {
            return res.status(404).json({
                success: false,
                message: 'Artwork not found',
                data: null,
            });
        }

        // Check if user owns artwork
        if (artwork.artistId.toString() !== authUser._id.toString()) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden',
                data: null,
            });
        }

        // Get job status
        const jobId = `artwork-${artworkId}`;
        const job = await getJobStatus(jobId);

        // Determine status
        let jobState: string = 'unknown';
        let progress = 0;

        if (job) {
            if (await job.isCompleted()) {
                jobState = 'completed';
                progress = 100;
            } else if (await job.isFailed()) {
                jobState = 'failed';
            } else if (await job.isActive()) {
                jobState = 'processing';
                progress = typeof job.progress === 'number' ? job.progress : 0;
            } else {
                jobState = 'queued';
            }
        }

        return res.status(200).json({
            success: true,
            message: 'Artwork status retrieved',
            data: {
                artworkId: artwork._id,
                status: artwork.status,
                jobState,
                progress,
                jobId: job?.id,
                jobStateDetail: job ? await job.getState() : 'unknown',
                assets: artwork.assets || [],
                createdAt: artwork.createdAt,
                updatedAt: artwork.updatedAt,
            },
        });
    } catch (error) {
        console.error('Error getting artwork status:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to get artwork status',
            error: error instanceof Error ? error.message : 'Unknown error',
            data: null,
        });
    }
};

