import AWS from 'aws-sdk';
import { randomUUID } from 'crypto';
import path from 'path';
import type { Express } from 'express';
import {
    UploadFileParams,
    UploadResult,
    FileMetadata,
    PresignedUrlOptions,
    DeleteFileOptions,
    PresignedUploadUrlOptions,
    PresignedUploadUrlResult,
    MultipartUploadInitOptions,
    MultipartUploadInitResult,
    CompleteMultipartUploadOptions
} from './types';
import { ArtworkAsset, AssetTechnicalMetadata } from '../../interface/artwork.interface';

// Watermark configuration
const WATERMARK_PREFIX = process.env.WATERMARK_PREFIX || 'watermarked/';
const WATERMARK_LAMBDA_NAME = process.env.WATERMARK_LAMBDA_NAME || 'lucid-art-watermark-dev-watermarkImage';

// Cached Lambda client
let cachedLambdaClient: AWS.Lambda | null = null;

type MulterFile = Express.Multer.File;
/**
 * Get or create Lambda client
 */
function getLambdaClient(): AWS.Lambda {
    if (cachedLambdaClient) {
        return cachedLambdaClient;
    }

    const accessKeyId = getTrimmedEnv('AWS__ACCESS__KEY');
    const secretAccessKey = getTrimmedEnv('AWS__SECRET__KEY');
    const region = getTrimmedEnv('REGION') || 'us-west-2';

    if (!accessKeyId || !secretAccessKey) {
        throw new Error('AWS credentials not configured for Lambda invocation');
    }

    cachedLambdaClient = new AWS.Lambda({
        accessKeyId: accessKeyId.replace(/\s/g, ''),
        secretAccessKey: secretAccessKey.replace(/\s/g, ''),
        region,
    });

    return cachedLambdaClient;
}

/**
 * Invoke the watermark Lambda function for specific S3 keys
 * This triggers watermarking only for the specified files (artwork assets)
 * @param keys Array of S3 keys to watermark
 * @param bucketName Optional bucket name (defaults to BUCKET_NAME env var)
 * @param waitForResult If true, waits for Lambda to complete (synchronous). Default: false (async)
 * @returns Promise that resolves when Lambda is invoked (or completes if waitForResult=true)
 */
export async function invokeWatermarkLambda(keys: string[], bucketName?: string, waitForResult: boolean = false): Promise<{ success: boolean; error?: string; result?: any }> {
    if (!keys || keys.length === 0) {
        console.log('[WATERMARK] No keys provided, skipping Lambda invocation');
        return { success: true };
    }

    const bucket = bucketName || getTrimmedEnv('BUCKET_NAME');
    if (!bucket) {
        const error = 'BUCKET_NAME environment variable is not set';
        console.error(`[WATERMARK] ✗ ${error}`);
        return { success: false, error };
    }

    // Filter out keys that are already watermarked or in assets folder
    const keysToWatermark = keys.filter(key => {
        if (key.startsWith(WATERMARK_PREFIX)) {
            console.log(`[WATERMARK] Skipping already watermarked key: ${key}`);
            return false;
        }
        if (key.startsWith('assets/')) {
            console.log(`[WATERMARK] Skipping assets folder key: ${key}`);
            return false;
        }
        return true;
    });

    if (keysToWatermark.length === 0) {
        console.log('[WATERMARK] No valid keys to watermark after filtering');
        return { success: true };
    }

    console.log(`[WATERMARK] Invoking Lambda for ${keysToWatermark.length} keys:`);
    keysToWatermark.forEach(key => console.log(`  - ${key}`));

    // Create S3 event payload that mimics an actual S3 trigger
    // This allows us to reuse the same Lambda handler
    const s3Event = {
        Records: keysToWatermark.map(key => ({
            eventVersion: '2.1',
            eventSource: 'aws:s3',
            awsRegion: getTrimmedEnv('REGION') || 'us-west-2',
            eventTime: new Date().toISOString(),
            eventName: 'ObjectCreated:Put',
            s3: {
                s3SchemaVersion: '1.0',
                bucket: {
                    name: bucket,
                    arn: `arn:aws:s3:::${bucket}`,
                },
                object: {
                    key: encodeURIComponent(key).replace(/%20/g, '+'),
                    size: 0, // Size is not needed for watermarking
                },
            },
        })),
    };

    try {
        const lambdaName = WATERMARK_LAMBDA_NAME;
        console.log(`[WATERMARK] Lambda function name: ${lambdaName}`);
        console.log(`[WATERMARK] Invocation type: ${waitForResult ? 'RequestResponse (sync)' : 'Event (async)'}`);

        const lambda = getLambdaClient();

        const params: AWS.Lambda.InvocationRequest = {
            FunctionName: lambdaName,
            // Use RequestResponse for sync (wait for result), Event for async
            InvocationType: waitForResult ? 'RequestResponse' : 'Event',
            Payload: JSON.stringify(s3Event),
        };

        console.log(`[WATERMARK] Invoking Lambda: ${lambdaName}`);
        console.log(`[WATERMARK] Payload keys: ${keysToWatermark.join(', ')}`);

        const result = await lambda.invoke(params).promise();

        console.log(`[WATERMARK] Lambda response status: ${result.StatusCode}`);

        if (result.FunctionError) {
            console.error(`[WATERMARK] ✗ Lambda function error: ${result.FunctionError}`);
            const payload = result.Payload ? JSON.parse(result.Payload.toString()) : null;
            console.error(`[WATERMARK] Error payload:`, payload);
            return { success: false, error: result.FunctionError, result: payload };
        }

        // For async invocation, StatusCode 202 means accepted
        // For sync invocation, StatusCode 200 means success
        if (result.StatusCode === 202) {
            console.log(`[WATERMARK] ✓ Lambda invoked successfully (async). Watermarking will happen in background.`);
            return { success: true };
        } else if (result.StatusCode === 200) {
            const payload = result.Payload ? JSON.parse(result.Payload.toString()) : null;
            console.log(`[WATERMARK] ✓ Lambda completed successfully (sync).`);
            if (payload) {
                console.log(`[WATERMARK] Result:`, JSON.stringify(payload, null, 2));
            }
            return { success: true, result: payload };
        } else {
            console.log(`[WATERMARK] Lambda invocation returned unexpected status: ${result.StatusCode}`);
            return { success: false, error: `Unexpected status code: ${result.StatusCode}` };
        }
    } catch (error: any) {
        console.error('[WATERMARK] ✗ Failed to invoke Lambda:', error);
        console.error('[WATERMARK] Error name:', error.name);
        console.error('[WATERMARK] Error message:', error.message);
        console.error('[WATERMARK] Error code:', error.code);

        // Check for specific error types
        if (error.code === 'ResourceNotFoundException') {
            console.error(`[WATERMARK] ✗ Lambda function "${WATERMARK_LAMBDA_NAME}" not found. Please deploy the Lambda function.`);
        } else if (error.code === 'AccessDeniedException') {
            console.error(`[WATERMARK] ✗ Access denied. The AWS credentials don't have permission to invoke Lambda.`);
            console.error(`[WATERMARK] Add this IAM permission: lambda:InvokeFunction on arn:aws:lambda:*:*:function:${WATERMARK_LAMBDA_NAME}`);
        }

        return { success: false, error: error.message || 'Unknown error' };
    }
}

