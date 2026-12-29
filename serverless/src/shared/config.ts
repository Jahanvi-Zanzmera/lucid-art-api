/**
 * Shared configuration and constants for watermarking
 */

// Environment variables
export const WATERMARK_BUCKET = process.env.WATERMARK_BUCKET || process.env.BUCKET_NAME || 'buck-lucid-ai';
export const WATERMARK_PREFIX = process.env.WATERMARK_PREFIX || 'watermarked/';
export const WATERMARK_LOGO_KEY = process.env.WATERMARK_LOGO_KEY || 'assets/logo.png';
export const WATERMARK_TEXT = process.env.WATERMARK_TEXT || 'LUCID ART';

// Watermark settings - PERCENTAGE-BASED for better visibility
export const WATERMARK_LOGO_SIZE_RATIO = 0.40; // 40% of the smaller dimension (width or height)
export const WATERMARK_LOGO_OPACITY = 0.65; // Reduced opacity for better visibility

// Image file extensions
export const IMAGE_EXTENSIONS = [
    '.jpg', '.jpeg', '.png', '.webp', '.bmp',
    '.tiff', '.tif', '.ico', '.svg', '.heic',
    '.heif', '.avif', '.jfif', '.gif'
];

// Video file extensions
export const VIDEO_EXTENSIONS = [
    '.mp4', '.mov', '.avi', '.mkv', '.webm',
    '.flv', '.wmv', '.m4v', '.3gp', '.ogv'
];

/**
 * Check if file is an image based on extension
 */
export function isImageFile(key: string): boolean {
    const lower = key.toLowerCase();
    return IMAGE_EXTENSIONS.some(ext => lower.endsWith(ext));
}

/**
 * Check if file is a video based on extension
 */
export function isVideoFile(key: string): boolean {
    const lower = key.toLowerCase();
    return VIDEO_EXTENSIONS.some(ext => lower.endsWith(ext));
}

/**
 * Get content type from file key for images
 */
export function getContentTypeFromKey(key: string): string {
    const lower = key.toLowerCase();
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.bmp')) return 'image/bmp';
    if (lower.endsWith('.tiff') || lower.endsWith('.tif')) return 'image/tiff';
    if (lower.endsWith('.ico')) return 'image/x-icon';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.heic')) return 'image/heic';
    if (lower.endsWith('.heif')) return 'image/heif';
    if (lower.endsWith('.avif')) return 'image/avif';
    if (lower.endsWith('.gif')) return 'image/gif';
    return 'image/jpeg';
}

/**
 * Get content type from file key for videos
 */
export function getVideoContentTypeFromKey(key: string): string {
    const lower = key.toLowerCase();
    if (lower.endsWith('.mp4')) return 'video/mp4';
    if (lower.endsWith('.mov')) return 'video/quicktime';
    if (lower.endsWith('.avi')) return 'video/x-msvideo';
    if (lower.endsWith('.mkv')) return 'video/x-matroska';
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.flv')) return 'video/x-flv';
    if (lower.endsWith('.wmv')) return 'video/x-ms-wmv';
    if (lower.endsWith('.m4v')) return 'video/x-m4v';
    if (lower.endsWith('.3gp')) return 'video/3gpp';
    if (lower.endsWith('.ogv')) return 'video/ogg';
    return 'video/mp4';
}

/**
 * Check if file should be skipped (already watermarked or in excluded folders)
 */
export function shouldSkipFile(key: string, watermarkPrefix: string): boolean {
    // Skip if already watermarked
    if (key.startsWith(watermarkPrefix)) {
        console.log(`[WATERMARK] Skipping - already watermarked: ${key}`);
        return true;
    }

    // Skip assets folder
    if (key.startsWith('assets/')) {
        console.log(`[WATERMARK] Skipping - assets folder: ${key}`);
        return true;
    }

    return false;
}
