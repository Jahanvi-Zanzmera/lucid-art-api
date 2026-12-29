import { AssetTechnicalMetadata } from '../../interface/artwork.interface';

/**
 * Extract technical metadata from an image buffer
 * This extracts basic info like dimensions from the file header without needing sharp
 * For more detailed metadata (DPI, color space), use extractDetailedImageMetadata with sharp
 * @param buffer The image file buffer
 * @param mimeType The MIME type of the image
 * @returns Technical metadata object
 */
export function extractBasicImageMetadata(buffer: Buffer, mimeType: string): AssetTechnicalMetadata {
    const metadata: AssetTechnicalMetadata = {
        format: mimeType.split('/')[1]?.toUpperCase() || 'UNKNOWN',
    };

    try {
        // Extract dimensions from common image formats by reading file headers
        if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
            const jpegInfo = extractJpegInfo(buffer);
            if (jpegInfo) {
                metadata.width = jpegInfo.width;
                metadata.height = jpegInfo.height;
                metadata.dpi = jpegInfo.dpi;
                metadata.colorSpace = jpegInfo.colorSpace;
            }
        } else if (mimeType === 'image/png') {
            const pngInfo = extractPngInfo(buffer);
            if (pngInfo) {
                metadata.width = pngInfo.width;
                metadata.height = pngInfo.height;
                metadata.dpi = pngInfo.dpi;
                metadata.hasAlpha = pngInfo.hasAlpha;
                metadata.colorSpace = pngInfo.colorSpace;
            }
        } else if (mimeType === 'image/webp') {
            const webpInfo = extractWebpInfo(buffer);
            if (webpInfo) {
                metadata.width = webpInfo.width;
                metadata.height = webpInfo.height;
            }
        } else if (mimeType === 'image/gif') {
            const gifInfo = extractGifInfo(buffer);
            if (gifInfo) {
                metadata.width = gifInfo.width;
                metadata.height = gifInfo.height;
            }
        }
    } catch (error) {
        console.error('Error extracting image metadata:', error);
    }

    return metadata;
}

/**
 * Extract JPEG image info from buffer header
 */
