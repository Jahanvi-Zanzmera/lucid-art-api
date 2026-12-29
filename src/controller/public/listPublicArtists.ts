import { Request, Response } from 'express';
import { Types } from 'mongoose';
import User from '../../model/user.model';
import Artwork from '../../model/artwork.model';
import LicenseAssignment from '../../model/license-assignment.model';
import { renameIdDeep } from '../../service/renameId';

// Helper function to populate featured images from latest artwork
// NOTE: This is a READ-ONLY operation. It dynamically populates the featuredImageUrl
// for the API response without modifying the User document in the database.
async function populateArtistFeaturedImages(artists: any[]) {
    // Identify artists missing a featured image
    const artistsWithoutImage = artists.filter(a => !a.featuredImageUrl);
    if (artistsWithoutImage.length === 0) return artists;

    const artistIds = artistsWithoutImage.map(a => new Types.ObjectId(a.id));

    // Find latest published artwork for these artists
    const latestArtworks = await Artwork.aggregate([
        {
            $match: {
                artistId: { $in: artistIds },
                status: 'published',
                assets: { $exists: true, $ne: [] }
            }
        },
        { $sort: { createdAt: -1 } },
        {
            $group: {
                _id: '$artistId',
                assets: { $first: '$assets' }
            }
        }
    ]);

    const artworkImageMap = new Map();
    latestArtworks.forEach(art => {
        if (art.assets && art.assets.length > 0) {
            // Use the first asset's URL
            const asset = art.assets[0];
            // Prefer watermarked URL for public display if available, else standard URL
            const url = asset.url;
            if (url) {
                artworkImageMap.set(art._id.toString(), url);
            }
        }
    });

    return artists.map(artist => {
        if (!artist.featuredImageUrl && artworkImageMap.has(artist.id)) {
            return {
                ...artist,
                featuredImageUrl: artworkImageMap.get(artist.id)
            };
        }
        return artist;
    });
}

