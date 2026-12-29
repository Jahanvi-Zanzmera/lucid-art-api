import { S3Event, S3Handler } from 'aws-lambda';
import sharp from 'sharp';
import { objectExists, getImageFromS3, uploadToS3, s3Client } from '../shared/s3-utils';
import {
    WATERMARK_BUCKET,
    WATERMARK_PREFIX,
    WATERMARK_LOGO_KEY,
    WATERMARK_TEXT,
    WATERMARK_LOGO_SIZE_RATIO,
    WATERMARK_LOGO_OPACITY,
    isImageFile,
    getContentTypeFromKey,
    shouldSkipFile
} from '../shared/config';
import { HeadObjectCommand } from '@aws-sdk/client-s3';
import { updateArtworkWatermarkedUrl } from '../shared/database';

// Configure sharp globally for Lambda containers (reused across invocations)
sharp.cache({ memory: 100, files: 0, items: 512 });
sharp.concurrency(2);

// Lambda memory limit check
const memoryLimitMB = parseInt(process.env.AWS_LAMBDA_FUNCTION_MEMORY_SIZE || '1024', 10);
console.log(`[IMAGE] Lambda memory limit: ${memoryLimitMB}MB`);

// Log environment configuration on module load
console.log('='.repeat(60));
console.log('[IMAGE] Lambda environment configuration:');
console.log(`[IMAGE] WATERMARK_BUCKET = ${WATERMARK_BUCKET}`);
console.log(`[IMAGE] WATERMARK_PREFIX = ${WATERMARK_PREFIX}`);
console.log(`[IMAGE] WATERMARK_LOGO_KEY = ${WATERMARK_LOGO_KEY}`);
console.log(`[IMAGE] WATERMARK_TEXT = ${WATERMARK_TEXT}`);
console.log(`[IMAGE] AWS Region = ${process.env.REGION || 'us-west-2'}`);
console.log('='.repeat(60));

// Cache watermark logo across warm invocations to avoid repeated S3 reads
let cachedLogo: Buffer | null = null;
let cachedLogoETag: string | null = null;

/**
 * Get watermark logo from S3 with caching
 */
async function getWatermarkLogo(bucketFallback: string): Promise<Buffer | null> {
    try {
        const bucket = WATERMARK_BUCKET || bucketFallback;
        console.log(`[IMAGE] Attempting to get logo from bucket: ${bucket}, key: ${WATERMARK_LOGO_KEY}`);

        // Check if logo exists and get its ETag
        let currentETag: string | null = null;
        try {
            const headCommand = new HeadObjectCommand({ Bucket: bucket as string, Key: WATERMARK_LOGO_KEY });
            const headResponse = await s3Client.send(headCommand);
            currentETag = headResponse.ETag || null;
            console.log(`[IMAGE] Logo found with ETag: ${currentETag}`);
        } catch (err) {
            console.warn(`[IMAGE] Logo not found at ${bucket}/${WATERMARK_LOGO_KEY}; proceeding with text-only overlay.`);
            cachedLogo = null;
            cachedLogoETag = null;
            return null;
        }

        // If we have a cached logo and ETag matches, return cached version
        if (cachedLogo && cachedLogoETag === currentETag) {
            console.log(`[IMAGE] Using cached logo with matching ETag`);
            return cachedLogo;
        }

        // Logo has changed or doesn't exist in cache, fetch new version
        try {
            console.log(`[IMAGE] Fetching logo from S3: ${bucket}/${WATERMARK_LOGO_KEY}`);
            cachedLogo = await getImageFromS3(bucket as string, WATERMARK_LOGO_KEY);
            cachedLogoETag = currentETag;
            console.log(`[IMAGE] Logo fetched successfully, size: ${cachedLogo.length} bytes`);
            return cachedLogo;
        } catch (fetchErr) {
            console.error(`[IMAGE] Error fetching logo:`, fetchErr);
            return null;
        }
    } catch (err) {
        console.error(`[IMAGE] Unexpected error in getWatermarkLogo:`, err);
        return null;
    }
}