/**
 * Test the watermark Lambda invocation (for debugging)
 * This invokes the Lambda synchronously and returns the result
 * @param key Single S3 key to test watermarking
 * @returns Result of the Lambda invocation
 */
export async function testWatermarkLambda(key: string): Promise<{ success: boolean; error?: string; result?: any }> {
    console.log(`[WATERMARK TEST] Testing Lambda invocation for key: ${key}`);
    return invokeWatermarkLambda([key], undefined, true); // waitForResult = true
}

/**
 * Extract technical metadata from an image buffer
 * This extracts basic info like dimensions from the file header without needing sharp
 * For more detailed metadata (DPI, color space), use extractDetailedImageMetadata with sharp
 * @param buffer The image file buffer
 * @param mimeType The MIME type of the image
 * @returns Technical metadata object
 */
export function extractBasicImageMetadata(buffer: Buffer, mimeType: string): AssetTechnicalMetadata {
    const metadata: AssetTechnicalMetadata = {
        format: mimeType.split('/')[1]?.toUpperCase() || 'UNKNOWN',
    };

    try {
        // Extract dimensions from common image formats by reading file headers
        if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
            const jpegInfo = extractJpegInfo(buffer);
            if (jpegInfo) {
                metadata.width = jpegInfo.width;
                metadata.height = jpegInfo.height;
                metadata.dpi = jpegInfo.dpi;
                metadata.colorSpace = jpegInfo.colorSpace;
            }
        } else if (mimeType === 'image/png') {
            const pngInfo = extractPngInfo(buffer);
            if (pngInfo) {
                metadata.width = pngInfo.width;
                metadata.height = pngInfo.height;
                metadata.dpi = pngInfo.dpi;
                metadata.hasAlpha = pngInfo.hasAlpha;
                metadata.colorSpace = pngInfo.colorSpace;
            }
        } else if (mimeType === 'image/webp') {
            const webpInfo = extractWebpInfo(buffer);
            if (webpInfo) {
                metadata.width = webpInfo.width;
                metadata.height = webpInfo.height;
            }
        } else if (mimeType === 'image/gif') {
            const gifInfo = extractGifInfo(buffer);
            if (gifInfo) {
                metadata.width = gifInfo.width;
                metadata.height = gifInfo.height;
            }
        }
    } catch (error) {
        console.error('Error extracting image metadata:', error);
    }

    return metadata;
}

/**
 * Extract JPEG image info from buffer header
 */
