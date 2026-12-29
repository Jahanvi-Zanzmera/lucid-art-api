import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import { renameIdDeep } from '../../service/renameId';

export const listMyArtworksController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = (req as any).authUser;
        const { q, status, orientation, sortBy, page = 1, limit = 10, all, artistId } = req.query as any;

        // Use artistId from query if provided, otherwise use authenticated user's ID
        const effectiveArtistId = artistId || authUser._id;
        const filter: any = { artistId: effectiveArtistId };
        // Only apply status filter if explicitly provided
        // This ensures total count includes all artworks unless filtered
        if (status) filter.status = status;

        // Orientation filter - use case-insensitive regex matching
        if (orientation) {
            const orientationArray = Array.isArray(orientation) ? orientation : orientation.split(',');
            const orientationRegexes = orientationArray.map((o: string) => new RegExp(`^${o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'));
            filter.orientation = { $in: orientationRegexes };
        }

        if (q) filter.$text = { $search: String(q) };

        // Support fetching all artworks when all=true or limit=0
        const fetchAll = all === 'true' || all === true || all === '1' || limit === '0' || limit === 0;

        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        let limitNum: number;
        if (fetchAll) {
            limitNum = 0; // 0 means no limit
        } else {
            // Parse and validate limit - ensure it's a valid number
            const parsedLimit = parseInt(String(limit), 10);
            limitNum = isNaN(parsedLimit) ? 10 : Math.max(1, Math.min(50, parsedLimit));
        }

        // Filter out artworks with no assets
        filter.assets = { $exists: true, $ne: [] };

        // Determine sort order
        let sortCriteria: any = { createdAt: -1 }; // Default: newest first
        if (sortBy) {
            switch (sortBy) {
                case 'popular':
                    sortCriteria = { viewsCount: -1, savesCount: -1, createdAt: -1 };
                    break;
                case 'trending':
                    sortCriteria = { savesCount: -1, viewsCount: -1, createdAt: -1 };
                    break;
                case 'relevance':
                    if (q) {
                        sortCriteria = { score: { $meta: 'textScore' }, createdAt: -1 };
                    }
                    break;
                case 'newest':
                default:
                    sortCriteria = { createdAt: -1 };
                    break;
            }
        }

        // Get total count of artworks (before pagination)
        const total = await Artwork.countDocuments(filter);

        // Build query with pagination
        let query = Artwork.find(filter).sort(sortCriteria);

        // Populate artist information
        query = query.populate('artistId', 'id username email bio avtarUrl location status isVerified createdAt');

        // Populate license information
        query = query.populate('license', 'id licenseType name currency price isPerpetual durationYears maxCopies usageRights restrictions licenseConfig');

        // Add text score projection if searching with relevance sort
        if (q && sortBy === 'relevance') {
            query = query.select({ score: { $meta: 'textScore' } });
        }

        // Apply pagination if not fetching all
        let paginatedArtworks: any[];
        if (fetchAll) {
            paginatedArtworks = await query.lean();
        } else {
            paginatedArtworks = await query
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean();
        }

        // Transform artworks: Add helper fields, rename artistId to artist, and ensure assets array is present
        const transformedArtworks = paginatedArtworks.map((artwork: any) => {
            const assets = artwork.assets || [];
            const totalAssets = assets.length;
            const hasMultipleAssets = totalAssets > 1;
            const { artistId, license, ...rest } = artwork;

            return {
                ...rest,
                artist: artistId, // Rename artistId to artist (populated object)
                licenses: license, // Rename license to licenses (populated array)
                assets: assets, // Full assets array (not flattened)
                totalAssets, // Helper field: count of assets
                hasMultipleAssets, // Helper field: boolean for multiple assets
            };
        });

        // Calculate total pages
        const totalPages = fetchAll ? 1 : Math.ceil(total / limitNum);

        return res.status(200).json({
            success: true,
            message: 'Artworks fetched',
            data: {
                items: renameIdDeep(transformedArtworks),
                page: fetchAll ? 1 : pageNum,
                limit: fetchAll ? total : limitNum,
                total: total, // Total artwork count (not asset count)
                totalPages: totalPages,
            }
        });
    } catch (error) {
        console.error('Error fetching artworks:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listMyArtworksController;

