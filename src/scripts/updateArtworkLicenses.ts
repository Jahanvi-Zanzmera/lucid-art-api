/**
 * Script to update all artworks with license and licenseTypes fields
 * 
 * This script updates all artworks in the database with:
 * - license: Array of ObjectIds
 * - licenseTypes: Array of license type strings
 * 
 * Run with: npx ts-node src/scripts/updateArtworkLicenses.ts
 * 
 * Options:
 *   --dry-run    Show what would be updated without making changes
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Artwork from '../model/artwork.model';

// Load environment variables
dotenv.config();

// Parse command line arguments
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');

// License ObjectIds to set for all artworks
const LICENSE_IDS = [
    '68ff2eb306ed07212f6e1dda',
    '68ff1c96d5a71d28a20eae7a',
    '694bdc81e6c4d714f50eac65'
];

// License types to set for all artworks
const LICENSE_TYPES = [
    'non-exclusive commercial',
    'personal',
    'editorial'
];

// Convert string IDs to ObjectIds
const licenseObjectIds = LICENSE_IDS.map(id => new mongoose.Types.ObjectId(id));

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

// Main function to update artwork licenses
const updateArtworkLicenses = async () => {
    try {
        console.log('='.repeat(60));
        console.log('Artwork License Update Script');
        console.log('='.repeat(60));
        console.log(`Mode: ${dryRun ? 'DRY RUN (no changes will be made)' : 'LIVE'}`);
        console.log('='.repeat(60));
        console.log(`License IDs to set: ${LICENSE_IDS.join(', ')}`);
        console.log(`License Types to set: ${LICENSE_TYPES.join(', ')}`);
        console.log('='.repeat(60));

        // Get count of all artworks
        const totalArtworks = await Artwork.countDocuments();
        console.log(`\nFound ${totalArtworks} artworks to update`);

        if (totalArtworks === 0) {
            console.log('No artworks found in database.');
            return;
        }

        if (dryRun) {
            // In dry run, show sample of what would be updated
            const sampleArtworks = await Artwork.find().select('_id title license licenseTypes').limit(5).lean();
            console.log(`\nSample of artworks that would be updated (showing first 5):`);
            for (const artwork of sampleArtworks) {
                const currentLicenseIds = Array.isArray(artwork.license) ? artwork.license.map((id: any) => id.toString()) : [];
                const currentLicenseTypes = artwork.licenseTypes || [];
                console.log(`  [DRY RUN] Would update "${artwork.title}" (ID: ${artwork._id}):`);
                console.log(`    - license: ${JSON.stringify(currentLicenseIds)} → ${JSON.stringify(LICENSE_IDS)}`);
                console.log(`    - licenseTypes: ${JSON.stringify(currentLicenseTypes)} → ${JSON.stringify(LICENSE_TYPES)}`);
            }
            if (totalArtworks > 5) {
                console.log(`  ... and ${totalArtworks - 5} more artworks`);
            }
        } else {
            // Update ALL artworks using updateMany for better performance
            console.log('\nUpdating all artworks...');
            const result = await Artwork.updateMany(
                {}, // Empty filter = update all documents
                {
                    $set: {
                        license: licenseObjectIds,
                        licenseTypes: LICENSE_TYPES
                    }
                }
            );

            console.log(`\n✓ Successfully updated ${result.modifiedCount} out of ${result.matchedCount} artworks`);

            // Verify the update
            const verifyCount = await Artwork.countDocuments({
                license: { $size: LICENSE_IDS.length },
                licenseTypes: { $size: LICENSE_TYPES.length }
            });
            console.log(`✓ Verification: ${verifyCount} artworks now have the correct license fields`);
        }

        console.log('\n' + '='.repeat(60));
        console.log('Summary:');
        console.log('='.repeat(60));
        console.log(`Total artworks in database: ${totalArtworks}`);
        if (!dryRun) {
            console.log(`Artworks updated: ${totalArtworks}`);
        }
        if (dryRun) {
            console.log('\n[DRY RUN] No changes were made. Run without --dry-run to apply changes.');
        }
    } catch (error) {
        console.error('Error updating artwork licenses:', error);
        throw error;
    } finally {
        // Disconnect from MongoDB
        await mongoose.disconnect();
        console.log('\nMongoDB disconnected');
    }
};

// Run the script
(async () => {
    console.log('\nStarting artwork license update script...\n');
    await connectDB();
    await updateArtworkLicenses();
})();

