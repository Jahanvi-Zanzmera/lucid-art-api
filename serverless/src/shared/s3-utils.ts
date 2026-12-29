import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import * as fs from 'fs';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { REGION } from './config';

const accessKeyId = process.env.AWS__ACCESS__KEY;
const secretAccessKey = process.env.AWS__SECRET__KEY;

// Without explicit keys the client uses the Lambda execution role
export const s3Client = new S3Client({
    region: REGION,
    maxAttempts: 3,
    ...(accessKeyId && secretAccessKey && { credentials: { accessKeyId, secretAccessKey } }),
});

function isNotFound(error: unknown): boolean {
    const { $metadata, name } = (error ?? {}) as { $metadata?: { httpStatusCode?: number }; name?: string };
    return $metadata?.httpStatusCode === 404 || name === 'NoSuchKey';
}

/** Returns the ETag of an object, or null when the object does not exist. */
export async function getObjectETag(bucket: string, key: string): Promise<string | null> {
    try {
        const { ETag } = await s3Client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return ETag ?? '';
    } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
    }
}

async function openObject(bucket: string, key: string): Promise<Readable> {
    const { Body } = await s3Client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!Body) throw new Error(`Empty response body for ${bucket}/${key}`);
    return Body as Readable;
}

export async function downloadBuffer(bucket: string, key: string): Promise<Buffer> {
    const chunks: Uint8Array[] = [];
    for await (const chunk of await openObject(bucket, key)) chunks.push(chunk);
    return Buffer.concat(chunks);
}

export async function downloadToFile(bucket: string, key: string, outputPath: string): Promise<void> {
    await pipeline(await openObject(bucket, key), fs.createWriteStream(outputPath));
}

export async function uploadWatermarked(bucket: string, key: string, body: Buffer, contentType: string): Promise<void> {
    await s3Client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        Metadata: { watermarked: 'true', 'watermarked-timestamp': new Date().toISOString() },
        CacheControl: 'max-age=31536000',
    }));
}
