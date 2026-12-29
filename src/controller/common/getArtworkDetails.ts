import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import { isSelfOrAdmin } from '../../middleware/utils/authMiddleware';
import { toPublicAsset } from '../../service/artwork/publicAssets';
import mongoose from 'mongoose';
import { getRedisClient } from '../../config/redis';
import { updateWatermarkedUrls } from '../../service/aws/s3Service';

export const invalidateArtworkCache = async (artworkId: string): Promise<void> => {
    const redis = getRedisClient();
    if (redis) {
        try {
            await redis.del(`artwork:details:${artworkId}`);
        } catch (error) {
            console.error('Error invalidating artwork cache:', error);
        }
    }
};

/**
 * Track and increment view count for an artwork
 * Only increments once per user per time window (default: 1 hour) to prevent artificial inflation
 * @param artworkId - The artwork ID
 * @param userId - Optional user ID (if authenticated)
 * @param userIdentifier - Fallback identifier (IP address or session ID) for anonymous users
 */
const VIEW_WINDOW_HOURS = 1; // Time window in hours before same user can increment view count again
const incrementViewCount = async (artworkId: string, userId?: string, userIdentifier?: string): Promise<void> => {
    const redis = getRedisClient();
    if (!redis) {
        // If Redis is not available, just increment (fallback behavior)
        Artwork.findByIdAndUpdate(artworkId, { $inc: { viewsCount: 1 } }, { writeConcern: { w: 0 } })
            .exec()
            .catch(() => { });
        return;
    }

    try {
        // Create a unique identifier for this user/viewer
        // Prefer userId if authenticated, otherwise use userIdentifier (IP or session)
        const viewerId = userId || userIdentifier || 'anonymous';

        // Redis key: artwork:view:{artworkId}:{viewerId}
        const viewKey = `artwork:view:${artworkId}:${viewerId}`;
        const ttlSeconds = VIEW_WINDOW_HOURS * 3600; // Convert hours to seconds

        // Use SET with NX (only set if not exists) and EX (expiration) - atomic operation
        // Returns 'OK' if key was set, null if key already exists
        const result = await redis.set(viewKey, '1', 'EX', ttlSeconds, 'NX');

        // Only increment if the key was successfully set (meaning this is the first view in the time window)
        if (result === 'OK') {
            // Increment the view count in database (non-blocking)
            Artwork.findByIdAndUpdate(artworkId, { $inc: { viewsCount: 1 } }, { writeConcern: { w: 0 } })
                .exec()
                .catch(err => console.error('Error incrementing view count:', err));
        }
        // If result is null, key already exists - user has viewed within time window, do nothing
    } catch (error) {
        console.error('Error tracking view count:', error);
        // Don't increment on error to prevent artificial inflation
    }
};