function extractJpegInfo(buffer: Buffer): { width: number; height: number; dpi?: number; colorSpace?: string } | null {
    try {
        // JPEG starts with FF D8
        if (buffer[0] !== 0xFF || buffer[1] !== 0xD8) return null;

        let offset = 2;
        let width = 0;
        let height = 0;
        let dpi: number | undefined;
        let colorSpace: string | undefined;

        while (offset < buffer.length - 1) {
            if (buffer[offset] !== 0xFF) {
                offset++;
                continue;
            }

            const marker = buffer[offset + 1];

            // SOF markers (Start Of Frame) - contain dimensions
            if ((marker >= 0xC0 && marker <= 0xC3) || (marker >= 0xC5 && marker <= 0xC7) ||
                (marker >= 0xC9 && marker <= 0xCB) || (marker >= 0xCD && marker <= 0xCF)) {
                if (offset + 9 < buffer.length) {
                    height = buffer.readUInt16BE(offset + 5);
                    width = buffer.readUInt16BE(offset + 7);
                    const components = buffer[offset + 9];
                    colorSpace = components === 1 ? 'Grayscale' : components === 3 ? 'RGB' : components === 4 ? 'CMYK' : 'RGB';
                }
            }

            // APP0 (JFIF) - contains DPI info
            if (marker === 0xE0) {
                const length = buffer.readUInt16BE(offset + 2);
                if (offset + 14 < buffer.length) {
                    const units = buffer[offset + 11];
                    const xDensity = buffer.readUInt16BE(offset + 12);
                    // units: 0 = no units, 1 = pixels per inch, 2 = pixels per cm
                    if (units === 1) {
                        dpi = xDensity;
                    } else if (units === 2) {
                        dpi = Math.round(xDensity * 2.54); // Convert cm to inch
                    }
                }
                offset += 2 + length;
                continue;
            }

            // End of image
            if (marker === 0xD9) break;

            // Skip to next marker
            if (offset + 3 < buffer.length) {
                const length = buffer.readUInt16BE(offset + 2);
                offset += 2 + length;
            } else {
                break;
            }
        }

        if (width > 0 && height > 0) {
            return { width, height, dpi, colorSpace };
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Extract PNG image info from buffer header
 */
function extractPngInfo(buffer: Buffer): { width: number; height: number; dpi?: number; hasAlpha?: boolean; colorSpace?: string } | null {
    try {
        // PNG signature: 89 50 4E 47 0D 0A 1A 0A
        if (buffer[0] !== 0x89 || buffer[1] !== 0x50 || buffer[2] !== 0x4E || buffer[3] !== 0x47) return null;

        // IHDR chunk starts at offset 8
        const width = buffer.readUInt32BE(16);
        const height = buffer.readUInt32BE(20);
        const colorType = buffer[25];

        // Color type: 0=grayscale, 2=RGB, 3=indexed, 4=grayscale+alpha, 6=RGBA
        const hasAlpha = colorType === 4 || colorType === 6;
        let colorSpace = 'RGB';
        if (colorType === 0 || colorType === 4) colorSpace = 'Grayscale';
        else if (colorType === 3) colorSpace = 'Indexed';

        // Look for pHYs chunk for DPI
        let dpi: number | undefined;
        let offset = 8;
        while (offset < buffer.length - 12) {
            const chunkLength = buffer.readUInt32BE(offset);
            const chunkType = buffer.toString('ascii', offset + 4, offset + 8);

            if (chunkType === 'pHYs' && offset + 12 + 9 <= buffer.length) {
                const xPixelsPerUnit = buffer.readUInt32BE(offset + 8);
                const unit = buffer[offset + 16];
                if (unit === 1) { // meters
                    dpi = Math.round(xPixelsPerUnit / 39.3701); // Convert to inches
                }
                break;
            }

            if (chunkType === 'IEND') break;
            offset += 12 + chunkLength;
        }

        return { width, height, dpi, hasAlpha, colorSpace };
    } catch {
        return null;
    }
}

/**
 * Extract WebP image info from buffer header
 */
function extractWebpInfo(buffer: Buffer): { width: number; height: number } | null {
    try {
        // WebP signature: RIFF....WEBP
        if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') return null;

        // Check for VP8 chunk (lossy) or VP8L chunk (lossless)
        const chunkType = buffer.toString('ascii', 12, 16);

        if (chunkType === 'VP8 ') {
            // Lossy WebP - dimensions at offset 26-29
            if (buffer.length > 29) {
                const width = buffer.readUInt16LE(26) & 0x3FFF;
                const height = buffer.readUInt16LE(28) & 0x3FFF;
                return { width, height };
            }
        } else if (chunkType === 'VP8L') {
            // Lossless WebP - dimensions encoded in first 4 bytes after signature
            if (buffer.length > 24) {
                const signature = buffer.readUInt32LE(21);
                const width = (signature & 0x3FFF) + 1;
                const height = ((signature >> 14) & 0x3FFF) + 1;
                return { width, height };
            }
        } else if (chunkType === 'VP8X') {
            // Extended WebP - dimensions at offset 24-29
            if (buffer.length > 29) {
                const width = (buffer.readUIntLE(24, 3) & 0xFFFFFF) + 1;
                const height = (buffer.readUIntLE(27, 3) & 0xFFFFFF) + 1;
                return { width, height };
            }
        }

        return null;
    } catch {
        return null;
    }
}

/**
 * Extract GIF image info from buffer header
 */
function extractGifInfo(buffer: Buffer): { width: number; height: number } | null {
    try {
        // GIF signature: GIF87a or GIF89a
        const signature = buffer.toString('ascii', 0, 6);
        if (signature !== 'GIF87a' && signature !== 'GIF89a') return null;

        const width = buffer.readUInt16LE(6);
        const height = buffer.readUInt16LE(8);

        return { width, height };
    } catch {
        return null;
    }
}

/**
 * Extract basic video metadata from buffer
 * Note: Full video metadata extraction requires ffprobe which runs in Lambda
 * This provides basic info from container headers
 */
export function extractBasicVideoMetadata(buffer: Buffer, mimeType: string): AssetTechnicalMetadata {
    const metadata: AssetTechnicalMetadata = {
        format: mimeType.split('/')[1]?.toUpperCase() || 'UNKNOWN',
    };

    try {
        // MP4/MOV files start with ftyp box
        if (mimeType === 'video/mp4' || mimeType === 'video/quicktime') {
            const mp4Info = extractMp4Info(buffer);
            if (mp4Info) {
                metadata.width = mp4Info.width;
                metadata.height = mp4Info.height;
                metadata.codec = mp4Info.codec;
            }
        }
    } catch (error) {
        console.error('Error extracting video metadata:', error);
    }

    return metadata;
}

/**
 * Extract basic MP4/MOV info from buffer
 */
function extractMp4Info(buffer: Buffer): { width?: number; height?: number; codec?: string } | null {
    try {
        // Look for ftyp box to confirm it's MP4/MOV
        if (buffer.toString('ascii', 4, 8) !== 'ftyp') return null;

        // For full metadata, we'd need to parse the moov/trak/mdia/minf/stbl/stsd boxes
        // This is complex, so we'll just identify the codec from ftyp
        const brand = buffer.toString('ascii', 8, 12);
        let codec = 'H.264'; // Default assumption

        if (brand === 'isom' || brand === 'mp41' || brand === 'mp42') {
            codec = 'H.264';
        } else if (brand === 'hvc1' || brand === 'hev1') {
            codec = 'H.265/HEVC';
        } else if (brand === 'av01') {
            codec = 'AV1';
        }

        return { codec };
    } catch {
        return null;
    }
}
