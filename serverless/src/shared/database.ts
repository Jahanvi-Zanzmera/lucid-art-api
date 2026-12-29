import mongoose from 'mongoose';

// MongoDB connection string from environment
const MONGODB_URI = process.env.MONGODB_URI || '';

// Cache the connection
let cachedConnection: typeof mongoose | null = null;

/**
 * Connect to MongoDB (with connection caching for Lambda)
 */
export async function connectToDatabase(): Promise<typeof mongoose> {
    if (cachedConnection && cachedConnection.connection.readyState === 1) {
        console.log('[DB] Using cached MongoDB connection');
        return cachedConnection;
    }

    if (!MONGODB_URI) {
        throw new Error('MONGODB_URI environment variable is not set');
    }

    console.log('[DB] Creating new MongoDB connection...');

    try {
        const connection = await mongoose.connect(MONGODB_URI, {
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
        });

        cachedConnection = connection;
        console.log('[DB] MongoDB connected successfully');
        return connection;
    } catch (error) {
        console.error('[DB] MongoDB connection error:', error);
        throw error;
    }
}

/**
 * Artwork Asset Schema (minimal - just what we need)
 */
const ArtworkAssetSchema = new mongoose.Schema({
    type: String,
    key: String,
    url: String,
    mimeType: String,
    width: Number,
    height: Number,
    durationSeconds: Number,
    thumbnailUrl: String,
    sizeBytes: Number,
    checksum: String,
    originalFilename: String,
    watermarkedKey: String,
    watermarkedUrl: String,
    technicalMetadata: mongoose.Schema.Types.Mixed,
    metadata: mongoose.Schema.Types.Mixed,
}, { _id: true });

/**
 * Artwork Model (minimal - just what we need)
 */
const ArtworkSchema = new mongoose.Schema({
    artistId: mongoose.Schema.Types.ObjectId,
    title: String,
    assets: [ArtworkAssetSchema],
    status: String,
}, { timestamps: true });

// Use existing model if already compiled, otherwise create new one
export const Artwork = mongoose.models.Artwork || mongoose.model('Artwork', ArtworkSchema);

/**
 * Update watermarkedUrl for a specific asset in an artwork
 */
export async function updateArtworkWatermarkedUrl(
    assetKey: string,
    watermarkedKey: string,
    watermarkedUrl: string
): Promise<boolean> {
    try {
        await connectToDatabase();

        console.log(`[DB] Updating watermarkedUrl for asset: ${assetKey}`);
        console.log(`[DB] Watermarked key: ${watermarkedKey}`);
        console.log(`[DB] Watermarked URL: ${watermarkedUrl}`);

        // Find artwork that contains this asset
        const artwork = await Artwork.findOne({
            'assets.key': assetKey
        });

        if (!artwork) {
            console.warn(`[DB] No artwork found with asset key: ${assetKey}`);
            return false;
        }

        console.log(`[DB] Found artwork: ${artwork._id}`);

        // Find the asset index
        const assetIndex = artwork.assets.findIndex((asset: any) => asset.key === assetKey);

        if (assetIndex === -1) {
            console.warn(`[DB] Asset not found in artwork: ${assetKey}`);
            return false;
        }

        console.log(`[DB] Found asset at index: ${assetIndex}`);

        // Update the specific asset's watermarkedUrl
        const updatePath = `assets.${assetIndex}.watermarkedUrl`;
        const updateKeyPath = `assets.${assetIndex}.watermarkedKey`;

        const result = await Artwork.updateOne(
            { _id: artwork._id },
            {
                $set: {
                    [updatePath]: watermarkedUrl,
                    [updateKeyPath]: watermarkedKey
                }
            }
        );

        if (result.modifiedCount > 0) {
            console.log(`[DB] ✓ Successfully updated watermarkedUrl for artwork ${artwork._id}, asset ${assetIndex}`);
            return true;
        } else {
            console.warn(`[DB] No changes made to artwork ${artwork._id}`);
            return false;
        }
    } catch (error) {
        console.error('[DB] Error updating watermarkedUrl:', error);
        return false;
    }
}