/**
 * Apply watermark to image
 */
async function applyWatermark(imageBuffer: Buffer, watermarkBuffer: Buffer | null, contentType: string): Promise<Buffer> {
    try {
        console.log(`[IMAGE] Starting watermark application process`);

        const pipeline = sharp(imageBuffer, {
            failOn: 'none',
            limitInputPixels: 268402689,
            sequentialRead: true,
        });

        console.log(`[IMAGE] Getting image metadata`);
        const metadata = await pipeline.metadata();
        const width = metadata.width || 1000;
        const height = metadata.height || 1000;
        const format = metadata.format;

        console.log(`[IMAGE] Image dimensions: ${width}x${height}, format: ${format}`);

        // Prepare composites array for watermarks
        const composites: sharp.OverlayOptions[] = [];

        // Apply center logo watermark with PERCENTAGE-BASED SIZE
        if (watermarkBuffer) {
            try {
                // Calculate watermark size as 25% of the smaller dimension
                const watermarkSize = Math.round(Math.min(width, height) * WATERMARK_LOGO_SIZE_RATIO);
                console.log(`[IMAGE] Processing logo watermark at ${WATERMARK_LOGO_SIZE_RATIO * 100}% of smaller dimension: ${watermarkSize}px`);
                console.log(`[IMAGE] Image dimensions: ${width}x${height}, watermark size: ${watermarkSize}x${watermarkSize}px`);

                // Resize watermark to calculated size
                const centerLogo = await sharp(watermarkBuffer, { sequentialRead: true })
                    .resize(watermarkSize, watermarkSize, {
                        fit: 'inside',  // Maintain aspect ratio, fit within size
                        withoutEnlargement: false  // Allow enlargement for small images
                    })
                    .ensureAlpha(WATERMARK_LOGO_OPACITY)
                    .toBuffer();

                console.log(`[IMAGE] Logo processed successfully, size: ${centerLogo.length} bytes`);
                composites.push({ input: centerLogo, gravity: 'center' });
            } catch (logoError) {
                console.error(`[IMAGE] Error processing logo:`, logoError);
            }
        } else {
            console.warn(`[IMAGE] No watermark logo provided - skipping logo watermarks`);
        }

        // Apply watermarks
        console.log(`[IMAGE] Applying ${composites.length} watermark layers`);
        let out = pipeline.composite(composites);

        // Set output format
        console.log(`[IMAGE] Setting output format`);
        const outFormat = (contentType || format || 'jpeg').toLowerCase();
        if (outFormat.includes('png')) {
            out = out.png({ compressionLevel: 6 });
        } else if (outFormat.includes('webp')) {
            out = out.webp({ quality: 90 });
        } else if (outFormat.includes('gif')) {
            out = out.gif();
        } else {
            out = out.jpeg({ quality: 90 });
        }

        // Generate output buffer
        console.log(`[IMAGE] Generating output buffer`);
        const outputBuffer = await out.toBuffer();
        console.log(`[IMAGE] Output buffer generated successfully, size: ${outputBuffer.length} bytes`);
        return outputBuffer;

    } catch (error) {
        console.error(`[IMAGE] Error in applyWatermark:`, error);
        // Return the original image if watermarking fails
        return imageBuffer;
    }
}

/**
 * Lambda handler for image watermarking
 */
