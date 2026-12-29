
import mongoose, { Schema, Document, Model } from 'mongoose';
import { IArtwork, ArtworkStatus, LicenseOptions, ArtworkOrientation, AssetTechnicalMetadata } from '@interface/artwork.interface';

interface IArtworkDocument extends Omit<IArtwork, 'id'>, Document { }

const LicenseOptionsSchema = new Schema<LicenseOptions>({
    type: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true }
}, { _id: false, id: false });

// Technical metadata schema for extracted image/video info
const TechnicalMetadataSchema = new Schema<AssetTechnicalMetadata>({
    // Image dimensions
    width: { type: Number, min: 0 },
    height: { type: Number, min: 0 },
    // Resolution info
    dpi: { type: Number, min: 0 },
    ppi: { type: Number, min: 0 },
    // Color information
    colorSpace: { type: String }, // RGB, CMYK, sRGB, etc.
    colorDepth: { type: Number, min: 0 },
    hasAlpha: { type: Boolean },
    // Format details
    format: { type: String },
    compression: { type: String },
    // Video-specific
    frameRate: { type: Number, min: 0 },
    bitRate: { type: Number, min: 0 },
    codec: { type: String },
    audioCodec: { type: String },
    // EXIF data
    camera: { type: String },
    lens: { type: String },
    iso: { type: Number },
    aperture: { type: String },
    shutterSpeed: { type: String },
    dateTaken: { type: Date },
}, { _id: false, id: false });

// Asset schema to support multiple images/videos per artwork
const ArtworkAssetSchema = new Schema({
    type: { type: String, enum: ['image', 'video'], required: true },
    key: { type: String, required: true },
    url: { type: String },
    mimeType: { type: String },
    width: { type: Number, min: 0 },
    height: { type: Number, min: 0 },
    durationSeconds: { type: Number, min: 0 },
    thumbnailUrl: { type: String },
    sizeBytes: { type: Number, min: 0 },
    checksum: { type: String },
    originalFilename: { type: String },
    watermarkedKey: { type: String }, // Key for watermarked version
    watermarkedUrl: { type: String }, // URL for watermarked version
    technicalMetadata: { type: TechnicalMetadataSchema }, // Extracted technical info (dpi, colorSpace, etc.)
    metadata: { type: Schema.Types.Mixed }, // Store additional metadata
}, { _id: true, id: true });

const ArtworkSchema = new Schema<IArtworkDocument>({
    artistId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    title: { type: String, required: true, trim: true },
    description: { type: String },
    categories: { type: [String], default: [] },
    tags: { type: [String], default: [] },
    assets: { type: [ArtworkAssetSchema], default: [] },
    primaryAssetIndex: { type: Number, min: 0 },
    orientation: { type: [String], required: false },
    license: { type: [Schema.Types.ObjectId], ref: 'License', required: false, default: [] },
    licenseTypes: { type: [String], default: [] },
    style: { type: [String], default: [] },
    mood: { type: [String], default: [] },
    subjectModel: { type: [String], default: [] },
    fileSize: { type: String },
    toolsUsed: { type: String },
    realPersonTalent: { type: String },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: false },
    fileLocation: { type: String },
    previewUrl: { type: String },
    resolution: { type: String },
    status: { type: String, enum: ['draft', 'published', 'archived', 'flagged', 'removed'] satisfies ArtworkStatus[], default: 'draft', required: true },
    licenseOptions: { type: LicenseOptionsSchema },
    allowPrint: { type: Boolean, default: false },
    minPrintPrice: { type: Number, min: 0 },
    viewsCount: { type: Number, default: 0 },
    savesCount: { type: Number, default: 0 },
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_doc: any, ret: any) => {
            if (ret && ret._id) {
                ret.id = ret._id.toString();
                delete ret._id;
            }
            if (ret && ('__v' in ret)) {
                delete ret.__v;
            }
            return ret;
        }
    },
    toObject: { virtuals: true }
});

// Indexes for common queries and search
ArtworkSchema.index({ artistId: 1, status: 1 });
ArtworkSchema.index({ artistId: 1, createdAt: -1 }); // For artist's artworks sorted by date
ArtworkSchema.index({ status: 1, orientation: 1 });
ArtworkSchema.index({ status: 1, createdAt: -1 }); // For public listings sorted by date
ArtworkSchema.index({ status: 1, viewsCount: -1 }); // For similar artworks query optimization

// FIXED: Separate single-field indexes instead of compound indexes on array fields
ArtworkSchema.index({ categories: 1 });
ArtworkSchema.index({ tags: 1 });
ArtworkSchema.index({ style: 1 }); // For style-based similarity queries
ArtworkSchema.index({ mood: 1 }); // For mood-based similarity queries
ArtworkSchema.index({ projectId: 1 }); // For project-based queries

// Additional useful indexes for filtering and sorting
ArtworkSchema.index({ createdAt: -1 }); // For sorting by creation date
ArtworkSchema.index({ viewsCount: -1 }); // For sorting by popularity
ArtworkSchema.index({ savesCount: -1 }); // For sorting by saves
ArtworkSchema.index({ license: 1 }); // For filtering by license ID
ArtworkSchema.index({ licenseTypes: 1 }); // For fast filtering by license type (denormalized)

// Enhanced text index for full-text search across multiple fields
// Include tags, categories, style, mood for comprehensive search
try {
    (ArtworkSchema as any).index({
        title: 'text',
        description: 'text',
        tags: 'text',
        categories: 'text',
        style: 'text',
        mood: 'text'
    }, {
        weights: {
            title: 10,      // Highest weight for title matches
            description: 5, // Medium weight for description
            tags: 8,        // High weight for tags
            categories: 6,  // Medium-high weight for categories
            style: 4,       // Medium weight for style
            mood: 3         // Lower weight for mood
        },
        name: 'artwork_text_index'
    });
} catch { /* no-op for types */ }

const ArtworkModel: Model<IArtworkDocument> = mongoose.models.Artwork || mongoose.model<IArtworkDocument>('Artwork', ArtworkSchema);

export default ArtworkModel;

