/** Settings shared by the image and video handlers. */
export const REGION = process.env.REGION || 'us-west-2';
export const WATERMARK_BUCKET = process.env.WATERMARK_BUCKET || process.env.BUCKET_NAME || 'buck-lucid-ai';
export const WATERMARK_PREFIX = process.env.WATERMARK_PREFIX || 'watermarked/';
export const WATERMARK_LOGO_KEY = process.env.WATERMARK_LOGO_KEY || 'assets/logo.png';

const IMAGE_EXTENSIONS = [
    '.jpg', '.jpeg', '.png', '.webp', '.bmp',
    '.tiff', '.tif', '.ico', '.svg', '.heic',
    '.heif', '.avif', '.jfif', '.gif',
];

const VIDEO_EXTENSIONS = [
    '.mp4', '.mov', '.avi', '.mkv', '.webm',
    '.flv', '.wmv', '.m4v', '.3gp', '.ogv',
];

const hasExtension = (key: string, extensions: string[]) =>
    extensions.some(extension => key.toLowerCase().endsWith(extension));

export const isImageFile = (key: string): boolean => hasExtension(key, IMAGE_EXTENSIONS);
export const isVideoFile = (key: string): boolean => hasExtension(key, VIDEO_EXTENSIONS);

/** Output of this service and static assets must not be watermarked again. */
export const shouldSkipFile = (key: string): boolean =>
    key.startsWith(WATERMARK_PREFIX) || key.startsWith('assets/');
