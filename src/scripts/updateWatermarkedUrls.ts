/**
 * Script to update watermarked URLs for existing artworks
 * 
 * This script:
 * 1. Finds artworks with missing watermarked URLs and adds them
 * 2. Converts existing pre-signed URLs (with X-Amz-* params) to base URLs (non-expiring)
 * 
 * Run with: npx ts-node src/scripts/updateWatermarkedUrls.ts
 * 
 * Options:
 *   --fix-presigned  Also fix existing pre-signed URLs that will expire
 *   --dry-run        Show what would be updated without making changes
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Artwork from '../model/artwork.model';
import { updateWatermarkedUrls, refreshWatermarkedUrls, generateBaseS3Url } from '../service/aws/s3Service';

// Load environment variables
dotenv.config();

// Parse command line arguments
const args = process.argv.slice(2);
const fixPresigned = args.includes('--fix-presigned');
const dryRun = args.includes('--dry-run');

// Connect to MongoDB
const connectDB = async () => {
    try {
        const mongoURI = process.env.MONGODB_URI || '';
        if (!mongoURI) {
            throw new Error('MongoDB URI not found in environment variables');
        }

        await mongoose.connect(mongoURI);
        console.info('MongoDB connected successfully');
    } catch (error) {
        console.error('MongoDB connection error:', error);
        process.exit(1);
    }
};

// Main function to update watermarked URLs
const updateArtworkWatermarkedUrls = async () => {
    try {
        console.info('='.repeat(60));
        console.info('Watermarked URL Update Script');
        console.info('='.repeat(60));
        console.info(`Mode: ${dryRun ? 'DRY RUN (no changes will be made)' : 'LIVE'}`);
        console.info(`Fix pre-signed URLs: ${fixPresigned ? 'YES' : 'NO'}`);
        console.info('='.repeat(60));

        // Build query based on options
        let query: any = {
            'assets.watermarkedKey': { $exists: true }
        };

        if (fixPresigned) {
            // Find artworks with missing URLs OR pre-signed URLs (contain X-Amz-)
            query = {
                'assets.watermarkedKey': { $exists: true },
                $or: [
                    { 'assets.watermarkedUrl': { $in: [null, undefined, ''] } },
                    { 'assets.watermarkedUrl': { $regex: 'X-Amz-' } }
                ]
            };
        } else {
            // Only find artworks with missing watermarked URLs
            query['assets.watermarkedUrl'] = { $in: [null, undefined, ''] };
        }

        const artworks = await Artwork.find(query);

        console.info(`Found ${artworks.length} artworks to process`);

        if (artworks.length === 0) {
            console.info('No artworks need updating.');
            return;
        }

        let updatedCount = 0;
        let totalAssets = 0;
        let totalUpdatedAssets = 0;
        let presignedUrlsFixed = 0;

        // Process artworks in batches to avoid memory issues
        const batchSize = 10;
        for (let i = 0; i < artworks.length; i += batchSize) {
            const batch = artworks.slice(i, i + batchSize);
            console.info(`\nProcessing batch ${Math.floor(i / batchSize) + 1} of ${Math.ceil(artworks.length / batchSize)}`);

            for (const artwork of batch) {
                totalAssets += artwork.assets.length;

                // Store original state to compare
                const originalAssets = JSON.parse(JSON.stringify(artwork.assets));

                // First, fix any pre-signed URLs to base URLs
                let updatedAssets = artwork.assets;
                if (fixPresigned) {
                    updatedAssets = await refreshWatermarkedUrls(artwork.assets);
                }

                // Then, update any missing watermarked URLs
                updatedAssets = await updateWatermarkedUrls(updatedAssets);

                // Count how many assets were updated
                let updatedAssetCount = 0;
                let presignedFixed = 0;
                for (let j = 0; j < updatedAssets.length; j++) {
                    const updated = updatedAssets[j];
                    const original = originalAssets[j];

                    // Check if this asset got a new watermarked URL
                    const hadNoUrl = !original.watermarkedUrl ||
                        (typeof original.watermarkedUrl === 'string' && original.watermarkedUrl.trim() === '');
                    const hadPresignedUrl = original.watermarkedUrl &&
                        typeof original.watermarkedUrl === 'string' &&
                        original.watermarkedUrl.includes('X-Amz-');
                    const nowHasBaseUrl = updated.watermarkedUrl &&
                        typeof updated.watermarkedUrl === 'string' &&
                        !updated.watermarkedUrl.includes('X-Amz-');

                    if (hadNoUrl && nowHasBaseUrl) {
                        updatedAssetCount++;
                    } else if (hadPresignedUrl && nowHasBaseUrl) {
                        presignedFixed++;
                    }
                }

                totalUpdatedAssets += updatedAssetCount;
                presignedUrlsFixed += presignedFixed;

                const hasChanges = updatedAssetCount > 0 || presignedFixed > 0;

                if (hasChanges) {
                    if (dryRun) {
                        console.info(`  [DRY RUN] Would update artwork ${artwork.id}:`);
                        if (updatedAssetCount > 0) {
                            console.info(`    - ${updatedAssetCount} new watermarked URLs`);
                        }
                        if (presignedFixed > 0) {
                            console.info(`    - ${presignedFixed} pre-signed URLs converted to base URLs`);
                        }
                        updatedCount++;
                    } else {
                        // Use findByIdAndUpdate with $set to ensure MongoDB properly updates the nested array
                        const result = await Artwork.findByIdAndUpdate(
                            artwork._id,
                            { $set: { assets: updatedAssets } },
                            { new: true }
                        );

                        if (result) {
                            updatedCount++;
                            console.info(`  ✓ Updated artwork ${artwork.id}:`);
                            if (updatedAssetCount > 0) {
                                console.info(`    - ${updatedAssetCount} new watermarked URLs`);
                            }
                            if (presignedFixed > 0) {
                                console.info(`    - ${presignedFixed} pre-signed URLs converted to base URLs`);
                            }

                            // Verify the save
                            const verifyArtwork = await Artwork.findById(artwork._id).lean();
                            const verifiedCount = verifyArtwork?.assets?.filter((a: any) =>
                                a.watermarkedUrl && !a.watermarkedUrl.includes('X-Amz-')
                            ).length || 0;
                            console.info(`    Verified: ${verifiedCount} base URLs in database`);
                        } else {
                            console.error(`  ✗ Failed to update artwork ${artwork.id}`);
                        }
                    }
                }
            }
        }

        console.info('\n' + '='.repeat(60));
        console.info('Summary:');
        console.info('='.repeat(60));
        console.info(`Total artworks processed: ${artworks.length}`);
        console.info(`Total assets processed: ${totalAssets}`);
        console.info(`Artworks updated: ${updatedCount}`);
        console.info(`New watermarked URLs added: ${totalUpdatedAssets}`);
        if (fixPresigned) {
            console.info(`Pre-signed URLs converted to base URLs: ${presignedUrlsFixed}`);
        }
        if (dryRun) {
            console.info('\n[DRY RUN] No changes were made. Run without --dry-run to apply changes.');
        }
    } catch (error) {
        console.error('Error updating watermarked URLs:', error);
    } finally {
        // Disconnect from MongoDB
        await mongoose.disconnect();
        console.info('\nMongoDB disconnected');
    }
};

// Run the script
(async () => {
    console.info('\nStarting watermarked URL update script...\n');
    await connectDB();
    await updateArtworkWatermarkedUrls();
})();
