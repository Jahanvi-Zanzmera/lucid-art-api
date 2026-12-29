import { S3Event, S3Handler } from 'aws-lambda';
import * as fs from 'fs';
import * as path from 'path';
import { spawn } from 'child_process';
import sharp from 'sharp';
import { objectExists, getVideoFromS3, uploadVideoToS3, getImageFromS3, s3Client } from '../shared/s3-utils';
import {
    WATERMARK_BUCKET,
    WATERMARK_PREFIX,
    WATERMARK_LOGO_KEY,
    WATERMARK_TEXT,
    WATERMARK_LOGO_SIZE_RATIO,
    WATERMARK_LOGO_OPACITY,
    isVideoFile,
    getVideoContentTypeFromKey,
    shouldSkipFile
} from '../shared/config';
import { HeadObjectCommand } from '@aws-sdk/client-s3';
import { updateArtworkWatermarkedUrl } from '../shared/database';

// Lambda memory limit check
const memoryLimitMB = parseInt(process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE || '3072', 10);
console.log(`[VIDEO] Lambda memory limit: ${memoryLimitMB}MB`);

// Log environment configuration on module load
console.log('='.repeat(60));
console.log('[VIDEO] Lambda environment configuration:');
console.log(`[VIDEO] WATERMARK_BUCKET = ${WATERMARK_BUCKET}`);
console.log(`[VIDEO] WATERMARK_PREFIX = ${WATERMARK_PREFIX}`);
console.log(`[VIDEO] WATERMARK_LOGO_KEY = ${WATERMARK_LOGO_KEY}`);
console.log(`[VIDEO] WATERMARK_TEXT = ${WATERMARK_TEXT}`);
console.log(`[VIDEO] AWS Region = ${process.env.REGION || 'us-west-2'}`);
console.log('='.repeat(60));

// Cache watermark logo
let cachedLogo: Buffer | null = null;
let cachedLogoETag: string | null = null;

/**
 * Get watermark logo from S3 with caching
 */
async function getWatermarkLogo(bucketFallback: string): Promise<Buffer | null> {
    try {
        const bucket = WATERMARK_BUCKET || bucketFallback;
        console.log(`[VIDEO] Attempting to get logo from bucket: ${bucket}, key: ${WATERMARK_LOGO_KEY}`);

        let currentETag: string | null = null;
        try {
            const headCommand = new HeadObjectCommand({ Bucket: bucket as string, Key: WATERMARK_LOGO_KEY });
            const headResponse = await s3Client.send(headCommand);
            currentETag = headResponse.ETag || null;
            console.log(`[VIDEO] Logo found with ETag: ${currentETag}`);
        } catch (err) {
            console.warn(`[VIDEO] Logo not found at ${bucket}/${WATERMARK_LOGO_KEY}`);
            cachedLogo = null;
            cachedLogoETag = null;
            return null;
        }

        if (cachedLogo && cachedLogoETag === currentETag) {
            console.log(`[VIDEO] Using cached logo with matching ETag`);
            return cachedLogo;
        }

        try {
            console.log(`[VIDEO] Fetching logo from S3: ${bucket}/${WATERMARK_LOGO_KEY}`);
            cachedLogo = await getImageFromS3(bucket as string, WATERMARK_LOGO_KEY);
            cachedLogoETag = currentETag;
            console.log(`[VIDEO] Logo fetched successfully, size: ${cachedLogo.length} bytes`);
            return cachedLogo;
        } catch (fetchErr) {
            console.error(`[VIDEO] Error fetching logo:`, fetchErr);
            return null;
        }
    } catch (err) {
        console.error(`[VIDEO] Unexpected error in getWatermarkLogo:`, err);
        return null;
    }
}

/**
 * Get video dimensions using ffprobe
 */
async function getVideoDimensions(videoPath: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
        const ffprobe = spawn('ffprobe', [
            '-v', 'error',
            '-select_streams', 'v:0',
            '-show_entries', 'stream=width,height',
            '-of', 'json',
            videoPath
        ]);

        let stdout = '';
        let stderr = '';

        ffprobe.stdout.on('data', (data) => {
            stdout += data.toString();
        });

        ffprobe.stderr.on('data', (data) => {
            stderr += data.toString();
        });

        ffprobe.on('close', (code) => {
            if (code !== 0) {
                reject(new Error(`ffprobe failed with code ${code}: ${stderr}`));
                return;
            }

            try {
                const result = JSON.parse(stdout);
                const stream = result.streams?.[0];
                if (!stream || !stream.width || !stream.height) {
                    reject(new Error('Could not determine video dimensions'));
                    return;
                }
                resolve({ width: stream.width, height: stream.height });
            } catch (err) {
                reject(new Error(`Failed to parse ffprobe output: ${err}`));
            }
        });
    });
}

