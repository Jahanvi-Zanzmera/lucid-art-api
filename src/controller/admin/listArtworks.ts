import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Artwork from '../../model/artwork.model';
import User from '../../model/user.model';
import LightBox from '../../model/lightBox.model';
import { renameIdDeep } from '../../service/renameId';
import { withPublicAssets } from '../../service/artwork/publicAssets';
import {
    ArtworkFilter,
    artistLookupStages,
    buildArtworkFilter,
    getArtworkSort,
    isRelevanceSort,
    normalizeMediaType,
    searchArtworksByMediaType,
    toObjectIdIfValid,
} from '../../service/artwork/artworkSearch.service';
import { escapeRegex } from '../../utils/escapeRegex';

const PUBLIC_ARTIST_FIELDS = ['username', 'bio', 'avtarUrl', 'location', 'isVerified', 'createdAt'];
const ADMIN_ARTIST_FIELDS = [...PUBLIC_ARTIST_FIELDS, 'email', 'status'];
const LICENSE_FIELDS = ['name', 'licenseType', 'currency', 'price', 'isPerpetual', 'durationYears', 'maxCopies', 'usageRights', 'restrictions', 'status'];

interface ArtistQuery {
    artistId?: string;
    ignoreArtistId?: string;
    artistSearch?: string;
}

/** Builds the artist condition. A name search takes precedence and is narrowed by the id parameters. */
async function buildArtistFilter({ artistId, ignoreArtistId, artistSearch }: ArtistQuery, isAdmin: boolean) {
    const term = artistSearch?.trim();
    if (term) {
        const pattern = { $regex: escapeRegex(term), $options: 'i' };
        const artists = await User.find({
            // Matching by email would let visitors probe which addresses are registered
            $or: [{ username: pattern }, ...(isAdmin ? [{ email: pattern }] : [])],
        }).select('_id').lean();

        const ids = artists
            .map(artist => artist._id)
            .filter(id => !artistId || String(id) === artistId)
            .filter(id => !ignoreArtistId || String(id) !== ignoreArtistId);
        return { $in: ids };
    }
    if (ignoreArtistId) return { $ne: toObjectIdIfValid(ignoreArtistId) };
    if (artistId) return toObjectIdIfValid(artistId);
    return undefined;
}

/**
 * Lists artworks. Admins see every status and the original files. Everyone else, signed in or not,
 * gets published artworks only, without artist emails or original file URLs.
 */
export const listAllArtworksController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const {
            q, status, artistId, artistSearch, ignoreArtistId, sortBy, mediaType, page, limit = '50', userId, ...filters
        } = req.query as Record<string, string>;
        const isAdmin = req.authUser?.role === 'admin';

        const filter: ArtworkFilter = buildArtworkFilter({ ...filters, q, status: isAdmin ? status : 'published' });
        const artistFilter = await buildArtistFilter({ artistId, ignoreArtistId, artistSearch }, isAdmin);
        if (artistFilter !== undefined) filter.artistId = artistFilter;

        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
        const artistFields = isAdmin ? ADMIN_ARTIST_FIELDS : PUBLIC_ARTIST_FIELDS;
        const mediaTypeFilter = normalizeMediaType(mediaType);

        const fetchPage = async () => {
            if (mediaTypeFilter) {
                return searchArtworksByMediaType({
                    filter,
                    mediaType: mediaTypeFilter,
                    sortBy,
                    q,
                    page: pageNum,
                    limit: limitNum,
                    pageStages: [
                        ...artistLookupStages(artistFields),
                        {
                            $lookup: {
                                from: 'licenses',
                                localField: 'license',
                                foreignField: '_id',
                                pipeline: [{ $project: Object.fromEntries(LICENSE_FIELDS.map(field => [field, 1])) }],
                                as: 'license',
                            },
                        },
                    ],
                });
            }
            const projection: Record<string, object> = isRelevanceSort(sortBy, q) ? { score: { $meta: 'textScore' } } : {};
            const [items, total] = await Promise.all([
                Artwork.find(filter)
                    .select(projection)
                    .populate('artistId', artistFields.join(' '))
                    .populate('license', LICENSE_FIELDS.join(' '))
                    .sort(getArtworkSort(sortBy, q))
                    .skip((pageNum - 1) * limitNum)
                    .limit(limitNum)
                    .lean(),
                Artwork.countDocuments(filter),
            ]);
            return { items, total };
        };

        // Only the signed-in user's own lightbox, or any user's for an admin
        const lightboxUserId = isAdmin && userId ? userId : req.authUser?._id;
        const { status: _status, ...statsFilter } = filter;
        const countByStatus = (value: string) => Artwork.countDocuments({ ...statsFilter, status: value });

        const [{ items, total }, lightbox, allMediaTotal, published, draft, flagged] = await Promise.all([
            fetchPage(),
            lightboxUserId ? LightBox.findOne({ buyerId: lightboxUserId }).lean() : null,
            Artwork.countDocuments(filter),
            countByStatus('published'),
            isAdmin ? countByStatus('draft') : 0,
            isAdmin ? countByStatus('flagged') : 0,
        ]);

        const savedArtworkIds = new Set((lightbox?.artworks ?? []).map(String));
        const listedItems = items.map((artwork: Record<string, any>) => {
            const { artistId: artist, ...rest } = isAdmin ? artwork : withPublicAssets(artwork);
            const assets = rest.assets ?? [];
            return {
                ...rest,
                artist,
                assets,
                totalAssets: assets.length,
                hasMultipleAssets: assets.length > 1,
                isInLightbox: savedArtworkIds.has(String(artwork._id)),
            };
        });

        return res.status(200).json({
            success: true,
            message: 'Artworks fetched ADMIN',
            data: {
                items: renameIdDeep(listedItems),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum),
                stats: { total: allMediaTotal, published, draft, flagged },
            },
        });
    } catch (error) {
        console.error('Error listing artworks:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default listAllArtworksController;
