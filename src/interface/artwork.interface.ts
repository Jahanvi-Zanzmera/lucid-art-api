import { Types } from 'mongoose';
export type ArtworkStatus = 'draft' | 'published' | 'archived' | 'flagged' | 'removed';

export interface LicenseOptions {
    type: string;
    price: number;
    currency: string; // e.g., USD, EUR
}

export type AssetType = 'image' | 'video';

/**
 * Technical metadata extracted from image/video files
 */
export interface AssetTechnicalMetadata {
    // Image dimensions
    width?: number;
    height?: number;
    // Resolution info
    dpi?: number; // dots per inch (e.g., 72, 300)
    ppi?: number; // pixels per inch (same as dpi for digital)
    // Color information
    colorSpace?: string; // RGB, CMYK, sRGB, Adobe RGB, etc.
    colorDepth?: number; // bits per channel (8, 16, etc.)
    hasAlpha?: boolean; // transparency channel
    // Format details
    format?: string; // JPEG, PNG, WEBP, etc.
    compression?: string; // lossy, lossless
    // Video-specific
    frameRate?: number; // fps for videos
    bitRate?: number; // kbps for videos
    codec?: string; // video codec (h264, h265, etc.)
    audioCodec?: string; // audio codec if present
    // EXIF data (for photos)
    camera?: string;
    lens?: string;
    iso?: number;
    aperture?: string;
    shutterSpeed?: string;
    dateTaken?: Date;
}

export interface ArtworkAsset {
    type: AssetType; // image or video
    key: string; // storage key (e.g., S3 key)
    url?: string; // optional CDN URL
    mimeType?: string;
    width?: number; // for images/videos
    height?: number; // for images/videos
    durationSeconds?: number; // for videos
    thumbnailUrl?: string; // preview/thumbnail
    sizeBytes?: number;
    checksum?: string; // e.g., md5/sha256 for integrity
    originalFilename?: string;
    watermarkedKey?: string; // key for watermarked version
    watermarkedUrl?: string; // URL for watermarked version
    // Technical metadata extracted from the file
    technicalMetadata?: AssetTechnicalMetadata;
    metadata?: {
        artistId?: string;
        artworkId?: string;
        [key: string]: any;
    };
}

export type ArtworkOrientation = 'landscape - 16:9' | 'Portrait - 9:16' | 'Square - 1:1';

// Model type options (matching frontend)
export type ModelType = 'real-human-animal' | 'ai-generated-human-animal' | 'based-on-real-people' | 'mixed';

// File size/resolution options (matching frontend)
export type FileSizeOption = 'high-resolution-300ppi' | 'low-resolution-72ppi';

export interface IArtwork {
    id: string; // mirror of _id as string
    artistId: Types.ObjectId; // ref → Users
    title: string;
    description?: string;
    categories?: string[];
    tags?: string[];
    assets: ArtworkAsset[]; // multiple assets (images and/or videos)
    primaryAssetIndex?: number; // which asset is the cover/primary
    // Fields from frontend form
    orientation?: string[]; // landscape, portrait, square, panorama
    license?: string; // License ObjectId references
    licenseTypes?: string[]; // Denormalized: ['personal', 'commercial', 'exclusive'] for fast filtering
    style?: string[]; // Realistic, Abstract, Minimalist, etc.
    mood?: string[]; // Happy, Sad, Energetic, etc.
    // NEW: Model/subject type (real human, AI generated, etc.)
    // Named 'subjectModel' to avoid conflict with Mongoose's 'model' property
    subjectModel?: string[]; // real-human-animal, ai-generated-human-animal, based-on-real-people, mixed
    // NEW: Available file size/resolution
    fileSize?: string; // high-resolution-300ppi, low-resolution-72ppi
    // NEW: Tools used to create the artwork
    toolsUsed?: string; // Free text: "Midjourney, Photoshop, Blender"
    // NEW: Real person/talent info (required when subjectModel includes "mixed")
    realPersonTalent?: string; // Description of real person/talent used
    projectId?: Types.ObjectId; // ref → Projects (add to project)
    // Deprecated legacy fields (kept for backward compatibility)
    fileLocation?: string; // legacy single file key
    previewUrl?: string; // legacy preview
    resolution?: string; // legacy resolution string
    status: ArtworkStatus;
    licenseOptions?: LicenseOptions;
    allowPrint?: boolean;
    minPrintPrice?: number;
    viewsCount: number;
    savesCount: number;
    createdAt: Date;
    updatedAt: Date;
}