/**
 * Generate watermark overlay PNG for video with FIXED SIZE
 */
async function generateWatermarkOverlay(
    width: number,
    height: number,
    watermarkLogo: Buffer | null,
    tmpDir: string
): Promise<string | null> {
    if (!watermarkLogo) {
        console.log(`[VIDEO] No watermark logo available`);
        return null;
    }

    try {
        // Calculate watermark size as 25% of the smaller dimension
        const watermarkSize = Math.round(Math.min(width, height) * WATERMARK_LOGO_SIZE_RATIO);
        console.log(`[VIDEO] Creating watermark overlay at ${WATERMARK_LOGO_SIZE_RATIO * 100}% of smaller dimension: ${watermarkSize}px`);
        console.log(`[VIDEO] Video dimensions: ${width}x${height}, watermark size: ${watermarkSize}x${watermarkSize}px`);

        const centerLogo = await sharp(watermarkLogo, { sequentialRead: true })
            .resize(watermarkSize, watermarkSize, {
                fit: 'inside',  // Maintain aspect ratio, fit within size
                withoutEnlargement: false  // Allow enlargement for small videos
            })
            .ensureAlpha(WATERMARK_LOGO_OPACITY)
            .png()
            .toBuffer();

        const overlayPath = path.join(tmpDir, 'watermark-overlay.png');
        fs.writeFileSync(overlayPath, centerLogo);
        console.log(`[VIDEO] Watermark overlay created: ${overlayPath}`);
        return overlayPath;
    } catch (err) {
        console.error(`[VIDEO] Error generating watermark overlay:`, err);
        return null;
    }
}

/**
 * Apply watermark to video using FFmpeg
 */
async function watermarkVideo(
    inputPath: string,
    outputPath: string,
    overlayPath: string | null,
    width: number,
    height: number
): Promise<void> {
    return new Promise((resolve, reject) => {
        const args = [
            '-i', inputPath,
            '-y' // Overwrite output file
        ];

        // Add watermark overlay if available (already 300x300px, no scaling needed)
        if (overlayPath) {
            args.push(
                '-i', overlayPath,
                // Don't scale the watermark - it's already exactly 300x300px
                // Just overlay it in the center
                '-filter_complex', '[0:v][1:v]overlay=(W-w)/2:(H-h)/2',
                '-map', '0:a?', // Map audio if present
                '-c:a', 'copy' // Copy audio stream
            );
        }

        // Video encoding settings
        args.push(
            '-c:v', 'libx264',
            '-crf', '23', // Quality setting (lower = better quality)
            '-preset', 'veryfast', // Encoding speed
            '-movflags', '+faststart', // Enable streaming
            outputPath
        );

        console.log(`[VIDEO] Running FFmpeg with args: ${args.join(' ')}`);

        const ffmpeg = spawn('ffmpeg', args);

        let stderr = '';

        ffmpeg.stderr.on('data', (data) => {
            stderr += data.toString();
            // Log progress periodically
            const progressMatch = stderr.match(/time=(\d+:\d+:\d+\.\d+)/);
            if (progressMatch) {
                console.log(`[VIDEO] Progress: ${progressMatch[1]}`);
            }
        });

        ffmpeg.on('close', (code) => {
            if (code !== 0) {
                console.error(`[VIDEO] FFmpeg stderr: ${stderr}`);
                reject(new Error(`FFmpeg failed with code ${code}`));
                return;
            }
            console.log(`[VIDEO] FFmpeg processing completed successfully`);
            resolve();
        });

        ffmpeg.on('error', (err) => {
            reject(new Error(`Failed to spawn FFmpeg: ${err.message}`));
        });
    });
}

/**
 * Lambda handler for video watermarking
 */
