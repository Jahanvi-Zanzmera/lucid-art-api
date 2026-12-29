import { S3Event, S3EventRecord } from 'aws-lambda';
import { REGION, shouldSkipFile, WATERMARK_BUCKET, WATERMARK_PREFIX } from './config';
import { saveWatermarkedUrl } from './database';
import { getObjectETag, uploadWatermarked } from './s3-utils';
import { WatermarkedImage } from './watermark';

interface MediaProcessor {
    accepts: (key: string) => boolean;
    /** Must throw rather than return media without a watermark. */
    watermark: (bucket: string, key: string) => Promise<WatermarkedImage>;
}

async function processRecord(record: S3EventRecord, { accepts, watermark }: MediaProcessor): Promise<void> {
    const sourceKey = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));
    if (shouldSkipFile(sourceKey) || !accepts(sourceKey)) return;

    const watermarkedKey = `${WATERMARK_PREFIX}${sourceKey}`;
    // S3 can deliver an event more than once
    if (await getObjectETag(WATERMARK_BUCKET, watermarkedKey) !== null) return;

    const { data, contentType } = await watermark(record.s3.bucket.name, sourceKey);
    await uploadWatermarked(WATERMARK_BUCKET, watermarkedKey, data, contentType);
    console.info(`Watermarked ${sourceKey}`);

    const url = `https://${WATERMARK_BUCKET}.s3.${REGION}.amazonaws.com/${watermarkedKey}`;
    try {
        if (!await saveWatermarkedUrl(sourceKey, watermarkedKey, url)) {
            console.warn(`No artwork uses ${sourceKey} yet`);
        }
    } catch (error) {
        // The file exists, and the API can find it without this update
        console.error(`Could not save the watermarked URL of ${sourceKey}:`, error);
    }
}

/** Processes every upload, then fails if any did, so that Lambda retries the event. */
export async function processUploads(event: S3Event, processor: MediaProcessor): Promise<void> {
    const results = await Promise.allSettled(event.Records.map(record => processRecord(record, processor)));
    const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');

    for (const { reason } of failures) console.error('Watermarking failed:', reason);
    if (failures.length > 0) throw new Error(`${failures.length} of ${results.length} uploads could not be watermarked`);
}
