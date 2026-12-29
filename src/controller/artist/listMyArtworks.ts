import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import { renameIdDeep } from '../../service/renameId';
import { isSelfOrAdmin } from '../../middleware/utils/authMiddleware';
import { withPublicAssets } from '../../service/artwork/publicAssets';
import { buildArtworkFilter, getArtworkSort, isRelevanceSort } from '../../service/artwork/artworkSearch.service';

export const listMyArtworksController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const { q, status, orientation, sortBy, page = 1, limit = 10, all, artistId } = req.query as any;

        const effectiveArtistId = artistId || req.authUser?._id;
        if (!effectiveArtistId) {
            return res.status(401).json({ success: false, message: 'No token provided', data: [] });
        }

        // Drafts and original files are visible to the owner and admins only
        const canSeeAll = isSelfOrAdmin(req, effectiveArtistId);
        const filter = buildArtworkFilter({ q, orientation, status: canSeeAll ? status : 'published' });
        filter.artistId = effectiveArtistId;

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

        // Get total count of artworks (before pagination)
        const total = await Artwork.countDocuments(filter);

        // Build query with pagination
        const projection: Record<string, object> = isRelevanceSort(sortBy, q) ? { score: { $meta: 'textScore' } } : {};
        const query = Artwork.find(filter)
            .select(projection)
            .sort(getArtworkSort(sortBy, q))
            .populate('artistId', canSeeAll ? 'username email bio avtarUrl location status isVerified createdAt' : 'username bio avtarUrl location isVerified createdAt')
            .populate('license', 'id licenseType name currency price isPerpetual durationYears maxCopies usageRights restrictions licenseConfig');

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
            const assets = (canSeeAll ? artwork : withPublicAssets(artwork)).assets || [];
            const totalAssets = assets.length;
            const hasMultipleAssets = totalAssets > 1;
            const { artistId, license, fileLocation, ...rest } = artwork;

            return {
                ...rest,
                ...(canSeeAll ? { fileLocation } : {}),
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

