/**
 * Artwork Creation Job Queue
 * Handles async artwork creation to bypass Vercel timeout limitations
 */

import { Queue, Worker, Job } from 'bullmq';
import { getIORedisClient } from './redisClient';
import { createAssetsFromS3Keys, checkAndUpdateWatermarkedImages } from '../aws/s3Service';
import Artwork from '../../model/artwork.model';
import { Types } from 'mongoose';

// Queue name
const QUEUE_NAME = 'artwork-creation';

// Job data interface
export interface ArtworkCreationJobData {
    artworkId: string;
    s3Keys: string[];
    artistId: string;
    userId: string;
}

// Job result interface
export interface ArtworkCreationJobResult {
    success: boolean;
    artworkId: string;
    assets?: any[];
    error?: string;
}

// Create queue instance
let artworkQueue: Queue<ArtworkCreationJobData, ArtworkCreationJobResult> | null = null;

/**
 * Get or create artwork queue instance
 */
export function getArtworkQueue(): Queue<ArtworkCreationJobData, ArtworkCreationJobResult> {
    if (artworkQueue) {
        return artworkQueue;
    }

    // BullMQ requires IORedis connection (not REST API)
    const ioredisClient = getIORedisClient();

    artworkQueue = new Queue<ArtworkCreationJobData, ArtworkCreationJobResult>(QUEUE_NAME, {
        connection: ioredisClient,
        defaultJobOptions: {
            attempts: 3,
            backoff: {
                type: 'exponential',
                delay: 2000,
            },
            removeOnComplete: {
                age: 3600, // Keep completed jobs for 1 hour
                count: 1000, // Keep last 1000 jobs
            },
            removeOnFail: {
                age: 86400, // Keep failed jobs for 24 hours
            },
        },
    });

    console.log('✅ Artwork queue initialized');
    return artworkQueue;
}

/**
 * Add artwork creation job to queue
 */
export async function queueArtworkCreation(
    artworkId: string,
    s3Keys: string[],
    artistId: string,
    userId: string
): Promise<Job<ArtworkCreationJobData, ArtworkCreationJobResult>> {
    const queue = getArtworkQueue();

    const job = await queue.add(
        'create-artwork-assets',
        {
            artworkId,
            s3Keys,
            artistId,
            userId,
        },
        {
            jobId: `artwork-${artworkId}`, // Unique job ID
            priority: 1, // Normal priority
        }
    );

    console.log(`✅ Artwork creation job queued: ${job.id} for artwork ${artworkId}`);
    return job;
}

/**
 * Get job status
 */
export async function getJobStatus(jobId: string): Promise<Job | null> {
    const queue = getArtworkQueue();
    const job = await queue.getJob(jobId);
    return job ?? null;
}

/**
 * Process artwork creation jobs
 * This worker should run in a separate process or serverless function
 */
export function createArtworkWorker(): Worker<ArtworkCreationJobData, ArtworkCreationJobResult> {
    // BullMQ requires IORedis connection (not REST API)
    const ioredisClient = getIORedisClient();

    const worker = new Worker<ArtworkCreationJobData, ArtworkCreationJobResult>(
        QUEUE_NAME,
        async (job: Job<ArtworkCreationJobData, ArtworkCreationJobResult>) => {
            const { artworkId, s3Keys, artistId } = job.data;

            console.log(`🔄 Processing artwork creation job: ${job.id} for artwork ${artworkId}`);

            try {
                // Update job progress
                await job.updateProgress(10);

                // Find artwork
                const artwork = await Artwork.findById(artworkId);
                if (!artwork) {
                    throw new Error(`Artwork ${artworkId} not found`);
                }

                await job.updateProgress(30);

                // Create assets from S3 keys
                const assets = await createAssetsFromS3Keys(s3Keys, artistId, artworkId);

                await job.updateProgress(60);

                // Check and update watermarked images
                const updatedAssets = await checkAndUpdateWatermarkedImages(assets);

                await job.updateProgress(80);

                // Update artwork with assets
                artwork.assets = updatedAssets;
                artwork.primaryAssetIndex = 0;
                await artwork.save();

                await job.updateProgress(100);

                console.log(`✅ Artwork creation completed: ${artworkId}`);

                return {
                    success: true,
                    artworkId,
                    assets: updatedAssets,
                };
            } catch (error) {
                console.error(`❌ Artwork creation failed: ${artworkId}`, error);
                throw error;
            }
        },
        {
            connection: ioredisClient,
            concurrency: 5, // Process 5 jobs concurrently
            limiter: {
                max: 10, // Max 10 jobs
                duration: 1000, // Per second
            },
        }
    );

    // Handle worker events
    worker.on('completed', (job: any) => {
        console.log(`✅ Job ${job.id} completed`);
    });

    worker.on('failed', (job: any, err: any) => {
        console.error(`❌ Job ${job?.id} failed:`, err);
    });

    worker.on('error', (err: any) => {
        console.error('❌ Worker error:', err);
    });

    console.log('✅ Artwork worker started');
    return worker;
}

/**
 * Close queue and worker (for graceful shutdown)
 */
export async function closeArtworkQueue(): Promise<void> {
    if (artworkQueue) {
        await artworkQueue.close();
        artworkQueue = null;
        console.log('✅ Artwork queue closed');
    }
}

