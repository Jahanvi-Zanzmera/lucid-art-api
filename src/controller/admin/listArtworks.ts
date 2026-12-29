import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import User from '../../model/user.model';
import LightBox from '../../model/lightBox.model';
import { renameIdDeep } from '../../service/renameId';

export const listAllArtworksController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const {
            q,
            status,
            artistId,
            artistSearch,
            orientation,
            ignoreArtistId,
            categories,
            style,
            mood,
            license,
            sortBy,
            mediaType,
            page = 1,
            limit = 50,
            userId
        } = req.query as any;

        const filter: any = {};

        // Basic filters
        if (status) filter.status = status;

        // Orientation filter - orientation is stored as array in DB
        // Use case-insensitive regex matching since DB may store lowercase and filter may send mixed case
        if (orientation) {
            const orientationArray = Array.isArray(orientation) ? orientation : orientation.split(',');
            // Create case-insensitive regex patterns for each orientation value
            const orientationRegexes = orientationArray.map((o: string) => new RegExp(`^${o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'));
            filter.orientation = { $in: orientationRegexes };
        }

        // Handle artist filtering - artistSearch takes precedence
        if (artistSearch) {
            const searchTerm = String(artistSearch).trim();

            // Only search if search term is not empty
            if (searchTerm.length > 0) {
                // Escape special regex characters to prevent errors
                const escapedSearchTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

                const matchingArtists = await User.find({
                    $or: [
                        { email: { $regex: escapedSearchTerm, $options: 'i' } },
                        { username: { $regex: escapedSearchTerm, $options: 'i' } }
                    ]
                }).select('_id').lean();

                if (matchingArtists.length > 0) {
                    let artistIds = matchingArtists.map(a => a._id);

                    // If artistId is also provided, find intersection
                    if (artistId) {
                        const matchingId = artistIds.find(id => id.toString() === artistId.toString());
                        artistIds = matchingId ? [matchingId] : [];
                    }

                    // Apply ignoreArtistId if provided
                    if (ignoreArtistId) {
                        artistIds = artistIds.filter(id => id.toString() !== ignoreArtistId.toString());
                    }

                    filter.artistId = artistIds.length > 0 ? { $in: artistIds } : { $in: [] };
                } else {
                    // No matching artists found, return empty results
                    filter.artistId = { $in: [] };
                }
            } else {
                // Empty search term, clear artist filter
                if (artistId) {
                    filter.artistId = artistId;
                } else if (ignoreArtistId) {
                    filter.artistId = { $ne: ignoreArtistId };
                }
                // If neither artistId nor ignoreArtistId, don't set filter (show all)
            }
        } else {
            // No artistSearch, use artistId or ignoreArtistId
            if (artistId) filter.artistId = artistId;
            if (ignoreArtistId) filter.artistId = { $ne: ignoreArtistId };
        }

        // Enhanced full-text search across multiple fields
        const searchQuery = q ? String(q).trim() : '';

        if (searchQuery) {
            // Use MongoDB $text search for better performance and relevance scoring
            // Text index includes: title, description, tags, categories, style, mood
            filter.$text = { $search: searchQuery };

            // Note: $text search must be the primary search method
            // For aggregation pipeline, we'll handle text search differently
        }

        // Array filters - support multiple values (comma-separated)
        if (categories) {
            const categoryArray = Array.isArray(categories) ? categories : categories.split(',');
            filter.categories = { $in: categoryArray };
        }

        if (style) {
            const styleArray = Array.isArray(style) ? style : style.split(',');
            filter.style = { $in: styleArray };
        }

        if (mood) {
            const moodArray = Array.isArray(mood) ? mood : mood.split(',');
            filter.mood = { $in: moodArray };
        }

        // License type filter - use denormalized licenseTypes field for fast filtering (no joins)
        if (license) {
            const licenseTypeArray = Array.isArray(license) ? license : license.split(',');
            filter.licenseTypes = { $in: licenseTypeArray };
        }

        // Media type filter - normalize the value
        const mediaTypeFilter = mediaType && mediaType !== 'all' && mediaType !== 'all media'
            ? mediaType.toLowerCase()
            : null;

        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(String(limit), 10) || 10));

        // Determine sort order
        let sortCriteria: any = { createdAt: -1 }; // Default: newest first
        switch (sortBy) {
            case 'popular':
                // Sort by views first, then saves, then newest as tiebreaker
                sortCriteria = { viewsCount: -1, savesCount: -1, createdAt: -1 };
                break;
            case 'trending':
                // Sort by saves first, then views, then newest as tiebreaker
                sortCriteria = { savesCount: -1, viewsCount: -1, createdAt: -1 };
                break;
            case 'relevance':
                // Only use text score if there's a search query, otherwise fall back to newest
                if (q) {
                    sortCriteria = { score: { $meta: 'textScore' }, createdAt: -1 };
                }
                break;
            case 'newest':
            default:
                // Newest first (default)
                sortCriteria = { createdAt: -1 };
                break;
        }

        // Define license fields needed
        const licenseFields = 'name licenseType currency price isPerpetual durationYears maxCopies usageRights restrictions status';

        // Build query with proper text score projection if needed
        // Text score is projected only when sorting a search by relevance
        const projection: Record<string, object> = q && sortBy === 'relevance' ? { score: { $meta: 'textScore' } } : {};
        const query = Artwork.find(filter)
            .select(projection)
            .populate('artistId', 'id username email bio avtarUrl location status isVerified createdAt')
            .populate('license', licenseFields);

        // Filter out artworks with no assets
        filter.assets = { $exists: true, $ne: [] };

        // For stats, exclude status filter to get overall counts (but keep all other filters)
        const statsFilter: any = { ...filter };
        delete statsFilter.status;

        // Helper function to determine primary asset media type
        const getPrimaryAssetMediaType = (artwork: any): string => {
            const assets = artwork.assets || [];
            const primaryIndex = artwork.primaryAssetIndex ?? 0;
            const primaryAsset = assets[primaryIndex] || assets[0];

            if (!primaryAsset) return 'images';

            const mimeType = primaryAsset.mimeType?.toLowerCase();
            if (mimeType === 'image/gif' || primaryAsset.url?.toLowerCase().endsWith('.gif')) {
                return 'gifs';
            }
            if (primaryAsset.type === 'video' || mimeType?.startsWith('video/')) {
                return 'videos';
            }
            return 'images';
        };

        // Use aggregation pipeline if mediaType filter is active for accurate filtering and pagination
        if (mediaTypeFilter) {
            // Build aggregation pipeline for mediaType filtering at DB level
            const pipeline: any[] = [
                // Stage 1: Match all base filters
                { $match: filter },

                // Stage 2: Add primary asset type as a field
                {
                    $addFields: {
                        primaryAssetType: {
                            $let: {
                                vars: {
                                    primaryIndex: { $ifNull: ['$primaryAssetIndex', 0] },
                                    assets: { $ifNull: ['$assets', []] }
                                },
                                in: {
                                    $let: {
                                        vars: {
                                            primaryAsset: {
                                                $arrayElemAt: [
                                                    '$$assets',
                                                    { $min: ['$$primaryIndex', { $subtract: [{ $size: '$$assets' }, 1] }] }
                                                ]
                                            }
                                        },
                                        in: {
                                            $cond: {
                                                if: {
                                                    $or: [
                                                        { $eq: [{ $toLower: { $ifNull: ['$$primaryAsset.mimeType', ''] } }, 'image/gif'] },
                                                        { $regexMatch: { input: { $toLower: { $ifNull: ['$$primaryAsset.url', ''] } }, regex: '\\.gif' } }
                                                    ]
                                                },
                                                then: 'gifs',
                                                else: {
                                                    $cond: {
                                                        if: {
                                                            $or: [
                                                                { $eq: ['$$primaryAsset.type', 'video'] },
                                                                { $regexMatch: { input: { $toLower: { $ifNull: ['$$primaryAsset.mimeType', ''] } }, regex: '^video/' } }
                                                            ]
                                                        },
                                                        then: 'videos',
                                                        else: 'images'
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                },

                // Stage 3: Filter by mediaType
                {
                    $match: {
                        primaryAssetType: mediaTypeFilter
                    }
                },

                // Stage 4: Sort
                { $sort: sortCriteria },

                // Stage 5: Get total count before pagination (using facet)
                {
                    $facet: {
                        metadata: [{ $count: 'total' }],
                        data: [
                            { $skip: (pageNum - 1) * limitNum },
                            { $limit: limitNum }
                        ]
                    }
                }
            ];

            // Handle text search in aggregation pipeline
            // Text search is already in filter, but we need to ensure it's in the pipeline $match
            if (searchQuery) {
                // Ensure text search is in the first $match stage
                if (!pipeline[0].$match.$text) {
                    pipeline[0].$match.$text = { $search: searchQuery };
                }

                // Add text score for relevance sorting
                if (sortBy === 'relevance') {
                    // Add text score projection before sort (after mediaType filter, before sort)
                    const sortIndex = pipeline.findIndex((stage: any) => stage.$sort);
                    if (sortIndex !== -1) {
                        pipeline.splice(sortIndex, 0, { $addFields: { score: { $meta: 'textScore' } } });
                        // Update sort to use text score
                        const newSortIndex = pipeline.findIndex((stage: any) => stage.$sort);
                        if (newSortIndex !== -1) {
                            pipeline[newSortIndex].$sort = { score: { $meta: 'textScore' }, createdAt: -1 };
                        }
                    }
                }
            }

            // Add lookups for artist and license before facet
            const facetIndex = pipeline.findIndex((stage: any) => stage.$facet);
            pipeline.splice(facetIndex, 0,
                {
                    $lookup: {
                        from: 'users',
                        localField: 'artistId',
                        foreignField: '_id',
                        as: 'artistId'
                    }
                },
                {
                    $unwind: {
                        path: '$artistId',
                        preserveNullAndEmptyArrays: true
                    }
                },
                {
                    $lookup: {
                        from: 'licenses',
                        localField: 'license',
                        foreignField: '_id',
                        as: 'license'
                    }
                }
            );

            // Execute aggregation
            const aggregationResult = await Artwork.aggregate(pipeline).exec();

            const result = aggregationResult[0] || { metadata: [{ total: 0 }], data: [] };
            const filteredTotal = result.metadata[0]?.total || 0;
            const artworks = result.data || [];

            // Get user's lightbox for isInLightbox flag
            const userLightbox = userId ? await LightBox.findOne({ buyerId: userId }).lean() : null;
            const lightboxArtworkIds = new Set(
                (userLightbox?.artworks || []).map((id: any) => {
                    // Ensure consistent string conversion for comparison
                    return id?.toString ? id.toString() : String(id);
                })
            );

            // Get stats (count artworks, not assets)
            const [publishedCount, draftCount, flaggedCount, total] = await Promise.all([
                Artwork.countDocuments({ ...statsFilter, status: 'published' }),
                Artwork.countDocuments({ ...statsFilter, status: 'draft' }),
                Artwork.countDocuments({ ...statsFilter, status: 'flagged' }),
                Artwork.countDocuments(filter),
            ]);

            // Transform artworks: Add helper fields, rename artistId to artist, add isInLightbox
            const transformedArtworks = artworks.map((artwork: any) => {
                const assets = artwork.assets || [];
                const totalAssets = assets.length;
                const hasMultipleAssets = totalAssets > 1;
                const { artistId, primaryAssetType, ...rest } = artwork;

                return {
                    ...rest,
                    artist: artistId, // Rename artistId to artist
                    assets: assets, // Full assets array (not flattened)
                    totalAssets, // Helper field: count of assets
                    hasMultipleAssets, // Helper field: boolean for multiple assets
                    isInLightbox: lightboxArtworkIds.has(
                        artwork._id?.toString ? artwork._id.toString() : String(artwork._id)
                    ), // Check if artwork is in user's lightbox
                };
            });

            const totalPages = Math.ceil(filteredTotal / limitNum);

            return res.status(200).json({
                success: true,
                message: 'Artworks fetched ADMIN',
                data: {
                    items: renameIdDeep(transformedArtworks),
                    page: pageNum,
                    limit: limitNum,
                    total: filteredTotal, // Accurate total after mediaType filtering
                    totalPages: totalPages,
                    stats: {
                        total, // Stats count artworks (not asset count, before media type filtering)
                        published: publishedCount,
                        draft: draftCount,
                        flagged: flaggedCount,
                    },
                }
            });
        }

        // Standard query path (no mediaType filter)
        // Get total count of artworks (before pagination)
        const total = await Artwork.countDocuments(filter);

        // Get user's lightbox for isInLightbox flag
        const userLightbox = userId ? await LightBox.findOne({ buyerId: userId }).lean() : null;
        const lightboxArtworkIds = new Set(
            (userLightbox?.artworks || []).map((id: any) => {
                // Ensure consistent string conversion for comparison
                return id?.toString ? id.toString() : String(id);
            })
        );

        // Fetch artworks with standard pagination
        const artworks = await query
            .sort(sortCriteria)
            .skip((pageNum - 1) * limitNum)
            .limit(limitNum)
            .lean();

        // Get stats (count artworks, not assets)
        const [publishedCount, draftCount, flaggedCount] = await Promise.all([
            Artwork.countDocuments({ ...statsFilter, status: 'published' }),
            Artwork.countDocuments({ ...statsFilter, status: 'draft' }),
            Artwork.countDocuments({ ...statsFilter, status: 'flagged' }),
        ]);

        // Transform artworks: Add helper fields, rename artistId to artist, add isInLightbox
        const transformedArtworks = artworks.map((artwork: any) => {
            const assets = artwork.assets || [];
            const totalAssets = assets.length;
            const hasMultipleAssets = totalAssets > 1;
            const { artistId, ...rest } = artwork;

            return {
                ...rest,
                artist: artistId, // Rename artistId to artist
                assets: assets, // Full assets array (not flattened)
                totalAssets, // Helper field: count of assets
                hasMultipleAssets, // Helper field: boolean for multiple assets
                isInLightbox: lightboxArtworkIds.has(
                    artwork._id?.toString ? artwork._id.toString() : String(artwork._id)
                ), // Check if artwork is in user's lightbox
            };
        });

        const totalPages = Math.ceil(total / limitNum);

        return res.status(200).json({
            success: true,
            message: 'Artworks fetched ADMIN',
            data: {
                items: renameIdDeep(transformedArtworks),
                page: pageNum,
                limit: limitNum,
                total: total, // Total artwork count
                totalPages: totalPages,
                stats: {
                    total, // Stats count artworks (not asset count, before media type filtering)
                    published: publishedCount,
                    draft: draftCount,
                    flagged: flaggedCount,
                },
            }
        });
    } catch (error) {
        console.log("error== ", error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listAllArtworksController;