export const handler: S3Handler = async (event: S3Event) => {
    try {
        console.log('='.repeat(60));
        console.log(`[IMAGE] Lambda triggered with ${event.Records.length} S3 events`);
        console.log('='.repeat(60));

        const processingPromises = event.Records.map(async (record) => {
            const sourceBucket = record.s3.bucket.name;
            const sourceKey = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));
            const eventName = record.eventName;
            const eventTime = record.eventTime;

            console.log(`[IMAGE] Processing event: ${eventName} at ${eventTime}`);
            console.log(`[IMAGE] Source: s3://${sourceBucket}/${sourceKey}`);

            // Skip if this file should not be processed
            if (shouldSkipFile(sourceKey, WATERMARK_PREFIX)) {
                return null;
            }

            // Verify it's an image file
            if (!isImageFile(sourceKey)) {
                console.log(`[IMAGE] Skipping non-image file: ${sourceKey}`);
                return null;
            }

            const watermarkedKey = `${WATERMARK_PREFIX}${sourceKey}`;
            console.log(`[IMAGE] Target: s3://${WATERMARK_BUCKET}/${watermarkedKey}`);

            // Idempotency: skip if output already exists
            const alreadyExists = await objectExists(WATERMARK_BUCKET as string, watermarkedKey);
            if (alreadyExists) {
                console.log(`[IMAGE] Skipping - watermarked version already exists: ${watermarkedKey}`);
                return null;
            }

            try {
                console.log(`[IMAGE] Starting image watermarking for: ${sourceKey}`);

                const [sourceImage, watermarkLogo] = await Promise.all([
                    getImageFromS3(sourceBucket, sourceKey),
                    getWatermarkLogo(sourceBucket),
                ]);

                console.log(`[IMAGE] Source image size: ${sourceImage.length} bytes`);
                console.log(`[IMAGE] Watermark logo: ${watermarkLogo ? `${watermarkLogo.length} bytes` : 'NOT FOUND (text-only mode)'}`);

                const contentType = getContentTypeFromKey(sourceKey);
                console.log(`[IMAGE] Content type: ${contentType}`);

                const watermarkedImage = await applyWatermark(sourceImage, watermarkLogo, contentType);

                console.log(`[IMAGE] Watermarked image size: ${watermarkedImage.length} bytes`);

                await uploadToS3(
                    WATERMARK_BUCKET as string,
                    watermarkedKey,
                    watermarkedImage,
                    contentType
                );

                console.log(`[IMAGE] ✓ Successfully uploaded watermarked image: ${watermarkedKey}`);

                // Update database with watermarkedUrl immediately
                const watermarkedUrl = `https://${WATERMARK_BUCKET}.s3.${process.env.REGION || 'us-west-2'}.amazonaws.com/${watermarkedKey}`;
                console.log(`[IMAGE] Updating database with watermarkedUrl: ${watermarkedUrl}`);

                try {
                    const dbUpdated = await updateArtworkWatermarkedUrl(sourceKey, watermarkedKey, watermarkedUrl);
                    if (dbUpdated) {
                        console.log(`[IMAGE] ✓ Database updated successfully for ${sourceKey}`);
                    } else {
                        console.warn(`[IMAGE] ⚠ Database update failed or no artwork found for ${sourceKey}`);
                    }
                } catch (dbError) {
                    console.error(`[IMAGE] ✗ Database update error:`, dbError);
                    // Don't fail the whole process if DB update fails
                }

                return { sourceKey, watermarkedKey, type: 'image' };
            } catch (error) {
                console.error(`[IMAGE] ✗ Error processing ${sourceKey}:`, error);
                if (error instanceof Error) {
                    console.error(`[IMAGE] Error message: ${error.message}`);
                    console.error(`[IMAGE] Error stack: ${error.stack}`);
                }
                return null;
            }
        });

        const results = await Promise.all(processingPromises);
        const successful = results.filter(Boolean);

        console.log('='.repeat(60));
        console.log(`[IMAGE] Completed: ${successful.length} / ${event.Records.length} files processed`);
        if (successful.length > 0) {
            console.log('[IMAGE] Successfully processed:');
            successful.forEach((result: any) => {
                console.log(`  - ${result.sourceKey} -> ${result.watermarkedKey}`);
            });
        }
        console.log('='.repeat(60));
    } catch (error) {
        console.error('[IMAGE] ✗ Batch error:', error);
        if (error instanceof Error) {
            console.error(`[IMAGE] Error message: ${error.message}`);
            console.error(`[IMAGE] Error stack: ${error.stack}`);
        }
        throw error;
    }
};
