import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import { renameIdDeep } from '../../service/renameId';

const toArrayFilter = (value?: string | string[]) => {
    if (!value) return [];

    if (Array.isArray(value)) {
        return value.map(item => String(item).trim()).filter(Boolean);
    }

    return String(value)
        .split(',')
        .map(item => item.trim())
        .filter(Boolean);
};

export const listPublicArtworksController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const {
            q,
            categories,
            style,
            mood,
            orientation,
            sortBy,
            page = 1,
            limit = 6,
            license,
            artistId,
            ignoreArtistId,
            mediaType,
        } = req.query as Record<string, string>;

        const filter: Record<string, unknown> = {
            status: 'published',
            // Filter out artworks with no assets
            assets: { $exists: true, $ne: [] },
        };

        // Orientation filter - use case-insensitive regex matching
        // orientation is stored as an array like ["Landscape - 16:9", "Portrait - 9:16"]
        if (orientation) {
            const orientationArray = Array.isArray(orientation) ? orientation : orientation.split(',');
            // Escape special regex characters properly (including hyphens and colons)
            const orientationRegexes = orientationArray.map((o: string) => {
                const escaped = o.trim().replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
                return new RegExp(`^${escaped}$`, 'i');
            });
            // Use $in to match any element in the orientation array
            filter.orientation = { $in: orientationRegexes };
        }

        if (artistId) {
            filter.artistId = artistId;
        } else if (ignoreArtistId) {
            filter.artistId = { $ne: ignoreArtistId };
        }

        const categoryFilter = toArrayFilter(categories);
        if (categoryFilter.length > 0) {
            filter.categories = { $in: categoryFilter };
        }

        const styleFilter = toArrayFilter(style);
        if (styleFilter.length > 0) {
            filter.style = { $in: styleFilter };
        }

        const moodFilter = toArrayFilter(mood);
        if (moodFilter.length > 0) {
            filter.mood = { $in: moodFilter };
        }

        // License type filter - use denormalized licenseTypes field for fast filtering (no joins)
        if (license) {
            const licenseTypes = toArrayFilter(license);
            if (licenseTypes.length > 0) {
                filter.licenseTypes = { $in: licenseTypes };
            }
        }

        // Enhanced full-text search across multiple fields
        const searchQuery = q ? String(q).trim() : '';
        if (searchQuery) {
            // Use MongoDB $text search (requires text index on title, description, tags, categories, style, mood)
            filter.$text = { $search: searchQuery };
        }

        // Media type filter - normalize the value
        const mediaTypeFilter = mediaType && mediaType !== 'all' && mediaType !== 'all media'
            ? mediaType.toLowerCase()
            : null;

        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, Math.min(30, parseInt(String(limit), 10) || 6));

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

        // Filter out artworks with no assets
        filter.assets = { $exists: true, $ne: [] };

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
            if (searchQuery) {
                // Ensure text search is in the first $match stage
                if (!pipeline[0].$match.$text) {
                    pipeline[0].$match.$text = { $search: searchQuery };
                }

                // Add text score for relevance sorting
                if (sortBy === 'relevance') {
                    // Add text score projection before sort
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

            // Add lookup for artist before facet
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
                }
            );

            // Add projection to select only needed fields
            pipeline.splice(facetIndex + 2, 0, {
                $project: {
                    title: 1,
                    description: 1,
                    status: 1,
                    orientation: 1,
                    assets: 1,
                    primaryAssetIndex: 1,
                    categories: 1,
                    style: 1,
                    mood: 1,
                    viewsCount: 1,
                    savesCount: 1,
                    createdAt: 1,
                    artistId: {
                        id: '$artistId._id',
                        username: '$artistId.username',
                        avtarUrl: '$artistId.avtarUrl',
                        location: '$artistId.location',
                        isVerified: '$artistId.isVerified',
                        createdAt: '$artistId.createdAt'
                    },
                    score: { $ifNull: ['$score', null] }
                }
            });

            // Execute aggregation
            const aggregationResult = await Artwork.aggregate(pipeline).exec();
            const result = aggregationResult[0] || { metadata: [{ total: 0 }], data: [] };
            const filteredTotal = result.metadata[0]?.total || 0;
            const items = result.data || [];
            const total = await Artwork.countDocuments(filter);

            // Transform items to match expected format
            const transformedItems = items.map((item: any) => {
                const { primaryAssetType, ...rest } = item;
                return rest;
            });

            // Calculate pagination
            const totalPages = Math.ceil(filteredTotal / limitNum);
            const adjustedTotal = filteredTotal;

            return res.status(200).json({
                success: true,
                message: 'Artworks fetched successfully',
                data: {
                    items: renameIdDeep(transformedItems),
                    page: pageNum,
                    limit: limitNum,
                    total: adjustedTotal,
                    totalPages: totalPages,
                },
            });
        }

        // Standard query path (no mediaType filter)
        let query: any = Artwork.find(filter)
            .select('title description status orientation assets primaryAssetIndex categories style mood viewsCount savesCount createdAt artistId')
            .populate('artistId', 'id username avtarUrl location isVerified createdAt')
            .lean();

        if (q && sortBy === 'relevance') {
            query = query.select({ score: { $meta: 'textScore' } });
        }

        const [items, total] = await Promise.all([
            query
                .sort(sortCriteria)
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum),
            Artwork.countDocuments(filter),
        ]);

        // Transform items to match expected format
        const transformedItems = items.map((item: any) => {
            const artist = item.artistId ? {
                ...item.artistId,
                _id: (item.artistId as any)?._id ?? item.artistId,
            } : undefined;

            const assets = item.assets || [];
            const totalAssets = assets.length;
            const hasMultipleAssets = totalAssets > 1;

            return {
                ...item,
                artistId: item.artistId && (item.artistId as any)?._id
                    ? (item.artistId as any)._id.toString()
                    : item.artistId,
                artist,
                assets: assets, // Full assets array (not flattened)
                totalAssets, // Helper field: count of assets
                hasMultipleAssets, // Helper field: boolean for multiple assets
            };
        });

        const totalPages = Math.ceil(total / limitNum);
        const renamedItems = renameIdDeep(transformedItems);

        return res.status(200).json({
            success: true,
            message: 'Artworks fetched',
            data: {
                items: renamedItems,
                page: pageNum,
                limit: limitNum,
                total: total,
                totalPages: totalPages,
            },
        });
    } catch (error) {
        console.error('Error fetching public artworks:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listPublicArtworksController;