export const listPublicArtistsController = async (req: Request, res: Response) => {
    try {
        const {
            q,
            page = '1',
            limit = '50',
            sortBy = 'createdAt',
            sortOrder = 'desc',
            popular, // New parameter: 'true' to filter by popularity
            location, // Filter by location
        } = req.query as Record<string, string>;

        const pageNum = Math.max(parseInt(page as string, 10) || 1, 1);
        const limitNum = Math.min(Math.max(parseInt(limit as string, 10) || 50, 1), 100); // Max 100 items per page
        const skip = (pageNum - 1) * limitNum;

        // Only return active artists
        const filter: any = {
            role: 'artist',
            status: 'active',
            isDeleted: false,
        };

        // Add location filter if provided
        if (location && location.trim()) {
            filter.location = location.trim();
        }

        // Select only public fields (exclude sensitive data)
        const selectFields = 'id username bio avtarUrl featuredImageUrl location createdAt updatedAt isVerified';

        // If popular filter is requested, calculate popularity scores
        if (popular === 'true') {
            // Aggregate popularity metrics per artist
            const popularityAggregation = await Artwork.aggregate([
                {
                    $match: {
                        status: 'published', // Only count published artworks
                    }
                },
                {
                    $group: {
                        _id: '$artistId',
                        totalViews: { $sum: '$viewsCount' },
                        totalSaves: { $sum: '$savesCount' },
                        artworkCount: { $sum: 1 },
                    }
                }
            ]);

            // Get purchase counts per artist
            const purchaseAggregation = await LicenseAssignment.aggregate([
                {
                    $match: {
                        status: 'active', // Only count active purchases
                    }
                },
                {
                    $group: {
                        _id: '$artistId',
                        purchaseCount: { $sum: 1 },
                    }
                }
            ]);

            // Create maps for quick lookup
            const popularityMap = new Map();
            const purchaseMap = new Map();

            popularityAggregation.forEach((item: any) => {
                popularityMap.set(item._id.toString(), {
                    totalViews: item.totalViews || 0,
                    totalSaves: item.totalSaves || 0,
                    artworkCount: item.artworkCount || 0,
                });
            });

            purchaseAggregation.forEach((item: any) => {
                purchaseMap.set(item._id.toString(), item.purchaseCount || 0);
            });

            // Calculate popularity score for each artist
            // Score = (views * 0.1) + (saves * 5) + (purchases * 10)
            // This weights purchases highest, then saves, then views
            const artistScores: Array<{ artistId: string; popularityScore: number }> = [];

            // Get all active artists (already filtered by location if provided)
            const allArtists = await User.find(filter).select('_id').lean();

            allArtists.forEach((artist: any) => {
                const artistId = artist._id.toString();
                const popularity = popularityMap.get(artistId) || { totalViews: 0, totalSaves: 0, artworkCount: 0 };
                const purchases = purchaseMap.get(artistId) || 0;

                // Only include artists with at least some engagement
                if (popularity.totalViews > 0 || popularity.totalSaves > 0 || purchases > 0) {
                    const popularityScore =
                        (popularity.totalViews * 0.1) +
                        (popularity.totalSaves * 5) +
                        (purchases * 10);

                    artistScores.push({
                        artistId,
                        popularityScore,
                    });
                }
            });

            // Sort by popularity score descending
            artistScores.sort((a, b) => b.popularityScore - a.popularityScore);

            // Get artist IDs in popularity order (convert to ObjectId)
            const popularArtistIds = artistScores.map(item => new Types.ObjectId(item.artistId));

            // If no popular artists found, return empty result
            if (popularArtistIds.length === 0) {
                return res.status(200).json({
                    success: true,
                    message: 'Artists fetched successfully',
                    data: {
                        items: [],
                        page: pageNum,
                        limit: limitNum,
                        total: 0,
                        totalPages: 0,
                    },
                });
            }

            // Build query with popularity filter
            let query = User.find({
                ...filter,
                _id: { $in: popularArtistIds },
            }).select(selectFields);

            if (q && q.trim()) {
                query = User.find({
                    ...filter,
                    _id: { $in: popularArtistIds },
                    $text: { $search: q.trim() },
                }).select(selectFields);
            }

            // Sort by popularity order (maintain the order from artistScores)
            const [itemsRaw, total] = await Promise.all([
                query.lean(),
                User.countDocuments({
                    ...filter,
                    _id: { $in: popularArtistIds },
                }),
            ]);

            // Sort items by popularity order first
            const itemsMap = new Map(itemsRaw.map((item: any) => [item._id.toString(), item]));
            let sortedItems = artistScores
                .map(score => itemsMap.get(score.artistId))
                .filter(Boolean);

            // Apply additional sorting by sortBy/sortOrder if provided
            if (sortBy && sortBy !== 'popularity') {
                sortedItems.sort((a: any, b: any) => {
                    let aValue: any;
                    let bValue: any;

                    switch (sortBy) {
                        case 'createdAt':
                            aValue = new Date(a.createdAt || 0).getTime();
                            bValue = new Date(b.createdAt || 0).getTime();
                            break;
                        case 'updatedAt':
                            aValue = new Date(a.updatedAt || 0).getTime();
                            bValue = new Date(b.updatedAt || 0).getTime();
                            break;
                        case 'username':
                            aValue = (a.username || '').toLowerCase();
                            bValue = (b.username || '').toLowerCase();
                            break;
                        default:
                            return 0;
                    }

                    // Normalize sortOrder to lowercase for comparison
                    const normalizedSortOrder = (sortOrder || 'desc').toLowerCase();

                    // For ascending: a < b returns -1 (a before b), a > b returns 1 (b before a)
                    // For descending: a < b returns 1 (b before a), a > b returns -1 (a before b)
                    if (aValue < bValue) return normalizedSortOrder === 'asc' ? -1 : 1;
                    if (aValue > bValue) return normalizedSortOrder === 'asc' ? 1 : -1;
                    return 0;
                });
            }

            // Apply pagination
            sortedItems = sortedItems.slice(skip, skip + limitNum);

            let items = renameIdDeep(sortedItems);

            // Populate missing featured images
            items = await populateArtistFeaturedImages(items);

            return res.status(200).json({
                success: true,
                message: 'Artists fetched successfully',
                data: {
                    items,
                    page: pageNum,
                    limit: limitNum,
                    total,
                    totalPages: Math.ceil(total / limitNum),
                },
            });
        }

        // Normal query without popularity filter
        let query = User.find(filter).select(selectFields);

        if (q && q.trim()) {
            query = User.find({ ...filter, $text: { $search: q.trim() } }).select(selectFields);
        }

        // Normalize sortOrder to lowercase for comparison
        const normalizedSortOrder = (sortOrder || 'desc').toLowerCase();
        const sort: Record<string, 1 | -1> = { [sortBy]: normalizedSortOrder === 'asc' ? 1 : -1 };

        const baseFilter = q && q.trim() ? { ...filter, $text: { $search: q.trim() } } : filter;

        // Build query with sorting
        let finalQuery = query.sort(sort);

        // For username sorting, use case-insensitive collation
        if (sortBy === 'username') {
            finalQuery = finalQuery.collation({ locale: 'en', strength: 2 }); // Case-insensitive sorting
        }

        const [itemsRaw, total] = await Promise.all([
            finalQuery.skip(skip).limit(limitNum).lean(),
            User.countDocuments(baseFilter),
        ]);

        let items = renameIdDeep(itemsRaw);

        // Populate missing featured images
        items = await populateArtistFeaturedImages(items);

        return res.status(200).json({
            success: true,
            message: 'Artists fetched successfully',
            data: {
                items,
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum),
            },
        });
    } catch (error) {
        console.error('Error listing public artists:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch artists',
            data: {
                items: [],
                page: 1,
                limit: 50,
                total: 0,
                totalPages: 0,
            }
        });
    }
};

export default listPublicArtistsController;

