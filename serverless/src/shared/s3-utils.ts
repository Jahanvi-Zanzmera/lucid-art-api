import { S3Client, GetObjectCommand, PutObjectCommand, HeadObjectCommand, S3ClientConfig } from '@aws-sdk/client-s3';
import * as fs from 'fs';

// Initialize S3 client with optimized settings
const baseClientConfig: S3ClientConfig = {
    region: process.env.REGION || 'us-west-2',
    maxAttempts: 3,
};

if (process.env.AWS__ACCESS__KEY && process.env.AWS__SECRET__KEY) {
    baseClientConfig.credentials = {
        accessKeyId: process.env.AWS__ACCESS__KEY as string,
        secretAccessKey: process.env.AWS__SECRET__KEY as string,
    };
}

export const s3Client = new S3Client(baseClientConfig);

/**
 * Check if an S3 object exists
 */
export async function objectExists(bucket: string, key: string): Promise<boolean> {
    try {
        console.log(`[S3] Checking if object exists: ${bucket}/${key}`);
        await s3Client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        console.log(`[S3] Object exists: ${bucket}/${key}`);
        return true;
    } catch (err) {
        if (isNotFound(err)) {
            console.log(`[S3] Object does not exist: ${bucket}/${key}`);
            return false;
        }
        console.error(`[S3] Error checking if object exists: ${bucket}/${key}`, err);
        throw err;
    }
}

/**
 * Get image buffer from S3
 */
export async function getImageFromS3(bucket: string, key: string): Promise<Buffer> {
    try {
        console.log(`[S3] Fetching image from S3: ${bucket}/${key}`);
        const command = new GetObjectCommand({ Bucket: bucket, Key: key });
        const response = await s3Client.send(command);

        if (!response.Body) {
            console.error(`[S3] Empty response body for ${bucket}/${key}`);
            throw new Error(`Empty response body for ${bucket}/${key}`);
        }

        const chunks: Uint8Array[] = [];
        const body = response.Body as unknown as AsyncIterable<Uint8Array>;
        for await (const chunk of body) chunks.push(chunk);
        const buffer = Buffer.concat(chunks);
        console.log(`[S3] Successfully fetched image from S3: ${bucket}/${key}, size: ${buffer.length} bytes`);
        return buffer;
    } catch (error) {
        console.error(`[S3] Error fetching image from S3: ${bucket}/${key}`, error);
        throw error;
    }
}

/**
 * Download video from S3 to local file
 */
export async function getVideoFromS3(bucket: string, key: string, outputPath: string): Promise<void> {
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });
    const response = await s3Client.send(command);

    if (!response.Body) throw new Error(`Empty response body for ${key}`);

    const writeStream: fs.WriteStream = fs.createWriteStream(outputPath);
    const body = response.Body as unknown as AsyncIterable<Uint8Array>;

    for await (const chunk of body) {
        writeStream.write(chunk);
    }

    writeStream.end();

    // Wait for write stream to finish
    return new Promise((resolve, reject) => {
        writeStream.on('finish', resolve);
        writeStream.on('error', reject);
    });
}

/**
 * Upload image buffer to S3
 */
export async function uploadToS3(
    bucket: string,
    key: string,
    buffer: Buffer,
    contentType?: string
): Promise<void> {
    try {
        console.log(`[S3] Uploading to S3: ${bucket}/${key}, size: ${buffer.length} bytes, type: ${contentType || 'image/jpeg'}`);
        const command = new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: buffer,
            ContentType: contentType || 'image/jpeg',
            Metadata: {
                watermarked: 'true',
                'watermarked-timestamp': new Date().toISOString(),
            },
            CacheControl: 'max-age=31536000',
        });
        await s3Client.send(command);
        console.log(`[S3] Successfully uploaded to S3: ${bucket}/${key}`);
    } catch (error) {
        console.error(`[S3] Error uploading to S3:`, error);
        throw error;
    }
}

/**
 * Upload video buffer to S3
 */
export async function uploadVideoToS3(
    bucket: string,
    key: string,
    videoBuffer: Buffer,
    contentType?: string
): Promise<void> {
    try {
        console.log(`[S3] Uploading video to S3: ${bucket}/${key}, size: ${videoBuffer.length} bytes, type: ${contentType || 'video/mp4'}`);
        const command = new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: videoBuffer,
            ContentType: contentType || 'video/mp4',
            Metadata: {
                watermarked: 'true',
                'watermarked-timestamp': new Date().toISOString(),
            },
            CacheControl: 'max-age=31536000',
        });
        await s3Client.send(command);
        console.log(`[S3] Successfully uploaded video to S3: ${bucket}/${key}`);
    } catch (error) {
        console.error(`[S3] Error uploading video to S3:`, error);
        throw error;
    }
}

/**
 * Check if error is a 404 Not Found error
 */
export function isNotFound(err: unknown): boolean {
    const anyErr = err as { $metadata?: { httpStatusCode?: number }; statusCode?: number; name?: string } | undefined;
    const code = anyErr?.$metadata?.httpStatusCode || anyErr?.statusCode;
    return code === 404 || anyErr?.name === 'NoSuchKey';
}
