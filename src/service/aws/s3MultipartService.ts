/**
 * S3 Multipart Upload Service using AWS SDK v3
 * 
 * This service handles multipart uploads to S3 using AWS SDK v3.
 * It's designed to work with Uppy's @uppy/aws-s3-multipart plugin.
 * 
 * Key features:
 * - Initialize multipart upload
 * - Generate presigned URLs for parts (batch support)
 * - Complete multipart upload
 * - Abort multipart upload
 * - No file data buffering - only generates presigned URLs
 */

import { S3Client, CreateMultipartUploadCommand, CompleteMultipartUploadCommand, AbortMultipartUploadCommand, CompletedPart } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { UploadPartCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';
import path from 'path';

// Environment variable helpers
function getTrimmedEnv(name: string): string | undefined {
    const v = process.env[name];
    return v ? v.trim() : undefined;
}

function sanitizeMetadataValue(value: string): string {
    // S3 user metadata must be US-ASCII. Remove any non-ASCII characters and control chars.
    return value.replace(/[^\x20-\x7E]/g, '').slice(0, 255);
}

// Cached S3 client
let cachedS3Client: S3Client | null = null;

/**
 * Create or get cached S3 client using AWS SDK v3
 */
function getS3Client(): S3Client {
    // Always use REGION env var - it must be set to us-west-2
    // In Vercel, if REGION is not set, default to us-west-2 to prevent us-east-1 fallback
    let envRegion = getTrimmedEnv('REGION') || getTrimmedEnv('AWS_REGION');
    if (!envRegion) {
        console.warn('⚠️ REGION environment variable not set, defaulting to us-west-2');
        console.warn('   Please set REGION=us-west-2 in your Vercel environment variables');
        envRegion = 'us-west-2';
    }

    // CRITICAL: Always force us-west-2 regardless of what env var says
    // This prevents any accidental misconfiguration
    if (envRegion !== 'us-west-2') {
        console.warn(`⚠️ REGION is set to '${envRegion}' but forcing to 'us-west-2'`);
        envRegion = 'us-west-2';
    }

    // Clear cache if region doesn't match (shouldn't happen, but safety check)
    // This ensures we always use the correct region
    if (cachedS3Client && cachedS3Client.config.region !== envRegion) {
        console.warn(`🔄 Clearing cached S3 client (v3) - region mismatch. Expected: ${envRegion}, Got: ${cachedS3Client.config.region}`);
        cachedS3Client = null;
    }

    const accessKeyId = getTrimmedEnv('AWS__ACCESS__KEY');
    const secretAccessKey = getTrimmedEnv('AWS__SECRET__KEY');

    if (!accessKeyId || !secretAccessKey) {
        throw new Error('AWS credentials not configured. Please set AWS__ACCESS__KEY and AWS__SECRET__KEY.');
    }

    if (process.env.NODE_ENV === 'development') {
        console.log(`🔍 S3 Client Configuration - Region: ${envRegion}, Bucket: ${getTrimmedEnv('BUCKET_NAME')}`);
    }

    // Remove any whitespace characters that could corrupt signatures
    const cleanAccessKeyId = accessKeyId.replace(/\s/g, '');
    const cleanSecretAccessKey = secretAccessKey.replace(/\s/g, '');

    cachedS3Client = new S3Client({
        region: envRegion,
        credentials: {
            accessKeyId: cleanAccessKeyId,
            secretAccessKey: cleanSecretAccessKey,
        },
        // Force virtual-hosted-style URLs (bucket-name.s3.region.amazonaws.com)
        // This ensures presigned URLs use the correct format for CORS
        forcePathStyle: false,
        // Explicitly configure endpoint to ensure correct URL format
        // This prevents issues with presigned URL generation
        endpoint: undefined, // Let SDK determine endpoint based on region
        // Note: HTTP/2 and keepalive are handled automatically by AWS SDK v3
        // The SDK uses the native fetch API or Node.js http/https with keepalive enabled by default
    });

    // Log configuration for debugging
    console.log(`✅ S3 Client initialized - Region: ${envRegion}, ForcePathStyle: false`);

    return cachedS3Client;
}

/**
 * Get bucket name from environment
 */
function getBucketName(): string {
    const bucketName = getTrimmedEnv('BUCKET_NAME');
    if (!bucketName) {
        throw new Error('BUCKET_NAME environment variable is not set');
    }
    return bucketName;
}

/**
 * Initialize a multipart upload
 * 
 * @param options - Multipart upload initialization options
 * @returns Upload ID and key
 */
export async function initializeMultipartUpload(options: {
    filename: string;
    contentType: string;
    folder?: string;
    metadata?: Record<string, string>;
}): Promise<{ uploadId: string; key: string }> {
    const { filename, contentType, folder = 'artworks', metadata = {} } = options;

    // Validate content type
    const isImage = contentType.startsWith('image/');
    const isVideo = contentType.startsWith('video/');

    if (!isImage && !isVideo) {
        throw new Error('Only image and video files are allowed');
    }

    // Generate unique key
    const fileExtension = path.extname(filename);
    const uniqueId = randomUUID();
    const key = `${folder}/${uniqueId}${fileExtension}`;

    // Prepare metadata (must be ASCII-safe)
    const sanitizedMetadata: Record<string, string> = {};
    Object.entries(metadata).forEach(([k, v]) => {
        sanitizedMetadata[k] = sanitizeMetadataValue(String(v));
    });

    try {
        const s3Client = getS3Client();
        const bucketName = getBucketName();

        const command = new CreateMultipartUploadCommand({
            Bucket: bucketName,
            Key: key,
            ContentType: contentType,
            Metadata: sanitizedMetadata,
            ServerSideEncryption: 'AES256',
            CacheControl: 'max-age=31536000', // 1 year cache
        });

        const response = await s3Client.send(command);

        if (!response.UploadId) {
            throw new Error('Failed to initialize multipart upload: No upload ID returned');
        }

        return {
            uploadId: response.UploadId,
            key: key,
        };
    } catch (error) {
        console.error('Error initializing multipart upload:', error);
        throw new Error(`Failed to initialize multipart upload: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Generate presigned URL for a single part
 * 
 * @param key - S3 object key
 * @param uploadId - Multipart upload ID
 * @param partNumber - Part number (1-indexed)
 * @param expiresIn - URL expiration time in seconds (default: 3600)
 * @returns Presigned URL for the part
 */
export async function generatePartPresignedUrl(
    key: string,
    uploadId: string,
    partNumber: number,
    expiresIn: number = 3600
): Promise<string> {
    try {
        const s3Client = getS3Client();
        const bucketName = getBucketName();

        // Validate inputs
        if (!key || typeof key !== 'string' || key.trim() === '') {
            throw new Error(`Invalid key provided: ${key}`);
        }
        if (!uploadId || typeof uploadId !== 'string' || uploadId.trim() === '') {
            throw new Error(`Invalid uploadId provided: ${uploadId}`);
        }
        if (!partNumber || partNumber < 1) {
            throw new Error(`Invalid partNumber provided: ${partNumber}`);
        }

        console.log(`🔍 Generating presigned URL - Bucket: ${bucketName}, Key: ${key}, Part: ${partNumber}, UploadId: ${uploadId.substring(0, 20)}...`);

        const command = new UploadPartCommand({
            Bucket: bucketName,
            Key: key,
            UploadId: uploadId,
            PartNumber: partNumber,
        });

        // Generate presigned URL
        // Note: getSignedUrl should automatically use virtual-hosted-style URLs
        // when forcePathStyle is false (which is the default)
        const url = await getSignedUrl(s3Client, command, {
            expiresIn,
        });

        // Debug: Log the generated URL format
        console.log(`🔍 Generated presigned URL for part ${partNumber}:`, url);

        // Always use REGION env var (not client config region) to ensure consistency
        // Force us-west-2 to prevent any wrong regions
        let requiredRegion = getTrimmedEnv('REGION') || getTrimmedEnv('AWS_REGION') || 'us-west-2';
        if (requiredRegion !== 'us-west-2') {
            console.warn(`⚠️ REGION is '${requiredRegion}', forcing to us-west-2`);
            requiredRegion = 'us-west-2';
        }

        console.log(`🔍 Bucket: ${bucketName}, Required Region: ${requiredRegion}, Client Region: ${s3Client.config.region}, Key: ${key}`);

        // Fix URL if it has wrong region
        let finalUrl = url;

        // CRITICAL: Always fix us-east-1 to us-west-2 (common issue in Vercel)
        // This must happen before any other checks
        if (finalUrl.includes('us-east-1')) {
            console.warn(`⚠️ Detected us-east-1 in presigned URL for part ${partNumber}, fixing to us-west-2...`);
            console.warn(`   Original URL: ${finalUrl}`);
            finalUrl = finalUrl.replace(/us-east-1/g, 'us-west-2');
            console.log(`   Fixed URL: ${finalUrl}`);
        }

        const correctRegionalPattern = `${bucketName}.s3.${requiredRegion}.amazonaws.com`;

        // Check if URL has wrong region (any region that's not us-west-2)
        const wrongRegionPattern = new RegExp(`${bucketName}\\.s3\\.(?!${requiredRegion.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\w+-\\w+-\\d+\\.amazonaws\\.com`);
        const hasWrongRegion = wrongRegionPattern.test(finalUrl) ||
            (finalUrl.includes(`${bucketName}.s3.`) && !finalUrl.includes(correctRegionalPattern));

        // Check for global endpoint
        const isGlobalEndpoint = finalUrl.includes('s3.amazonaws.com') && !finalUrl.includes(`${bucketName}.s3.`);

        // Check for path-style URLs
        const isPathStyle = /https:\/\/s3\.[^/]+\.amazonaws\.com\/[^/?]+/.test(finalUrl);

        if (hasWrongRegion || isGlobalEndpoint || isPathStyle) {
            console.warn(`⚠️ Presigned URL for part ${partNumber} has wrong endpoint, fixing...`);
            console.warn(`   Original URL: ${finalUrl}`);
            console.warn(`   Required Region: ${requiredRegion}`);

            // Extract query string if any
            const urlObj = new URL(finalUrl);
            const queryString = urlObj.search;
            const pathAfterBucket = urlObj.pathname.replace(/^\/[^/]+/, ''); // Remove bucket name from path if present

            // Convert to correct virtual-hosted-style URL
            finalUrl = `https://${correctRegionalPattern}${pathAfterBucket}${queryString}`;

            console.log(`   Fixed URL: ${finalUrl}`);
        }

        // Validate final URL format
        const isCorrect = finalUrl.includes(correctRegionalPattern);
        if (!isCorrect) {
            console.error(`❌ Failed to fix presigned URL for part ${partNumber}:`, finalUrl);
            console.error(`   Expected format: https://${correctRegionalPattern}/...`);
            throw new Error(`Invalid presigned URL format. Must use regional endpoint: https://${correctRegionalPattern}/`);
        }

        const hasKey = finalUrl.includes(key.split('/').pop() || '') || finalUrl.includes(encodeURIComponent(key));
        if (!hasKey) {
            console.warn(`⚠️ Presigned URL may be missing key path: ${finalUrl}`);
        }

        return finalUrl;
    } catch (error) {
        console.error(`Error generating presigned URL for part ${partNumber}:`, error);
        throw new Error(`Failed to generate presigned URL for part ${partNumber}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Generate presigned URLs for multiple parts in parallel (OPTIMIZATION)
 * 
 * This function generates all presigned URLs in one backend request,
 * avoiding sequential URL generation bottleneck.
 * 
 * @param key - S3 object key
 * @param uploadId - Multipart upload ID
 * @param partNumbers - Array of part numbers (1-indexed)
 * @param expiresIn - URL expiration time in seconds (default: 3600)
 * @returns Array of presigned URLs with part numbers
 */
export async function generatePartPresignedUrlsBatch(
    key: string,
    uploadId: string,
    partNumbers: number[],
    expiresIn: number = 3600
): Promise<Array<{ partNumber: number; url: string }>> {
    try {
        // Generate all URLs in parallel for better performance
        const urlPromises = partNumbers.map(async (partNumber) => {
            const url = await generatePartPresignedUrl(key, uploadId, partNumber, expiresIn);
            return { partNumber, url };
        });

        const partUrls = await Promise.all(urlPromises);

        return partUrls;
    } catch (error) {
        console.error('Error generating batch presigned URLs:', error);
        throw new Error(`Failed to generate batch presigned URLs: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Complete a multipart upload
 * 
 * @param key - S3 object key
 * @param uploadId - Multipart upload ID
 * @param parts - Array of completed parts with ETags and part numbers
 * @returns Completed upload result with key and URL
 */
export async function completeMultipartUpload(options: {
    key: string;
    uploadId: string;
    parts: Array<{ ETag: string; PartNumber: number }>;
}): Promise<{ key: string; url: string }> {
    const { key, uploadId, parts } = options;

    try {
        const s3Client = getS3Client();
        const bucketName = getBucketName();

        // Sort parts by part number (required by S3)
        const sortedParts = [...parts].sort((a, b) => a.PartNumber - b.PartNumber);

        // Convert to CompletedPart format
        const completedParts: CompletedPart[] = sortedParts.map((part) => ({
            ETag: part.ETag,
            PartNumber: part.PartNumber,
        }));

        const command = new CompleteMultipartUploadCommand({
            Bucket: bucketName,
            Key: key,
            UploadId: uploadId,
            MultipartUpload: {
                Parts: completedParts,
            },
        });

        const response = await s3Client.send(command);

        if (!response.Location) {
            throw new Error('Failed to complete multipart upload: No location returned');
        }

        // Fix URL if it has wrong region (us-east-1 -> us-west-2)
        let finalUrl = response.Location;
        const requiredRegion = getTrimmedEnv('REGION') || getTrimmedEnv('AWS_REGION') || 'us-west-2';
        const correctRegionalPattern = `${bucketName}.s3.${requiredRegion}.amazonaws.com`;

        // CRITICAL: Always fix us-east-1 to us-west-2
        if (finalUrl.includes('us-east-1')) {
            console.warn('⚠️ Detected us-east-1 in completeMultipartUpload Location, fixing to us-west-2...');
            console.warn(`   Original URL: ${finalUrl}`);
            finalUrl = finalUrl.replace(/us-east-1/g, 'us-west-2');
            console.log(`   Fixed URL: ${finalUrl}`);
        }

        // Also fix if it's not using the correct regional pattern
        if (!finalUrl.includes(correctRegionalPattern)) {
            // Extract key from URL
            const urlObj = new URL(finalUrl);
            const keyFromPath = urlObj.pathname.replace(/^\//, '');

            // Reconstruct with correct region
            finalUrl = `https://${correctRegionalPattern}/${keyFromPath}`;
            console.log(`   Reconstructed URL with correct region: ${finalUrl}`);
        }

        return {
            key: key,
            url: finalUrl,
        };
    } catch (error) {
        console.error('Error completing multipart upload:', error);
        throw new Error(`Failed to complete multipart upload: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Abort a multipart upload
 * 
 * This cleans up any uploaded parts that weren't completed.
 * 
 * @param key - S3 object key
 * @param uploadId - Multipart upload ID
 */
export async function abortMultipartUpload(
    key: string,
    uploadId: string
): Promise<void> {
    try {
        const s3Client = getS3Client();
        const bucketName = getBucketName();

        const command = new AbortMultipartUploadCommand({
            Bucket: bucketName,
            Key: key,
            UploadId: uploadId,
        });

        await s3Client.send(command);
    } catch (error) {
        console.error('Error aborting multipart upload:', error);
        // Don't throw - abort is best effort
        // Log the error but don't fail the request
    }
}

