import mongoose from 'mongoose';

/** Lambda containers are reused, so an open connection is too. */
async function connectToDatabase(): Promise<void> {
    if (mongoose.connection.readyState === 1) return;
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI environment variable is not set');

    await mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
    });
}

/** Only the fields this service reads or writes. The API owns the full schema. */
const ArtworkSchema = new mongoose.Schema({
    assets: [{ key: String, watermarkedKey: String, watermarkedUrl: String }],
}, { timestamps: true });

const Artwork = mongoose.models.Artwork || mongoose.model('Artwork', ArtworkSchema);

/** Returns false when no artwork uses the asset yet. The API then finds the file itself later. */
export async function saveWatermarkedUrl(assetKey: string, watermarkedKey: string, watermarkedUrl: string): Promise<boolean> {
    await connectToDatabase();
    const result = await Artwork.updateOne(
        { 'assets.key': assetKey },
        { $set: { 'assets.$.watermarkedUrl': watermarkedUrl, 'assets.$.watermarkedKey': watermarkedKey } },
    );
    return result.matchedCount > 0;
}