export const handler: S3Handler = async (event: S3Event) => {
    try {
        console.log('='.repeat(60));
        console.log(`[VIDEO] Lambda triggered with ${event.Records.length} S3 events`);
        console.log('='.repeat(60));

        const processingPromises = event.Records.map(async (record) => {
            const sourceBucket = record.s3.bucket.name;
            const sourceKey = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));
            const eventName = record.eventName;
            const eventTime = record.eventTime;

            console.log(`[VIDEO] Processing event: ${eventName} at ${eventTime}`);
            console.log(`[VIDEO] Source: s3://${sourceBucket}/${sourceKey}`);

            // Skip if this file should not be processed
            if (shouldSkipFile(sourceKey, WATERMARK_PREFIX)) {
                return null;
            }

            // Verify it's a video file
            if (!isVideoFile(sourceKey)) {
                console.log(`[VIDEO] Skipping non-video file: ${sourceKey}`);
                return null;
            }

            const watermarkedKey = `${WATERMARK_PREFIX}${sourceKey}`;
            console.log(`[VIDEO] Target: s3://${WATERMARK_BUCKET}/${watermarkedKey}`);

            // Idempotency: skip if output already exists
            const alreadyExists = await objectExists(WATERMARK_BUCKET as string, watermarkedKey);
            if (alreadyExists) {
                console.log(`[VIDEO] Skipping - watermarked version already exists: ${watermarkedKey}`);
                return null;
            }

            const tmpDir = '/tmp';
            const timestamp = Date.now();
            const ext = path.extname(sourceKey);
            const inputVideoPath = path.join(tmpDir, `input-${timestamp}${ext}`);
            const outputVideoPath = path.join(tmpDir, `output-${timestamp}.mp4`);
            let overlayPath: string | null = null;

            try {
                console.log(`[VIDEO] Starting video watermarking for: ${sourceKey}`);

                // Download video from S3
                console.log(`[VIDEO] Downloading video to: ${inputVideoPath}`);
                await getVideoFromS3(sourceBucket, sourceKey, inputVideoPath);
                console.log(`[VIDEO] Video downloaded successfully`);

                // Get video dimensions
                const { width, height } = await getVideoDimensions(inputVideoPath);
                console.log(`[VIDEO] Video dimensions: ${width}x${height}`);

                // Get watermark logo and generate overlay
                const watermarkLogo = await getWatermarkLogo(sourceBucket);
                overlayPath = await generateWatermarkOverlay(width, height, watermarkLogo, tmpDir);

                // Apply watermark using FFmpeg
                console.log(`[VIDEO] Applying watermark...`);
                await watermarkVideo(inputVideoPath, outputVideoPath, overlayPath, width, height);

                // Check if output file exists
                if (!fs.existsSync(outputVideoPath)) {
                    throw new Error(`Output video file was not created: ${outputVideoPath}`);
                }

                const outputStats = fs.statSync(outputVideoPath);
                console.log(`[VIDEO] Output video size: ${outputStats.size} bytes`);

                // Upload watermarked video to S3
                const contentType = getVideoContentTypeFromKey(sourceKey);
                const watermarkedVideoBuffer = fs.readFileSync(outputVideoPath);
                await uploadVideoToS3(WATERMARK_BUCKET as string, watermarkedKey, watermarkedVideoBuffer, contentType);

                console.log(`[VIDEO] ✓ Successfully uploaded watermarked video: ${watermarkedKey}`);

                // Update database with watermarkedUrl immediately
                const watermarkedUrl = `https://${WATERMARK_BUCKET}.s3.${process.env.REGION || 'us-west-2'}.amazonaws.com/${watermarkedKey}`;
                console.log(`[VIDEO] Updating database with watermarkedUrl: ${watermarkedUrl}`);

                try {
                    const dbUpdated = await updateArtworkWatermarkedUrl(sourceKey, watermarkedKey, watermarkedUrl);
                    if (dbUpdated) {
                        console.log(`[VIDEO] ✓ Database updated successfully for ${sourceKey}`);
                    } else {
                        console.warn(`[VIDEO] ⚠ Database update failed or no artwork found for ${sourceKey}`);
                    }
                } catch (dbError) {
                    console.error(`[VIDEO] ✗ Database update error:`, dbError);
                    // Don't fail the whole process if DB update fails
                }

                return { sourceKey, watermarkedKey, type: 'video' };

            } catch (error) {
                console.error(`[VIDEO] ✗ Error processing ${sourceKey}:`, error);
                if (error instanceof Error) {
                    console.error(`[VIDEO] Error message: ${error.message}`);
                    console.error(`[VIDEO] Error stack: ${error.stack}`);
                }
                return null;
            } finally {
                // Clean up temporary files
                const filesToClean = [inputVideoPath, outputVideoPath];
                if (overlayPath) filesToClean.push(overlayPath);

                for (const file of filesToClean) {
                    try {
                        if (fs.existsSync(file)) {
                            fs.unlinkSync(file);
                            console.log(`[VIDEO] Cleaned up: ${file}`);
                        }
                    } catch (err) {
                        console.warn(`[VIDEO] Failed to delete temporary file ${file}:`, err);
                    }
                }
            }
        });

        const results = await Promise.all(processingPromises);
        const successful = results.filter(Boolean);

        console.log('='.repeat(60));
        console.log(`[VIDEO] Completed: ${successful.length} / ${event.Records.length} files processed`);
        if (successful.length > 0) {
            console.log('[VIDEO] Successfully processed:');
            successful.forEach((result: any) => {
                console.log(`  - ${result.sourceKey} -> ${result.watermarkedKey}`);
            });
        }
        console.log('='.repeat(60));
    } catch (error) {
        console.error('[VIDEO] ✗ Batch error:', error);
        if (error instanceof Error) {
            console.error(`[VIDEO] Error message: ${error.message}`);
            console.error(`[VIDEO] Error stack: ${error.stack}`);
        }
        throw error;
    }
};
