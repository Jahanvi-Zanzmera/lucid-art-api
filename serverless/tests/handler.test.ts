import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { S3Event } from 'aws-lambda';
import sharp from 'sharp';
import { Readable } from 'stream';
import { handler } from '../src/handlers/image-watermark';
import * as database from '../src/shared/database';
import { s3Client } from '../src/shared/s3-utils';

const BUCKET = 'buck-lucid-ai';
const LOGO_KEY = 'assets/logo.png';

const picture = (color: string, size: number) =>
    sharp({ create: { width: size, height: size, channels: 3, background: color } });

const uploadOf = (...keys: string[]) =>
    ({ Records: keys.map(key => ({ s3: { bucket: { name: BUCKET }, object: { key } } })) }) as unknown as S3Event;

describe('image watermark handler', () => {
    let bucket: Map<string, Buffer>;
    let uploads: PutObjectCommand['input'][];
    let saveUrl: jest.SpyInstance;

    beforeEach(async () => {
        bucket = new Map([[LOGO_KEY, await picture('red', 50).png().toBuffer()]]);
        uploads = [];
        jest.spyOn(console, 'info').mockImplementation();
        jest.spyOn(console, 'error').mockImplementation();
        saveUrl = jest.spyOn(database, 'saveWatermarkedUrl').mockResolvedValue(true);
        jest.spyOn(s3Client, 'send').mockImplementation(async (command: unknown) => {
            const { input } = command as GetObjectCommand;
            const body = bucket.get(input.Key!);
            if (command instanceof PutObjectCommand) {
                uploads.push(command.input);
                return {};
            }
            if (!body) throw Object.assign(new Error('Not found'), { $metadata: { httpStatusCode: 404 } });
            return command instanceof HeadObjectCommand ? { ETag: String(body.length) } : { Body: Readable.from([body]) };
        });
    });
    afterEach(() => jest.restoreAllMocks());

    it('changes the center of the picture and keeps its corners', async () => {
        bucket.set('artworks/my photo.png', await picture('white', 200).png().toBuffer());
        await handler(uploadOf('artworks/my+photo.png'));

        expect(uploads).toHaveLength(1);
        expect(uploads[0]).toMatchObject({ Key: 'watermarked/artworks/my photo.png', ContentType: 'image/png' });
        const { data, info } = await sharp(uploads[0].Body as Buffer).raw().toBuffer({ resolveWithObject: true });
        const greenAt = (x: number, y: number) => data[(y * info.width + x) * info.channels + 1];
        expect(greenAt(5, 5)).toBe(255);
        expect(greenAt(100, 100)).toBeLessThan(200);
        expect(saveUrl).toHaveBeenCalledWith('artworks/my photo.png', uploads[0].Key,
            `https://${BUCKET}.s3.us-west-2.amazonaws.com/${uploads[0].Key}`);
    });

    it('labels converted files with their real type', async () => {
        bucket.set('artworks/scan.tiff', await picture('white', 100).tiff().toBuffer());
        await handler(uploadOf('artworks/scan.tiff'));
        expect(uploads[0].ContentType).toBe('image/jpeg');
    });

    it('never publishes a file it could not watermark', async () => {
        bucket.set('artworks/broken.jpg', Buffer.from('not an image'));
        await expect(handler(uploadOf('artworks/broken.jpg'))).rejects.toThrow('1 of 1');

        bucket.delete(LOGO_KEY);
        bucket.set('artworks/fine.jpg', await picture('white', 100).jpeg().toBuffer());
        await expect(handler(uploadOf('artworks/fine.jpg'))).rejects.toThrow('1 of 1');
        expect(uploads).toHaveLength(0);
    });

    it('skips its own output, finished files and other file types', async () => {
        bucket.set('watermarked/artworks/done.jpg', Buffer.from('done'));
        await handler(uploadOf('watermarked/artworks/a.jpg', 'assets/logo.png', 'artworks/done.jpg', 'artworks/clip.mp4'));
        expect(uploads).toHaveLength(0);
    });

    it('still succeeds when the database is unavailable', async () => {
        saveUrl.mockRejectedValue(new Error('offline'));
        bucket.set('artworks/a.webp', await picture('white', 100).webp().toBuffer());
        await handler(uploadOf('artworks/a.webp'));
        expect(uploads[0].ContentType).toBe('image/webp');
    });
});
