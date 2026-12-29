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

    beforeEach(async () => {
        bucket = new Map([[LOGO_KEY, await picture('red', 50).png().toBuffer()]]);
        uploads = [];
        jest.spyOn(console, 'info').mockImplementation();
        jest.spyOn(console, 'error').mockImplementation();
        jest.spyOn(database, 'saveWatermarkedUrl').mockResolvedValue(true);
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
});
