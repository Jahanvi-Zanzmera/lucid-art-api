import sharp from 'sharp';
import { WATERMARK_BUCKET, WATERMARK_LOGO_KEY } from './config';
import { downloadBuffer, getObjectETag } from './s3-utils';

/** Logo size as a share of the smaller side, so it stays visible at every resolution. */
const LOGO_SIZE_RATIO = 0.40;
/** Applies to logos without transparency. A transparent logo keeps its own opacity. */
const LOGO_OPACITY = 0.65;
const MAX_INPUT_PIXELS = 268402689;

export interface WatermarkedImage {
    data: Buffer;
    contentType: string;
}

let cachedLogo: { data: Buffer; etag: string } | null = null;

/** Throws when the logo is missing: publishing a file without a watermark would expose the original. */
export async function getWatermarkLogo(): Promise<Buffer> {
    const etag = await getObjectETag(WATERMARK_BUCKET, WATERMARK_LOGO_KEY);
    if (etag === null) throw new Error(`Watermark logo not found: ${WATERMARK_BUCKET}/${WATERMARK_LOGO_KEY}`);

    if (cachedLogo?.etag !== etag) {
        cachedLogo = { data: await downloadBuffer(WATERMARK_BUCKET, WATERMARK_LOGO_KEY), etag };
    }
    return cachedLogo.data;
}

/** Scales the logo for a picture or video frame of the given size. */
export async function renderOverlay(logo: Buffer, width: number, height: number): Promise<Buffer> {
    const size = Math.round(Math.min(width, height) * LOGO_SIZE_RATIO);
    return sharp(logo, { sequentialRead: true })
        .resize(size, size, { fit: 'inside', withoutEnlargement: false })
        .ensureAlpha(LOGO_OPACITY)
        .png()
        .toBuffer();
}

/** PNG, WebP and GIF keep their format. Everything else becomes JPEG. */
export async function watermarkImage(image: Buffer, logo: Buffer): Promise<WatermarkedImage> {
    const picture = sharp(image, { failOn: 'none', limitInputPixels: MAX_INPUT_PIXELS, sequentialRead: true });
    const { width, height, format } = await picture.metadata();
    if (!width || !height) throw new Error('Could not determine image dimensions');

    const marked = picture.composite([{ input: await renderOverlay(logo, width, height), gravity: 'center' }]);
    switch (format) {
        case 'png':
            return { data: await marked.png({ compressionLevel: 6 }).toBuffer(), contentType: 'image/png' };
        case 'webp':
            return { data: await marked.webp({ quality: 90 }).toBuffer(), contentType: 'image/webp' };
        case 'gif':
            return { data: await marked.gif().toBuffer(), contentType: 'image/gif' };
        default:
            return { data: await marked.jpeg({ quality: 90 }).toBuffer(), contentType: 'image/jpeg' };
    }
}
