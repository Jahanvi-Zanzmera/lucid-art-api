import { S3Event } from 'aws-lambda';
import sharp from 'sharp';
import { isImageFile } from '../shared/config';
import { processUploads } from '../shared/process-uploads';
import { downloadBuffer } from '../shared/s3-utils';
import { getWatermarkLogo, watermarkImage } from '../shared/watermark';

// Containers are reused across invocations, so memory use is capped
sharp.cache({ memory: 100, files: 0, items: 512 });
sharp.concurrency(2);

export const handler = (event: S3Event): Promise<void> => processUploads(event, {
    accepts: isImageFile,
    async watermark(bucket, key) {
        const [image, logo] = await Promise.all([downloadBuffer(bucket, key), getWatermarkLogo()]);
        return watermarkImage(image, logo);
    },
});
