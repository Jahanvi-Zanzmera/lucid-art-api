import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import { renameIdDeep } from '../../service/renameId';
import { withPublicAssets } from '../../service/artwork/publicAssets';
import {
    artistLookupStages,
    buildArtworkFilter,
    getArtworkSort,
    isRelevanceSort,
    normalizeMediaType,
    searchArtworksByMediaType,
    toObjectIdIfValid,
} from '../../service/artwork/artworkSearch.service';

const ARTIST_FIELDS = ['username', 'avtarUrl', 'location', 'isVerified', 'createdAt'];
const ARTWORK_FIELDS = 'title description status orientation assets primaryAssetIndex categories style mood viewsCount savesCount createdAt artistId';

export const listPublicArtworksController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const { q, sortBy, page, limit, artistId, ignoreArtistId, mediaType, ...filters } = req.query as Record<string, string>;

        const filter = buildArtworkFilter({ ...filters, q, status: 'published' });
        if (artistId) {
            filter.artistId = toObjectIdIfValid(artistId);
        } else if (ignoreArtistId) {
            filter.artistId = { $ne: toObjectIdIfValid(ignoreArtistId) };
        }

        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.max(1, Math.min(30, parseInt(limit, 10) || 6));

        const mediaTypeFilter = normalizeMediaType(mediaType);
        if (mediaTypeFilter) {
            const { items, total } = await searchArtworksByMediaType({
                filter,
                mediaType: mediaTypeFilter,
                sortBy,
                q,
                page: pageNum,
                limit: limitNum,
                pageStages: [
                    ...artistLookupStages(ARTIST_FIELDS),
                    { $project: Object.fromEntries([...ARTWORK_FIELDS.split(' '), 'score'].map(field => [field, 1])) },
                ],
            });

            return res.status(200).json({
                success: true,
                message: 'Artworks fetched successfully',
                data: {
                    items: renameIdDeep(items.map(withPublicAssets)),
                    page: pageNum,
                    limit: limitNum,
                    total,
                    totalPages: Math.ceil(total / limitNum),
                },
            });
        }

        const scoreProjection: Record<string, object> = isRelevanceSort(sortBy, q) ? { score: { $meta: 'textScore' } } : {};

        const [items, total] = await Promise.all([
            Artwork.find(filter)
                .select(ARTWORK_FIELDS)
                .select(scoreProjection)
                .populate('artistId', ARTIST_FIELDS.join(' '))
                .sort(getArtworkSort(sortBy, q))
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean(),
            Artwork.countDocuments(filter),
        ]);

        const publicItems = items.map(item => {
            const artist = item.artistId as unknown as { _id: unknown } | null;
            const assets = item.assets ?? [];
            return {
                ...withPublicAssets(item),
                artistId: artist?._id ? String(artist._id) : item.artistId,
                artist: artist ?? undefined,
                totalAssets: assets.length,
                hasMultipleAssets: assets.length > 1,
            };
        });

        return res.status(200).json({
            success: true,
            message: 'Artworks fetched',
            data: {
                items: renameIdDeep(publicItems),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum),
            },
        });
    } catch (error) {
        console.error('Error fetching public artworks:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listPublicArtworksController;