export const getArtworkDetailsController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array(),
            data: null
        });
    }

    try {
        const { artworkId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(artworkId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid artwork ID format',
                data: null
            });
        }

        // Get user identifier (authenticated user ID or IP address for anonymous users)
        const userId = req.authUser?._id?.toString();
        const userIdentifier = userId || req.ip || req.socket.remoteAddress || 'unknown';

        // Try to get from Redis cache first
        const redis = getRedisClient();
        const cacheKey = `artwork:details:${artworkId}`;

        if (redis) {
            try {
                const cached = await redis.get(cacheKey);
                if (cached) {
                    // Track view count (only increments once per user per time window)
                    incrementViewCount(artworkId, userId, userIdentifier).catch(() => { });

                    return res.status(200).json({
                        success: true,
                        message: 'Artwork details retrieved successfully (cached)',
                        data: JSON.parse(cached)
                    });
                }
            } catch (cacheError) {
                console.error('Redis cache read error:', cacheError);
                // Continue with database query if cache fails
            }
        }

        // Define minimal fields needed for performance
        const artworkFields = [
            'title',
            'description',
            'categories',
            'tags',
            'style',
            'mood',
            'orientation',
            'subjectModel',
            'fileSize',
            'toolsUsed',
            'realPersonTalent',
            'projectId',
            'assets',
            'primaryAssetIndex',
            'previewUrl',
            'status',
            'viewsCount',
            'savesCount',
            'createdAt',
            'updatedAt',
            'artistId',
            'license',
        ].join(' ');
        const artistFields = 'username bio avtarUrl location isVerified';

        // Define license fields needed
        const licenseFields = 'name licenseType currency price isPerpetual durationYears maxCopies usageRights restrictions';

        // Fetch the main artwork with artist and license details (minimal fields only)
        const artwork = await Artwork.findById(artworkId)
            .select(artworkFields)
            .populate('artistId', artistFields)
            .populate('license', licenseFields)
            .lean();

        if (!artwork) {
            return res.status(404).json({
                success: false,
                message: 'Artwork not found',
                data: null
            });
        }

        const isPublished = artwork.status === 'published';
        const ownerId = (artwork.artistId as unknown as { _id?: unknown } | null)?._id ?? artwork.artistId;
        if (!isPublished && !isSelfOrAdmin(req, ownerId)) {
            return res.status(404).json({
                success: false,
                message: 'Artwork not found',
                data: null
            });
        }

        // Track view count (only increments once per user per time window)
        // This is called only when not using cache, so we track the view here
        incrementViewCount(artworkId, userId, userIdentifier).catch(() => { });

        // Background task: Update watermarked URLs if they're missing (non-blocking)
        // This ensures watermarked URLs are updated after Lambda creates the watermarked images
        if (artwork.assets && artwork.assets.some((asset: any) => asset.watermarkedKey && !asset.watermarkedUrl)) {
            Artwork.findById(artworkId)
                .then(async (artworkDoc) => {
                    if (artworkDoc && artworkDoc.assets) {
                        try {
                            const updatedAssets = await updateWatermarkedUrls(artworkDoc.assets);
                            const hasNewUrls = updatedAssets.some((asset: any, index: number) =>
                                asset.watermarkedUrl && !artworkDoc.assets[index]?.watermarkedUrl
                            );

                            if (hasNewUrls) {
                                // Use findByIdAndUpdate with $set to ensure MongoDB properly updates the nested array
                                await Artwork.findByIdAndUpdate(
                                    artworkId,
                                    { $set: { assets: updatedAssets } },
                                    { new: false }
                                );

                                // Invalidate cache to reflect the update
                                invalidateArtworkCache(artworkId).catch(() => { });
                                console.log(`✓ Background: Updated watermarked URLs for artwork ${artworkId}`);
                            }
                        } catch (error) {
                            // Silently fail - this is a background task
                            console.error('Background watermark URL update failed:', error);
                        }
                    }
                })
                .catch(() => {
                    // Silently fail - this is a background task
                });
        }

        // Extract attributes for finding similar artworks
        const { categories = [], tags = [], style = [], mood = [], artistId: currentArtistId } = artwork;

        // Simplified query for similar artworks - prioritize categories and tags
        const priorityConditions = [];
        if (categories.length > 0) priorityConditions.push({ categories: { $in: categories } });
        if (tags.length > 0) priorityConditions.push({ tags: { $in: tags } });

        const secondaryConditions = [];
        if (style.length > 0) secondaryConditions.push({ style: { $in: style } });
        if (mood.length > 0) secondaryConditions.push({ mood: { $in: mood } });

        // Use simpler find query with index hints for better performance
        const similarArtworksQuery = (priorityConditions.length > 0 || secondaryConditions.length > 0)
            ? Artwork.find({
                _id: { $ne: artworkId },
                status: 'published',
                $or: [...priorityConditions, ...secondaryConditions]
            })
                .select('title previewUrl assets primaryAssetIndex viewsCount artistId')
                .populate('artistId', artistFields)
                .sort({ viewsCount: -1 })
                .limit(8)
                .lean()
            : Promise.resolve([]);

        // Find other artworks by the same artist (minimal fields)
        const artistArtworksQuery = Artwork.find({
            _id: { $ne: artworkId },
            artistId: currentArtistId,
            status: 'published'
        })
            .select('title previewUrl assets primaryAssetIndex viewsCount createdAt')
            .sort({ createdAt: -1 })
            .limit(4)
            .lean();

        // Execute all queries in parallel for maximum efficiency
        const [similarArtworks, artistArtworks] = await Promise.all([
            similarArtworksQuery,
            artistArtworksQuery
        ]);

        // Optimized transformation - directly rename IDs without deep traversal overhead
        const transformWithRenameId = (item: any) => {
            const transformed: any = {};

            for (const key in item) {
                if (key === '_id') {
                    transformed.id = item._id.toString();
                } else if (key === 'artistId') {
                    const artist = item.artistId;
                    if (artist) {
                        transformed.artist = {
                            id: artist._id?.toString() || artist.id,
                            username: artist.username,
                            bio: artist.bio,
                            avtarUrl: artist.avtarUrl,
                            location: artist.location,
                            isVerified: artist.isVerified
                        };
                    }
                } else if (key === 'license') {
                    // Transform license array to include IDs properly
                    if (Array.isArray(item.license)) {
                        transformed.licenses = item.license.map((license: any) => ({
                            id: license._id?.toString(),
                            name: license.name,
                            licenseType: license.licenseType,
                            currency: license.currency,
                            price: license.price,
                            isPerpetual: license.isPerpetual,
                            durationYears: license.durationYears,
                            maxCopies: license.maxCopies,
                            usageRights: license.usageRights,
                            restrictions: license.restrictions
                        }));
                    }
                } else if (key !== '__v') {
                    transformed[key] = item[key];
                }
            }

            transformed.assets = (item.assets ?? []).map(toPublicAsset);
            return transformed;
        };

        // Prepare the response with optimized transformation
        const response = {
            artwork: transformWithRenameId(artwork),
            similarArtworks: similarArtworks.map(transformWithRenameId),
            artistArtworks: artistArtworks.map((item: any) => ({
                id: item._id.toString(),
                title: item.title,
                previewUrl: item.previewUrl,
                assets: (item.assets ?? []).map(toPublicAsset),
                primaryAssetIndex: item.primaryAssetIndex,
                viewsCount: item.viewsCount,
                createdAt: item.createdAt
            }))
        };

        // Cache for 5 minutes. Unpublished artworks are never cached because the cache is shared by all callers.
        if (redis && isPublished) {
            redis.setex(cacheKey, 300, JSON.stringify(response))
                .catch(err => console.error('Redis cache write error:', err));
        }

        return res.status(200).json({
            success: true,
            message: 'Artwork details retrieved successfully',
            data: response
        });
    } catch (error) {
        console.error('Error in getArtworkDetailsController:', error);
        return res.status(500).json({
            success: false,
            message: 'Internal server error',
            data: null
        });
    }
};

export default getArtworkDetailsController;
