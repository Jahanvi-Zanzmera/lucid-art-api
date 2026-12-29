/**
 * Script to add unique IDs to all artwork assets
 *
 * This script updates all artworks in the database, ensuring that every asset
 * in the 'assets' array has a unique _id.
 *
 * Run with: npx ts-node src/scripts/migrate-asset-ids.ts
 *
 * Options:
 *   --dry-run    Show what would be updated without making changes
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import ArtworkModel from '../model/artwork.model';

// Load environment variables
dotenv.config();

// Parse command line arguments
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');

// Connect to MongoDB
const connectDB = async () => {
    try {
        const mongoURI = process.env.MONGODB_URI || '';
        if (!mongoURI) {
            throw new Error('MONGODB_URI not found in environment variables');
        }

        await mongoose.connect(mongoURI);
        console.log('MongoDB connected successfully');
    } catch (error) {
        console.error('MongoDB connection error:', error);
        process.exit(1);
    }
};

// Main function to migrate asset IDs
const migrateAssetIds = async () => {
    try {
        console.log('='.repeat(60));
        console.log('Artwork Asset ID Migration Script');
        console.log('='.repeat(60));
        console.log(`Mode: ${dryRun ? 'DRY RUN (no changes will be made)' : 'LIVE'}`);
        console.log('='.repeat(60));

        // Find all artworks that have assets
        // Use .lean() to get raw objects. If we don't use lean(), Mongoose might automatically 
        // generate _ids for the subdocuments in memory because of the new schema definition,
        // masking the fact that they are missing in the database.
        const artworks = await ArtworkModel.find({ assets: { $exists: true, $not: { $size: 0 } } }).lean();
        console.log(`\nFound ${artworks.length} artworks with assets to check/update`);

        let updatedCount = 0;
        let assetsUpdatedCount = 0;

        for (const artwork of artworks) {
            let artworkNeedsUpdate = false;
            let artworkAssetsUpdated = 0;

            if (!artwork.assets) continue;

            const updatedAssets = artwork.assets.map((asset: any) => {
                if (!asset._id && !asset.id) {
                    artworkNeedsUpdate = true;
                    artworkAssetsUpdated++;
                    // Create new object with _id if missing
                    return {
                        ...asset,
                        _id: new mongoose.Types.ObjectId()
                    };
                }
                return asset;
            });

            if (artworkNeedsUpdate) {
                if (dryRun) {
                    console.log(`  [DRY RUN] Would update "${artwork.title}" (ID: ${artwork._id}):`);
                    console.log(`    - Generating IDs for ${artworkAssetsUpdated} assets`);
                } else {
                    // Update the artwork with new assets array containing IDs
                    // We use updateOne instead of save() to avoid potential validation issues with other fields
                    // keeping strictly to updating assets
                    await ArtworkModel.updateOne(
                        { _id: artwork._id },
                        { $set: { assets: updatedAssets } }
                    );
                    process.stdout.write('.'); // Progress indicator
                }
                updatedCount++;
                assetsUpdatedCount += artworkAssetsUpdated;
            }
        }

        console.log('\n\n' + '='.repeat(60));
        console.log('Summary:');
        console.log('='.repeat(60));
        console.log(`Total artworks checked: ${artworks.length}`);

        if (dryRun) {
            console.log(`Artworks requiring updates: ${updatedCount}`);
            console.log(`Total assets needing IDs: ${assetsUpdatedCount}`);
            console.log('\n[DRY RUN] No changes were made. Run without --dry-run to apply changes.');
        } else {
            console.log(`Artworks updated: ${updatedCount}`);
            console.log(`Total assets assigned new IDs: ${assetsUpdatedCount}`);
            console.log('\n✓ Migration completed successfully');
        }

    } catch (error) {
        console.error('Error migrating asset IDs:', error);
        throw error;
    } finally {
        await mongoose.disconnect();
        console.log('\nMongoDB disconnected');
    }
};

// Run the script
(async () => {
    console.log('\nStarting asset ID migration script...\n');
    await connectDB();
    await migrateAssetIds();
})();