function extractJpegInfo(buffer: Buffer): { width: number; height: number; dpi?: number; colorSpace?: string } | null {
    try {
        // JPEG starts with FF D8
        if (buffer[0] !== 0xFF || buffer[1] !== 0xD8) return null;

        let offset = 2;
        let width = 0;
        let height = 0;
        let dpi: number | undefined;
        let colorSpace: string | undefined;

        while (offset < buffer.length - 1) {
            if (buffer[offset] !== 0xFF) {
                offset++;
                continue;
            }

            const marker = buffer[offset + 1];

            // SOF markers (Start Of Frame) - contain dimensions
            if ((marker >= 0xC0 && marker <= 0xC3) || (marker >= 0xC5 && marker <= 0xC7) ||
                (marker >= 0xC9 && marker <= 0xCB) || (marker >= 0xCD && marker <= 0xCF)) {
                if (offset + 9 < buffer.length) {
                    height = buffer.readUInt16BE(offset + 5);
                    width = buffer.readUInt16BE(offset + 7);
                    const components = buffer[offset + 9];
                    colorSpace = components === 1 ? 'Grayscale' : components === 3 ? 'RGB' : components === 4 ? 'CMYK' : 'RGB';
                }
            }

            // APP0 (JFIF) - contains DPI info
            if (marker === 0xE0) {
                const length = buffer.readUInt16BE(offset + 2);
                if (offset + 14 < buffer.length) {
                    const units = buffer[offset + 11];
                    const xDensity = buffer.readUInt16BE(offset + 12);
                    // units: 0 = no units, 1 = pixels per inch, 2 = pixels per cm
                    if (units === 1) {
                        dpi = xDensity;
                    } else if (units === 2) {
                        dpi = Math.round(xDensity * 2.54); // Convert cm to inch
                    }
                }
                offset += 2 + length;
                continue;
            }

            // End of image
            if (marker === 0xD9) break;

            // Skip to next marker
            if (offset + 3 < buffer.length) {
                const length = buffer.readUInt16BE(offset + 2);
                offset += 2 + length;
            } else {
                break;
            }
        }

        if (width > 0 && height > 0) {
            return { width, height, dpi, colorSpace };
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Extract PNG image info from buffer header
 */
function extractPngInfo(buffer: Buffer): { width: number; height: number; dpi?: number; hasAlpha?: boolean; colorSpace?: string } | null {
    try {
        // PNG signature: 89 50 4E 47 0D 0A 1A 0A
        if (buffer[0] !== 0x89 || buffer[1] !== 0x50 || buffer[2] !== 0x4E || buffer[3] !== 0x47) return null;

        // IHDR chunk starts at offset 8
        const width = buffer.readUInt32BE(16);
        const height = buffer.readUInt32BE(20);
        const colorType = buffer[25];

        // Color type: 0=grayscale, 2=RGB, 3=indexed, 4=grayscale+alpha, 6=RGBA
        const hasAlpha = colorType === 4 || colorType === 6;
        let colorSpace = 'RGB';
        if (colorType === 0 || colorType === 4) colorSpace = 'Grayscale';
        else if (colorType === 3) colorSpace = 'Indexed';

        // Look for pHYs chunk for DPI
        let dpi: number | undefined;
        let offset = 8;
        while (offset < buffer.length - 12) {
            const chunkLength = buffer.readUInt32BE(offset);
            const chunkType = buffer.toString('ascii', offset + 4, offset + 8);

            if (chunkType === 'pHYs' && offset + 12 + 9 <= buffer.length) {
                const xPixelsPerUnit = buffer.readUInt32BE(offset + 8);
                const unit = buffer[offset + 16];
                if (unit === 1) { // meters
                    dpi = Math.round(xPixelsPerUnit / 39.3701); // Convert to inches
                }
                break;
            }

            if (chunkType === 'IEND') break;
            offset += 12 + chunkLength;
        }

        return { width, height, dpi, hasAlpha, colorSpace };
    } catch {
        return null;
    }
}

/**
 * Extract WebP image info from buffer header
 */
function extractWebpInfo(buffer: Buffer): { width: number; height: number } | null {
    try {
        // WebP signature: RIFF....WEBP
        if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') return null;

        // Check for VP8 chunk (lossy) or VP8L chunk (lossless)
        const chunkType = buffer.toString('ascii', 12, 16);

        if (chunkType === 'VP8 ') {
            // Lossy WebP - dimensions at offset 26-29
            if (buffer.length > 29) {
                const width = buffer.readUInt16LE(26) & 0x3FFF;
                const height = buffer.readUInt16LE(28) & 0x3FFF;
                return { width, height };
            }
        } else if (chunkType === 'VP8L') {
            // Lossless WebP - dimensions encoded in first 4 bytes after signature
            if (buffer.length > 24) {
                const signature = buffer.readUInt32LE(21);
                const width = (signature & 0x3FFF) + 1;
                const height = ((signature >> 14) & 0x3FFF) + 1;
                return { width, height };
            }
        } else if (chunkType === 'VP8X') {
            // Extended WebP - dimensions at offset 24-29
            if (buffer.length > 29) {
                const width = (buffer.readUIntLE(24, 3) & 0xFFFFFF) + 1;
                const height = (buffer.readUIntLE(27, 3) & 0xFFFFFF) + 1;
                return { width, height };
            }
        }

        return null;
    } catch {
        return null;
    }
}

/**
 * Extract GIF image info from buffer header
 */
function extractGifInfo(buffer: Buffer): { width: number; height: number } | null {
    try {
        // GIF signature: GIF87a or GIF89a
        const signature = buffer.toString('ascii', 0, 6);
        if (signature !== 'GIF87a' && signature !== 'GIF89a') return null;

        const width = buffer.readUInt16LE(6);
        const height = buffer.readUInt16LE(8);

        return { width, height };
    } catch {
        return null;
    }
}

/**
 * Extract basic video metadata from buffer
 * Note: Full video metadata extraction requires ffprobe which runs in Lambda
 * This provides basic info from container headers
 */
export function extractBasicVideoMetadata(buffer: Buffer, mimeType: string): AssetTechnicalMetadata {
    const metadata: AssetTechnicalMetadata = {
        format: mimeType.split('/')[1]?.toUpperCase() || 'UNKNOWN',
    };

    try {
        // MP4/MOV files start with ftyp box
        if (mimeType === 'video/mp4' || mimeType === 'video/quicktime') {
            const mp4Info = extractMp4Info(buffer);
            if (mp4Info) {
                metadata.width = mp4Info.width;
                metadata.height = mp4Info.height;
                metadata.codec = mp4Info.codec;
            }
        }
    } catch (error) {
        console.error('Error extracting video metadata:', error);
    }

    return metadata;
}

/**
 * Extract basic MP4/MOV info from buffer
 */
function extractMp4Info(buffer: Buffer): { width?: number; height?: number; codec?: string } | null {
    try {
        // Look for ftyp box to confirm it's MP4/MOV
        if (buffer.toString('ascii', 4, 8) !== 'ftyp') return null;

        // For full metadata, we'd need to parse the moov/trak/mdia/minf/stbl/stsd boxes
        // This is complex, so we'll just identify the codec from ftyp
        const brand = buffer.toString('ascii', 8, 12);
        let codec = 'H.264'; // Default assumption

        if (brand === 'isom' || brand === 'mp41' || brand === 'mp42') {
            codec = 'H.264';
        } else if (brand === 'hvc1' || brand === 'hev1') {
            codec = 'H.265/HEVC';
        } else if (brand === 'av01') {
            codec = 'AV1';
        }

        return { codec };
    } catch {
        return null;
    }
}

/**
 * Format technical metadata for display
 * Returns a string like "1920 x 1080 px · 300 dpi · RGB"
 */
export function formatTechnicalMetadata(metadata: AssetTechnicalMetadata): string {
    const parts: string[] = [];

    if (metadata.width && metadata.height) {
        parts.push(`${metadata.width} x ${metadata.height} px`);
    }

    if (metadata.dpi) {
        parts.push(`${metadata.dpi} dpi`);
    }

    if (metadata.colorSpace) {
        parts.push(metadata.colorSpace);
    }

    return parts.join(' · ');
}

/**
 * Generate a base S3 URL (non-expiring) for an object
 * This URL is permanent and doesn't require signing
 * Note: The bucket must have appropriate public access or CloudFront distribution for these URLs to work
 * @param key The S3 object key
 * @returns The base S3 URL without query parameters
 */
export function generateBaseS3Url(key: string): string {
    const bucketName = getTrimmedEnv('BUCKET_NAME');
    const region = getTrimmedEnv('REGION') || 'us-west-2';

    if (!bucketName) {
        throw new Error('BUCKET_NAME environment variable is not set');
    }

    // Generate virtual-hosted-style URL: https://bucket-name.s3.region.amazonaws.com/key
    return `https://${bucketName}.s3.${region}.amazonaws.com/${key}`;
}

/**
 * Extract the S3 key from a URL (handles both pre-signed and base URLs)
 * @param url The S3 URL (pre-signed or base)
 * @returns The S3 object key
 */
export function extractS3KeyFromUrl(url: string): string | null {
    if (!url) return null;

    try {
        const urlObj = new URL(url);
        // Remove leading slash from pathname
        let key = urlObj.pathname.startsWith('/') ? urlObj.pathname.slice(1) : urlObj.pathname;
        // Decode URI components (handles %20, etc.)
        key = decodeURIComponent(key);
        return key;
    } catch {
        return null;
    }
}

/**
 * Clean an S3 URL by removing query parameters
 * This ensures we store only the direct object URL in the database
 * @param url The S3 URL to clean
 * @returns The clean URL without query parameters
 */
export function cleanS3Url(url: string): string {
    if (!url) return url;

    // Remove query parameters if they exist
    if (url.includes('?')) {
        return url.split('?')[0];
    }

    return url;
}

// Cached S3 client and detected region to avoid repeated resolution
let cachedS3Client: AWS.S3 | null = null;
let cachedBucketRegion: string | null = null;

function getTrimmedEnv(name: string): string | undefined {
    const v = process.env[name];
    return v ? v.trim() : undefined;
}

function sanitizeMetadataValue(value: string): string {
    // S3 user metadata must be US-ASCII. Remove any non-ASCII characters and control chars.
    // Keep printable ASCII (0x20 to 0x7E). Trim to a safe length.
    return value.replace(/[^\x20-\x7E]/g, '').slice(0, 255);
}

function createS3Client(region: string): AWS.S3 {
    const accessKeyId = getTrimmedEnv('AWS__ACCESS__KEY');
    const secretAccessKey = getTrimmedEnv('AWS__SECRET__KEY');

    if (!accessKeyId || !secretAccessKey) {
        throw new Error('AWS credentials not configured. Please set AWS__ACCESS__KEY and AWS__SECRET__KEY.');
    }

    // Remove any whitespace characters that could corrupt signatures
    const cleanAccessKeyId = accessKeyId.replace(/\s/g, '');
    const cleanSecretAccessKey = secretAccessKey.replace(/\s/g, '');

    // Default to true now that acceleration is enabled on the bucket; set USE_S3_ACCELERATE=false to disable.
    const useAccelerateEndpoint = process.env.USE_S3_ACCELERATE !== 'false';

    return new AWS.S3({
        accessKeyId: cleanAccessKeyId,
        secretAccessKey: cleanSecretAccessKey,
        region,
        signatureVersion: 'v4',
        correctClockSkew: true,
        // CRITICAL: Force virtual-hosted-style URLs (bucket-name.s3.region.amazonaws.com)
        // This ensures presigned URLs use regional endpoints for CORS support
        // When false, URLs are: https://bucket-name.s3.region.amazonaws.com (CORRECT)
        // When true, URLs are: https://s3.region.amazonaws.com/bucket-name (WRONG - path-style)
        s3ForcePathStyle: false,
        // Enable S3 Transfer Acceleration only if explicitly allowed and bucket is enabled for acceleration
        useAccelerateEndpoint
    });
}

async function resolveBucketRegion(bucketName: string): Promise<string> {
    // Always respect explicit region if provided
    const explicit = getTrimmedEnv('REGION') || getTrimmedEnv('AWS_REGION');
    if (explicit) {
        return explicit;
    }

    // If no explicit region, try to resolve from bucket location
    if (cachedBucketRegion) return cachedBucketRegion;

    // REGION env var should be set, but if not, try to discover from bucket
    // Use us-west-2 as the discovery region since that's where the bucket is
    const discoveryRegion = 'us-west-2';
    const discoveryClient = createS3Client(discoveryRegion);
    try {
        const loc = await discoveryClient.getBucketLocation({ Bucket: bucketName }).promise();
        let region = (loc.LocationConstraint as string | undefined);
        if (!region) {
            // If bucket location is null/undefined, it's in us-east-1, but we use us-west-2
            region = 'us-west-2';
        }
        if (region === 'EU') region = 'eu-west-1'; // historical alias
        cachedBucketRegion = region;
        return region;
    } catch {
        // If discovery fails, return us-west-2 (the configured region)
        return 'us-west-2';
    }
}

async function getS3(): Promise<AWS.S3> {
    const bucketName = getTrimmedEnv('BUCKET_NAME');
    if (!bucketName) {
        throw new Error('BUCKET_NAME environment variable is not set');
    }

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
    if (cachedS3Client && cachedS3Client.config?.region !== envRegion) {
        console.warn(`🔄 Clearing cached S3 client - region mismatch. Expected: ${envRegion}, Got: ${cachedS3Client.config?.region}`);
        cachedS3Client = null;
    }

    // Return cached client if it exists (it was created with the correct region)
    if (cachedS3Client) {
        return cachedS3Client;
    }

    // Create new client with correct region and settings
    cachedS3Client = createS3Client(envRegion);
    console.log(`✅ S3 Client created with region: ${envRegion} (from REGION env var)`);
    console.log(`   Configuration: s3ForcePathStyle=false, useAccelerateEndpoint=false`);
    return cachedS3Client;
}





// Test AWS credentials on startup
async function testAWSCredentials() {
    // Check if all required environment variables are present
    const requiredVars = ['AWS__ACCESS__KEY', 'AWS__SECRET__KEY', 'BUCKET_NAME', 'REGION'];
    const missingVars = requiredVars.filter(varName => !process.env[varName]);

    if (missingVars.length > 0) {
        console.error('❌ Missing required environment variables:', missingVars);
        console.error('Please check your .env file and ensure all AWS variables are set');
        return;
    }

    // Verify REGION is set to us-west-2
    const region = getTrimmedEnv('REGION') || getTrimmedEnv('AWS_REGION');
    if (region !== 'us-west-2') {
        console.error(`❌ REGION is set to '${region}' but must be 'us-west-2'`);
        console.error('Please update your .env file: REGION=us-west-2');
        return;
    }

    try {
        console.log('Testing AWS S3 connection...');
        console.log(`   Region: ${region}`);
        console.log(`   Bucket: ${process.env.BUCKET_NAME}`);

        const bucketName = process.env.BUCKET_NAME;
        if (!bucketName) {
            throw new Error('BUCKET_NAME environment variable is not set');
        }

        // Clear any cached client to ensure fresh start
        cachedS3Client = null;

        const s3Client = await getS3();
        await s3Client.headBucket({ Bucket: bucketName }).promise();
        console.log('✅ AWS S3 credentials verified successfully');
        console.log(`✅ S3 Client configured with region: ${s3Client.config.region}`);
    } catch (error) {
        console.error('❌ AWS S3 credentials test failed:', error);
        console.error('Please check your AWS credentials in the .env file');
        console.error('Make sure the bucket name and region are correct');
    }
}

// Run the test with a small delay to ensure environment variables are loaded
setTimeout(() => {
    testAWSCredentials();
}, 100);


/**
 * Upload a single file to S3 and return asset information
 */
export async function uploadFileToS3(params: UploadFileParams): Promise<UploadResult> {
    const { file, artistId, artworkId, folder = 'artworks' } = params;

    // Validate AWS credentials
    if (!process.env.AWS__ACCESS__KEY || !process.env.AWS__SECRET__KEY || !process.env.BUCKET_NAME) {
        throw new Error('AWS credentials not configured. Please check your environment variables.');
    }

    // Generate unique key for the file with simplified path structure
    const fileExtension = path.extname(file.originalname);
    const uniqueId = randomUUID();
    // Simplified path structure - just use the folder and a unique ID
    const key = `${folder}/${uniqueId}${fileExtension}`;

    // Determine file type
    const isImage = file.mimetype.startsWith('image/');
    const isVideo = file.mimetype.startsWith('video/');

    if (!isImage && !isVideo) {
        throw new Error(`Unsupported file type: ${file.mimetype}`);
    }

    // Upload parameters with optimized settings
    const uploadParams = {
        Bucket: process.env.BUCKET_NAME,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        Metadata: {
            // Ensure metadata is ASCII-safe to avoid signature issues
            'original-filename': sanitizeMetadataValue(file.originalname || ''),
            'artist-id': artistId,
            'upload-timestamp': new Date().toISOString()
        },
        // Add timeout and retry configuration
        ServerSideEncryption: 'AES256',
        // Optimize for faster uploads
        CacheControl: 'max-age=31536000', // 1 year cache
    };

    try {
        // Use managed upload with progress tracking
        const s3Client = await getS3();
        const upload = s3Client.upload(uploadParams, {
            partSize: 5 * 1024 * 1024, // 5MB parts for faster uploads
            queueSize: 1 // Process one part at a time
        });

        // Add progress tracking
        upload.on('httpUploadProgress', (progress) => {
            console.log(`Upload progress for ${file.originalname}: ${Math.round((progress.loaded / progress.total) * 100)}%`);
        });

        const result = await upload.promise();

        // Extract technical metadata from file buffer
        let technicalMetadata: AssetTechnicalMetadata | undefined;
        let extractedWidth: number | undefined;
        let extractedHeight: number | undefined;

        try {
            if (isImage) {
                technicalMetadata = extractBasicImageMetadata(file.buffer, file.mimetype);
                extractedWidth = technicalMetadata.width;
                extractedHeight = technicalMetadata.height;
            } else if (isVideo) {
                technicalMetadata = extractBasicVideoMetadata(file.buffer, file.mimetype);
                extractedWidth = technicalMetadata.width;
                extractedHeight = technicalMetadata.height;
            }
        } catch (metadataError) {
            console.warn('Failed to extract technical metadata:', metadataError);
            // Continue without metadata rather than failing the upload
        }

        // Create asset object with optimized checksum
        const asset: ArtworkAsset = {
            type: isImage ? 'image' : 'video',
            key: key,
            url: result.Location,
            mimeType: file.mimetype,
            width: extractedWidth,
            height: extractedHeight,
            sizeBytes: file.size,
            originalFilename: file.originalname,
            checksum: Buffer.from(file.buffer).toString('hex').slice(0, 32), // More efficient checksum
            technicalMetadata: technicalMetadata,
            // Store artist and artwork IDs in metadata for reference
            metadata: {
                artistId,
                artworkId: artworkId || 'temp'
            }
        };

        // Clean the URL to remove any query parameters
        const cleanUrl = cleanS3Url(result.Location);

        // Update asset with clean URL
        asset.url = cleanUrl;

        return {
            key,
            url: cleanUrl,
            asset
        };
    } catch (error) {
        console.error('S3 upload error:', error);
        throw new Error(`Failed to upload file: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Upload multiple files to S3 with optimized concurrency
 */
export async function uploadMultipleFilesToS3(
    files: MulterFile[],
    artistId: string,
    artworkId?: string
): Promise<UploadResult[]> {
    console.log(`Starting upload of ${files.length} files for artist ${artistId}`);

    // Process files in batches to avoid overwhelming the server
    const batchSize = 3; // Upload 3 files at a time
    const results: UploadResult[] = [];

    try {
        for (let i = 0; i < files.length; i += batchSize) {
            const batch = files.slice(i, i + batchSize);
            console.log(`Processing batch ${Math.floor(i / batchSize) + 1} of ${Math.ceil(files.length / batchSize)}`);

            const batchPromises = batch.map(file =>
                uploadFileToS3({ file, artistId, artworkId })
            );

            const batchResults = await Promise.all(batchPromises);
            results.push(...batchResults);

            console.log(`Completed batch ${Math.floor(i / batchSize) + 1}`);
        }

        console.log(`Successfully uploaded ${results.length} files`);
        return results;
    } catch (error) {
        console.error('Multiple file upload error:', error);
        throw new Error(`Failed to upload files: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Upload a single file to S3 (simplified version for single file uploads)
 */
export async function uploadSingleFileToS3(
    file: MulterFile,
    artistId: string,
    folder: string = 'uploads'
): Promise<UploadResult> {
    console.log(`Starting single file upload: ${file.originalname}`);

    try {
        const result = await uploadFileToS3({
            file,
            artistId,
            folder
        });

        console.log(`Single file upload completed: ${result.url}`);
        return result;
    } catch (error) {
        console.error('Single file upload error:', error);
        throw new Error(`Failed to upload file: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Delete a file from S3
 */
export async function deleteFileFromS3(options: DeleteFileOptions): Promise<void> {
    const { key } = options;
    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();
        await s3Client.deleteObject({
            Bucket: process.env.BUCKET_NAME,
            Key: key
        }).promise();
    } catch (error) {
        console.error('S3 delete error:', error);
        throw new Error(`Failed to delete file: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Generate a presigned URL for file access
 */
export async function generatePresignedUrl(options: PresignedUrlOptions): Promise<string> {
    const { key, expiresIn = 3600 } = options;
    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();
        const url = await s3Client.getSignedUrlPromise('getObject', {
            Bucket: process.env.BUCKET_NAME,
            Key: key,
            Expires: expiresIn
        });
        return url;
    } catch (error) {
        console.error('Presigned URL generation error:', error);
        throw new Error(`Failed to generate presigned URL: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Generate a presigned URL for uploading a file directly to S3
 */
export async function generatePresignedUploadUrl(options: PresignedUploadUrlOptions): Promise<PresignedUploadUrlResult> {
    const { key, contentType, expiresIn = 3600, metadata = {}, folder, artistId } = options;

    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();

        // Generate the final key with folder if provided
        const finalKey = folder ? `${folder}/${key}` : key;

        // Prepare metadata (must be ASCII-safe)
        const sanitizedMetadata: { [key: string]: string } = {};
        if (artistId) {
            sanitizedMetadata['artist-id'] = sanitizeMetadataValue(artistId);
        }
        sanitizedMetadata['upload-timestamp'] = new Date().toISOString();

        // Add custom metadata
        Object.entries(metadata).forEach(([k, v]) => {
            sanitizedMetadata[k] = sanitizeMetadataValue(v);
        });

        // Generate presigned POST URL for direct upload
        // Note: Using Key parameter automatically adds 'key' to fields
        // But we'll also explicitly include it in Fields to be safe
        const params: any = {
            Bucket: process.env.BUCKET_NAME,
            Expires: expiresIn,
            Conditions: [
                ['content-length-range', 0, 1024 * 1024 * 1024 * 5], // 5GB max
                ['eq', '$Content-Type', contentType], // Content-Type must match exactly
                ['eq', '$key', finalKey] // Explicitly require the key
            ],
            Fields: {
                key: finalKey, // Explicitly include key in fields
                'Content-Type': contentType,
                ...sanitizedMetadata
            }
        };

        const presignedPost = await s3Client.createPresignedPost(params);

        // Double-check that key is present
        if (!presignedPost.fields || !presignedPost.fields.key) {
            console.error('ERROR: Key missing from presigned POST fields!');
            console.error('Fields received:', presignedPost.fields);
            throw new Error('Failed to generate presigned POST: key field missing');
        }

        // Fix URL if it's using global endpoint (s3.amazonaws.com doesn't support CORS)
        // AWS SDK v2's createPresignedPost sometimes generates global endpoints even with region set
        const bucketName = process.env.BUCKET_NAME || '';
        // Always use REGION env var - must be set to us-west-2
        // Force us-west-2 to prevent any wrong regions
        let region = getTrimmedEnv('REGION') || getTrimmedEnv('AWS_REGION') || 'us-west-2';
        if (region !== 'us-west-2') {
            console.warn(`⚠️ REGION is '${region}', forcing to us-west-2`);
            region = 'us-west-2';
        }

        let finalUrl = presignedPost.url;

        // CRITICAL: Always fix us-east-1 to us-west-2 (common issue in Vercel)
        // This must happen before any other checks
        if (finalUrl.includes('us-east-1')) {
            console.warn('⚠️ Detected us-east-1 in presigned POST URL, fixing to us-west-2...');
            console.warn(`   Original URL: ${finalUrl}`);
            finalUrl = finalUrl.replace(/us-east-1/g, 'us-west-2');
            console.log(`   Fixed URL: ${finalUrl}`);
        }

        // Check if URL is using wrong endpoint (global, wrong region, or path-style)
        // Correct format: https://bucket-name.s3.us-west-2.amazonaws.com
        // Wrong formats: 
        // - https://s3.amazonaws.com (global)
        // - https://s3.us-east-1.amazonaws.com (wrong region, path-style)
        // - https://s3.REGION.amazonaws.com/bucket-name (path-style, wrong)
        // - https://s3.us-east-1.amazonaws.com/buck-lucid-ai (path-style with bucket in path)
        // - https://buck-lucid-ai.s3.us-east-1.amazonaws.com (virtual-hosted-style with wrong region)

        const correctRegionalPattern = `${bucketName}.s3.${region}.amazonaws.com`;
        const correctUrl = `https://${correctRegionalPattern}/`;

        // Check if it's already correct (virtual-hosted-style with correct region)
        const isCorrect = finalUrl.includes(correctRegionalPattern);

        // Check for path-style URLs (bucket in path, not in hostname)
        // Pattern: https://s3.REGION.amazonaws.com/bucket-name or https://s3.REGION.amazonaws.com/bucket-name/
        const pathStylePattern = /https:\/\/s3\.[^/]+\.amazonaws\.com\/[^/?]+/;
        const isPathStyle = pathStylePattern.test(finalUrl) && !isCorrect;

        // Check for global endpoint (s3.amazonaws.com without region)
        const isGlobalEndpoint = finalUrl.includes('s3.amazonaws.com') && !finalUrl.includes(`${bucketName}.s3.`);

        // Check for wrong region (any s3.REGION.amazonaws.com that's not our correct region)
        // This catches both path-style and virtual-hosted-style with wrong region
        const wrongRegionPattern = new RegExp(`s3\\.(?!${region.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})\\w+-\\w+-\\d+\\.amazonaws\\.com`);
        const hasWrongRegion = wrongRegionPattern.test(finalUrl) ||
            (finalUrl.includes('.s3.') && !finalUrl.includes(correctRegionalPattern) && !isCorrect);

        if (!isCorrect && (isGlobalEndpoint || hasWrongRegion || isPathStyle)) {
            console.warn('⚠️ Presigned POST URL has wrong endpoint format, fixing to correct regional endpoint...');
            console.warn(`   Original URL: ${finalUrl}`);
            console.warn(`   Bucket: ${bucketName}, Required Region: ${region}`);
            console.warn(`   Detected: ${isPathStyle ? 'path-style' : ''} ${hasWrongRegion ? 'wrong-region' : ''} ${isGlobalEndpoint ? 'global-endpoint' : ''}`);

            // Extract query string if any
            const urlObj = new URL(finalUrl);
            const queryString = urlObj.search;

            // Convert to correct virtual-hosted-style URL
            // Path-style: https://s3.REGION.amazonaws.com/bucket-name -> https://bucket-name.s3.REGION.amazonaws.com/
            // Just use the correct format directly
            finalUrl = `https://${correctRegionalPattern}/${queryString}`;

            console.log(`   Fixed URL: ${finalUrl}`);
        }

        // Validate final URL format
        const isStillWrongEndpoint = (finalUrl.includes('s3.amazonaws.com') && !finalUrl.includes(`${bucketName}.s3.`)) ||
            (finalUrl.includes('.s3.') && !finalUrl.includes(correctRegionalPattern));

        if (isStillWrongEndpoint) {
            console.error('❌ Failed to fix presigned POST URL - still using wrong endpoint:', finalUrl);
            console.error(`   Bucket: ${bucketName}, Required Region: ${region}`);
            console.error(`   Expected format: https://${correctRegionalPattern}/`);
            throw new Error(`Invalid presigned POST URL format. The URL must use the correct regional endpoint: https://${correctRegionalPattern}/`);
        }

        // Log the generated URL for debugging
        console.log(`✅ Presigned POST URL generated: ${finalUrl.substring(0, 120)}...`);

        // Log for debugging
        console.log('Presigned POST generated successfully');
        console.log('URL:', presignedPost.url);
        console.log('Key:', presignedPost.fields.key);
        console.log('All fields:', Object.keys(presignedPost.fields));

        return {
            url: finalUrl,
            key: finalKey,
            fields: presignedPost.fields
        };
    } catch (error) {
        console.error('Presigned upload URL generation error:', error);
        throw new Error(`Failed to generate presigned upload URL: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Initialize a multipart upload and return presigned URLs for each part
 */
export async function initializeMultipartUpload(options: MultipartUploadInitOptions): Promise<MultipartUploadInitResult> {
    const { key, contentType, metadata = {} } = options;

    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();

        // Prepare metadata
        const sanitizedMetadata: { [key: string]: string } = {};
        Object.entries(metadata).forEach(([k, v]) => {
            sanitizedMetadata[k] = sanitizeMetadataValue(v);
        });

        // Initialize multipart upload
        const multipartParams = {
            Bucket: process.env.BUCKET_NAME,
            Key: key,
            ContentType: contentType,
            Metadata: sanitizedMetadata,
            ServerSideEncryption: 'AES256',
            CacheControl: 'max-age=31536000'
        };

        const multipartUpload = await s3Client.createMultipartUpload(multipartParams).promise();
        const uploadId = multipartUpload.UploadId!;

        // For large files, we'll generate presigned URLs on-demand per part
        // Return the uploadId and key so the client can request part URLs
        return {
            uploadId,
            key,
            parts: [] // Parts will be generated on-demand
        };
    } catch (error) {
        console.error('Multipart upload initialization error:', error);
        throw new Error(`Failed to initialize multipart upload: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Generate a presigned URL for uploading a specific part of a multipart upload
 */
export async function generateMultipartUploadPartUrl(
    key: string,
    uploadId: string,
    partNumber: number,
    expiresIn: number = 3600
): Promise<string> {
    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();
        const bucketName = process.env.BUCKET_NAME;
        // Always use REGION env var - must be set to us-west-2
        // Force us-west-2 to prevent any wrong regions
        let region = getTrimmedEnv('REGION') || getTrimmedEnv('AWS_REGION') || 'us-west-2';
        if (region !== 'us-west-2') {
            console.warn(`⚠️ REGION is '${region}', forcing to us-west-2`);
            region = 'us-west-2';
        }

        const url = await s3Client.getSignedUrlPromise('uploadPart', {
            Bucket: bucketName,
            Key: key,
            UploadId: uploadId,
            PartNumber: partNumber,
            Expires: expiresIn
        });

        // Validate URL format - MUST use regional endpoint for CORS to work
        // Check for global endpoint (WRONG - doesn't support CORS)
        const isGlobalEndpoint = url.includes('s3.amazonaws.com') &&
            !url.includes(`${bucketName}.s3.`);

        if (isGlobalEndpoint) {
            console.error('❌ Invalid presigned multipart part URL format - Global endpoint detected:', url);
            console.error(`   Global endpoints (s3.amazonaws.com) do NOT support CORS!`);
            console.error(`   Bucket: ${bucketName}`);
            throw new Error(`Invalid presigned URL format. Global endpoints (s3.amazonaws.com) do not support CORS. The URL must use a regional endpoint format like: https://${bucketName}.s3.<region>.amazonaws.com`);
        }

        // Log the generated URL for debugging
        console.log(`✅ Presigned multipart part URL generated: ${url.substring(0, 120)}...`);

        return url;
    } catch (error) {
        console.error('Multipart part URL generation error:', error);
        throw new Error(`Failed to generate multipart part URL: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Complete a multipart upload
 */
export async function completeMultipartUpload(options: CompleteMultipartUploadOptions): Promise<{ key: string; url: any }> {
    const { key, uploadId, parts } = options;

    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();

        const result: any = await s3Client.completeMultipartUpload({
            Bucket: process.env.BUCKET_NAME,
            Key: key,
            UploadId: uploadId,
            MultipartUpload: {
                Parts: parts.sort((a, b) => a.PartNumber - b.PartNumber)
            }
        }).promise();

        // Clean the URL to remove any query parameters
        const cleanUrl = cleanS3Url(result.Location);

        return {
            key,
            url: cleanUrl
        };
    } catch (error) {
        console.error('Multipart upload completion error:', error);
        throw new Error(`Failed to complete multipart upload: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Abort a multipart upload
 */
export async function abortMultipartUpload(key: string, uploadId: string): Promise<void> {
    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();

        await s3Client.abortMultipartUpload({
            Bucket: process.env.BUCKET_NAME,
            Key: key,
            UploadId: uploadId
        }).promise();
    } catch (error) {
        console.error('Multipart upload abortion error:', error);
        throw new Error(`Failed to abort multipart upload: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Stops a user from claiming a file that another user uploaded. Files uploaded before the owner was
 * recorded carry no usable `artist-id` and are accepted.
 */
function assertUploadedBy(metadata: AWS.S3.Metadata | undefined, artistId: string): void {
    const uploadedBy = metadata?.['artist-id'];
    if (uploadedBy && uploadedBy !== 'undefined' && uploadedBy !== artistId) {
        throw new Error('File belongs to another user');
    }
}

/**
 * Create a single asset from S3 key (for files already uploaded via presigned URLs)
 */
export async function createAssetFromS3Key(
    key: string,
    artistId: string,
    folder?: string
): Promise<{ key: string; url: string; mimeType: string; sizeBytes: number; originalFilename: string }> {
    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();

        // Get file metadata from S3
        const headObject = await s3Client.headObject({
            Bucket: process.env.BUCKET_NAME,
            Key: key
        }).promise();

        assertUploadedBy(headObject.Metadata, artistId);

        const contentType = headObject.ContentType || 'application/octet-stream';

        // Use non-expiring base S3 URL so database entries never expire
        const url = cleanS3Url(generateBaseS3Url(key));

        // Extract original filename from metadata or key
        const originalFilename = headObject.Metadata?.['original-filename'] ||
            key.split('/').pop() ||
            'unknown';

        return {
            key,
            url,
            mimeType: contentType,
            sizeBytes: headObject.ContentLength || 0,
            originalFilename
        };
    } catch (error) {
        console.error('Error creating asset from S3 key:', error);
        throw new Error(`Failed to create asset from S3 key: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Create artwork assets from S3 keys (for files already uploaded via presigned URLs)
 */
export async function createAssetsFromS3Keys(
    keys: string[],
    artistId: string,
    artworkId?: string
): Promise<ArtworkAsset[]> {
    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();
        const assets: ArtworkAsset[] = [];

        for (const key of keys) {
            // Get file metadata from S3
            const headObject = await s3Client.headObject({
                Bucket: process.env.BUCKET_NAME,
                Key: key
            }).promise();

            assertUploadedBy(headObject.Metadata, artistId);

        const contentType = headObject.ContentType || 'application/octet-stream';
            const isImage = contentType.startsWith('image/');
            const isVideo = contentType.startsWith('video/');

            if (!isImage && !isVideo) {
                console.warn(`Skipping unsupported file type: ${contentType} for key: ${key}`);
                continue;
            }

            // Use non-expiring base S3 URL so database entries never expire
            const url = cleanS3Url(generateBaseS3Url(key));

            // Extract original filename from metadata or key
            const originalFilename = headObject.Metadata?.['original-filename'] ||
                key.split('/').pop() ||
                'unknown';

            // Download file from S3 to extract technical metadata
            let technicalMetadata: AssetTechnicalMetadata | undefined;
            let extractedWidth: number | undefined;
            let extractedHeight: number | undefined;

            try {
                // Download the file to extract metadata
                const getObjectResult = await s3Client.getObject({
                    Bucket: process.env.BUCKET_NAME,
                    Key: key
                }).promise();

                if (getObjectResult.Body) {
                    // AWS SDK returns Body as Buffer, Uint8Array, Blob, or string depending on config
                    let fileBuffer: Buffer;
                    if (Buffer.isBuffer(getObjectResult.Body)) {
                        fileBuffer = getObjectResult.Body;
                    } else if (getObjectResult.Body instanceof Uint8Array) {
                        fileBuffer = Buffer.from(getObjectResult.Body);
                    } else if (typeof getObjectResult.Body === 'string') {
                        fileBuffer = Buffer.from(getObjectResult.Body, 'binary');
                    } else {
                        // Convert to buffer
                        fileBuffer = Buffer.from(getObjectResult.Body as any);
                    }

                    if (isImage) {
                        technicalMetadata = extractBasicImageMetadata(fileBuffer, contentType);
                        extractedWidth = technicalMetadata.width;
                        extractedHeight = technicalMetadata.height;
                    } else if (isVideo) {
                        technicalMetadata = extractBasicVideoMetadata(fileBuffer, contentType);
                        extractedWidth = technicalMetadata.width;
                        extractedHeight = technicalMetadata.height;
                    }
                }
            } catch (metadataError) {
                console.warn(`Failed to extract technical metadata for ${key}:`, metadataError);
                // Continue without metadata rather than failing the asset creation
            }

            // Create asset object
            const asset: ArtworkAsset = {
                type: isImage ? 'image' : 'video',
                key: key,
                url: url,
                mimeType: contentType,
                width: extractedWidth,
                height: extractedHeight,
                sizeBytes: headObject.ContentLength || 0,
                originalFilename: originalFilename,
                checksum: '', // Can't calculate checksum from S3 metadata
                technicalMetadata: technicalMetadata,
                metadata: {
                    artistId,
                    artworkId: artworkId || 'temp'
                }
            };

            assets.push(asset);
        }

        return assets;
    } catch (error) {
        console.error('Error creating assets from S3 keys:', error);
        throw new Error(`Failed to create assets from S3 keys: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Get file metadata from S3
 */
export async function getFileMetadata(key: string): Promise<FileMetadata> {
    if (!process.env.BUCKET_NAME) {
        throw new Error('AWS bucket name not configured.');
    }

    try {
        const s3Client = await getS3();
        const result = await s3Client.headObject({
            Bucket: process.env.BUCKET_NAME,
            Key: key
        }).promise();

        return {
            size: result.ContentLength,
            lastModified: result.LastModified,
            contentType: result.ContentType,
            metadata: result.Metadata
        };
    } catch (error) {
        console.error('S3 metadata error:', error);
        throw new Error(`Failed to get file metadata: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
}

/**
 * Check if a watermarked version of an image or video exists and update the asset with watermarked info
 * IMPORTANT: This stores the BASE URL (non-expiring) in the database, not a pre-signed URL
 * @param asset The artwork asset to check and update
 * @returns The updated asset with watermarked info if available
 */
export async function checkAndUpdateWatermarkedImage(asset: ArtworkAsset): Promise<ArtworkAsset> {
    // Skip if not an image/video or already has watermarked info
    if ((asset.type !== 'image' && asset.type !== 'video') || asset.watermarkedKey) {
        return asset;
    }

    const watermarkedKey = `${WATERMARK_PREFIX}${asset.key}`;

    try {
        // Check if watermarked version exists
        const s3Client = await getS3();
        await s3Client.headObject({
            Bucket: process.env.BUCKET_NAME || '',
            Key: watermarkedKey
        }).promise();

        // If we get here, the watermarked image exists
        // FIXED: Store the BASE URL (non-expiring) instead of pre-signed URL
        const watermarkedUrl = generateBaseS3Url(watermarkedKey);

        // Update the asset with watermarked info
        return {
            ...asset,
            watermarkedKey,
            watermarkedUrl
        };
    } catch (error) {
        // Watermarked version doesn't exist yet
        console.log(`Watermarked version for ${asset.key} not found. It will be created by the Lambda function.`);

        // Set expected watermarked key for future reference
        // The actual watermarked URL will be populated when the Lambda function completes
        return {
            ...asset,
            watermarkedKey: watermarkedKey,
            watermarkedUrl: undefined // Will be populated later when the watermark is available
        };
    }
}

/**
 * Check and update watermarked versions for multiple assets
 * @param assets Array of artwork assets to check
 * @returns Updated assets with watermarked info where available
 */
export async function checkAndUpdateWatermarkedImages(assets: ArtworkAsset[]): Promise<ArtworkAsset[]> {
    // Process in batches to avoid overwhelming S3 with too many concurrent requests
    const batchSize = 5;
    const updatedAssets: ArtworkAsset[] = [];

    for (let i = 0; i < assets.length; i += batchSize) {
        const batch = assets.slice(i, i + batchSize);
        const batchResults = await Promise.all(
            batch.map(asset => checkAndUpdateWatermarkedImage(asset))
        );
        updatedAssets.push(...batchResults);
    }

    return updatedAssets;
}

/**
 * Update watermarked URLs for assets that have watermarkedKey but no watermarkedUrl
 * This function is used to update the URLs after the Lambda function has created the watermarks
 * IMPORTANT: This stores the BASE URL (non-expiring) in the database, not a pre-signed URL
 * @param assets Array of artwork assets to update
 * @returns Updated assets with watermarked URLs
 */
export async function updateWatermarkedUrls(assets: ArtworkAsset[]): Promise<ArtworkAsset[]> {
    if (!process.env.BUCKET_NAME) {
        console.error('BUCKET_NAME environment variable is not set');
        return assets;
    }

    return Promise.all(
        assets.map(async (asset) => {
            // Only update if we have a watermarkedKey but no watermarkedUrl
            // Also update if watermarkedUrl is empty string or null
            // Also update if watermarkedUrl contains query params (pre-signed URL that will expire)
            const needsUpdate = asset.watermarkedKey && (
                !asset.watermarkedUrl ||
                (typeof asset.watermarkedUrl === 'string' && asset.watermarkedUrl.trim() === '') ||
                (typeof asset.watermarkedUrl === 'string' && asset.watermarkedUrl.includes('X-Amz-'))
            );

            if (needsUpdate) {
                const bucketName = process.env.BUCKET_NAME || '';
                console.log(`Checking for watermarked image: ${asset.watermarkedKey} in bucket: ${bucketName}`);

                // First, try to check if the file exists
                let fileExists = false;
                try {
                    const s3Client = await getS3();
                    await s3Client.headObject({
                        Bucket: bucketName,
                        Key: asset.watermarkedKey as string
                    }).promise();
                    fileExists = true;
                    console.log(`✓ Watermarked image found via headObject: ${asset.watermarkedKey}`);
                } catch (headError: any) {
                    // Log the actual error for debugging
                    if (headError.code === 'NotFound' || headError.statusCode === 404 || headError.name === 'NoSuchKey') {
                        console.log(`⚠ Watermarked image not found via headObject: ${asset.watermarkedKey}`);
                        console.log(`   Error details: code=${headError.code}, statusCode=${headError.statusCode}, name=${headError.name}`);
                        // File doesn't exist, return asset unchanged
                        return asset;
                    } else {
                        console.error(`⚠ Error checking watermarked image: ${asset.watermarkedKey}`);
                        console.error(`   Error: ${headError.message || headError}`);
                        console.error(`   Error code: ${headError.code}, statusCode: ${headError.statusCode}`);
                        // Unknown error, return asset unchanged
                        return asset;
                    }
                }

                // File exists, generate BASE URL (non-expiring) instead of pre-signed URL
                if (fileExists) {
                    try {
                        // FIXED: Use base URL instead of pre-signed URL and ensure it's clean (no query params)
                        const watermarkedUrl = cleanS3Url(generateBaseS3Url(asset.watermarkedKey as string));

                        console.log(`✓ Successfully generated base URL for: ${asset.watermarkedKey}`);
                        console.log(`  URL: ${watermarkedUrl}`);

                        return {
                            ...asset,
                            watermarkedUrl
                        };
                    } catch (urlError: any) {
                        console.error(`✗ Failed to generate base URL for ${asset.watermarkedKey}:`);
                        console.error(`   Error: ${urlError.message || urlError}`);
                        return asset;
                    }
                }
            }
            // If asset already has a valid watermarkedUrl (base URL without query params), keep it
            return asset;
        })
    );
}

/**
 * Generate a fresh pre-signed URL for a watermarked asset (for serving to clients)
 * Use this when you need to serve the watermarked image to a client
 * @param asset The artwork asset
 * @param expiresIn Expiration time in seconds (default: 1 hour)
 * @returns Pre-signed URL for the watermarked asset, or undefined if not available
 */
export async function getWatermarkedPresignedUrl(asset: ArtworkAsset, expiresIn: number = 3600): Promise<string | undefined> {
    if (!asset.watermarkedKey) {
        return undefined;
    }

    try {
        // Check if the watermarked file exists
        const s3Client = await getS3();
        await s3Client.headObject({
            Bucket: process.env.BUCKET_NAME || '',
            Key: asset.watermarkedKey
        }).promise();

        // Generate fresh pre-signed URL
        return await generatePresignedUrl({ key: asset.watermarkedKey, expiresIn });
    } catch (error) {
        console.log(`Watermarked file not found for key: ${asset.watermarkedKey}`);
        return undefined;
    }
}

/**
 * Refresh watermarked URLs for assets - converts pre-signed URLs to base URLs
 * This is a migration helper to fix existing assets with expiring pre-signed URLs
 * @param assets Array of artwork assets
 * @returns Updated assets with base URLs (non-expiring)
 */
export async function refreshWatermarkedUrls(assets: ArtworkAsset[]): Promise<ArtworkAsset[]> {
    return Promise.all(
        assets.map(async (asset) => {
            // Check if the watermarkedUrl is a pre-signed URL (contains X-Amz- query params)
            if (asset.watermarkedKey && asset.watermarkedUrl && asset.watermarkedUrl.includes('X-Amz-')) {
                console.log(`Converting pre-signed URL to base URL for: ${asset.watermarkedKey}`);

                // Verify the file exists
                try {
                    const s3Client = await getS3();
                    await s3Client.headObject({
                        Bucket: process.env.BUCKET_NAME || '',
                        Key: asset.watermarkedKey
                    }).promise();

                    // File exists, generate base URL
                    const baseUrl = generateBaseS3Url(asset.watermarkedKey);
                    console.log(`✓ Converted to base URL: ${baseUrl}`);

                    return {
                        ...asset,
                        watermarkedUrl: baseUrl
                    };
                } catch (error) {
                    console.log(`⚠ Watermarked file not found, clearing URL: ${asset.watermarkedKey}`);
                    return {
                        ...asset,
                        watermarkedUrl: undefined
                    };
                }
            }

            return asset;
        })
    );
}

