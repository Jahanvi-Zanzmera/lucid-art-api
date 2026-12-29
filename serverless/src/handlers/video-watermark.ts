import { S3Event } from 'aws-lambda';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { isVideoFile } from '../shared/config';
import { getVideoDimensions, overlayVideo } from '../shared/ffmpeg';
import { processUploads } from '../shared/process-uploads';
import { downloadToFile } from '../shared/s3-utils';
import { getWatermarkLogo, renderOverlay } from '../shared/watermark';

export const handler = (event: S3Event): Promise<void> => processUploads(event, {
    accepts: isVideoFile,
    async watermark(bucket, key) {
        const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'watermark-'));
        const inputPath = path.join(directory, `input${path.extname(key)}`);
        const overlayPath = path.join(directory, 'overlay.png');
        const outputPath = path.join(directory, 'output.mp4');

        try {
            await downloadToFile(bucket, key, inputPath);
            const { width, height } = await getVideoDimensions(inputPath);
            await fs.writeFile(overlayPath, await renderOverlay(await getWatermarkLogo(), width, height));
            await overlayVideo(inputPath, overlayPath, outputPath);
            return { data: await fs.readFile(outputPath), contentType: 'video/mp4' };
        } finally {
            await fs.rm(directory, { recursive: true, force: true });
        }
    },
});
