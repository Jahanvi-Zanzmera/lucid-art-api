import mongoose, { FilterQuery, PipelineStage } from 'mongoose';
import Artwork from '../../model/artwork.model';

export type ArtworkFilter = FilterQuery<Record<string, unknown>>;
type SortCriteria = Record<string, 1 | -1 | { $meta: 'textScore' }>;
type ListParam = string | string[] | undefined;

export interface ArtworkSearchParams {
    q?: string;
    status?: string;
    categories?: ListParam;
    style?: ListParam;
    mood?: ListParam;
    license?: ListParam;
    orientation?: ListParam;
}

/** Splits a comma-separated or repeated query parameter into clean values. */
export function toList(value: ListParam): string[] {
    if (!value) return [];
    const values = Array.isArray(value) ? value : String(value).split(',');
    return values.map(item => String(item).trim()).filter(Boolean);
}

export const escapeRegex = (value: string): string => value.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');

/** Aggregations do not cast ids the way queries do, so ids are converted before they enter a filter. */
export function toObjectIdIfValid(id: string): mongoose.Types.ObjectId | string {
    return mongoose.isObjectIdOrHexString(id) ? new mongoose.Types.ObjectId(id) : id;
}

export function buildArtworkFilter(params: ArtworkSearchParams): ArtworkFilter {
    // Artworks without assets are never listed
    const filter: ArtworkFilter = { assets: { $exists: true, $ne: [] } };

    if (params.status) filter.status = params.status;

    const orientations = toList(params.orientation);
    if (orientations.length > 0) {
        // Stored casing varies, so match each value case-insensitively
        filter.orientation = { $in: orientations.map(value => new RegExp(`^${escapeRegex(value)}$`, 'i')) };
    }

    const listFilters: Array<[string, ListParam]> = [
        ['categories', params.categories],
        ['style', params.style],
        ['mood', params.mood],
        ['licenseTypes', params.license], // denormalized on the artwork, so no join is needed
    ];
    for (const [field, param] of listFilters) {
        const values = toList(param);
        if (values.length > 0) filter[field] = { $in: values };
    }

    const search = params.q ? String(params.q).trim() : '';
    if (search) filter.$text = { $search: search };

    return filter;
}

export const isRelevanceSort = (sortBy?: string, q?: string): boolean => sortBy === 'relevance' && !!q && String(q).trim() !== '';

export function getArtworkSort(sortBy?: string, q?: string): SortCriteria {
    if (isRelevanceSort(sortBy, q)) return { score: { $meta: 'textScore' }, createdAt: -1 };
    if (sortBy === 'popular') return { viewsCount: -1, savesCount: -1, createdAt: -1 };
    if (sortBy === 'trending') return { savesCount: -1, viewsCount: -1, createdAt: -1 };
    return { createdAt: -1 };
}

/** Returns the media type to filter by, or null when every type should be listed. */
export function normalizeMediaType(mediaType?: string): string | null {
    return mediaType && mediaType !== 'all' && mediaType !== 'all media' ? mediaType.toLowerCase() : null;
}

/** Classifies each artwork as `gifs`, `videos` or `images` from its primary asset. */
const primaryAssetTypeStage: PipelineStage.AddFields = {
    $addFields: {
        primaryAssetType: {
            $let: {
                vars: {
                    asset: {
                        $arrayElemAt: [
                            '$assets',
                            { $min: [{ $ifNull: ['$primaryAssetIndex', 0] }, { $subtract: [{ $size: '$assets' }, 1] }] },
                        ],
                    },
                },
                in: {
                    $switch: {
                        branches: [
                            {
                                case: {
                                    $or: [
                                        { $eq: [{ $toLower: { $ifNull: ['$$asset.mimeType', ''] } }, 'image/gif'] },
                                        { $regexMatch: { input: { $toLower: { $ifNull: ['$$asset.url', ''] } }, regex: '\\.gif' } },
                                    ],
                                },
                                then: 'gifs',
                            },
                            {
                                case: {
                                    $or: [
                                        { $eq: ['$$asset.type', 'video'] },
                                        { $regexMatch: { input: { $toLower: { $ifNull: ['$$asset.mimeType', ''] } }, regex: '^video/' } },
                                    ],
                                },
                                then: 'videos',
                            },
                        ],
                        default: 'images',
                    },
                },
            },
        },
    },
};

interface MediaTypeSearch {
    filter: ArtworkFilter;
    mediaType: string;
    sortBy?: string;
    q?: string;
    page: number;
    limit: number;
    /** Lookups and projections applied to the returned page. */
    pageStages: PipelineStage.FacetPipelineStage[];
}

export async function searchArtworksByMediaType(search: MediaTypeSearch) {
    const scoreStages: PipelineStage[] = isRelevanceSort(search.sortBy, search.q)
        ? [{ $addFields: { score: { $meta: 'textScore' } } }]
        : [];

    const [result] = await Artwork.aggregate([
        { $match: search.filter },
        ...scoreStages,
        primaryAssetTypeStage,
        { $match: { primaryAssetType: search.mediaType } },
        { $sort: getArtworkSort(search.sortBy, search.q) },
        {
            $facet: {
                metadata: [{ $count: 'total' }],
                data: [
                    { $skip: (search.page - 1) * search.limit },
                    { $limit: search.limit },
                    { $project: { primaryAssetType: 0 } },
                    ...search.pageStages,
                ],
            },
        },
    ]).exec();

    return {
        items: result?.data ?? [],
        total: result?.metadata[0]?.total ?? 0,
    };
}

/** Replaces `artistId` with the listed fields of the artist's user document. */
export function artistLookupStages(fields: string[]): PipelineStage.FacetPipelineStage[] {
    return [
        {
            $lookup: {
                from: 'users',
                localField: 'artistId',
                foreignField: '_id',
                pipeline: [{ $project: Object.fromEntries(fields.map(field => [field, 1])) }],
                as: 'artistId',
            },
        },
        { $unwind: { path: '$artistId', preserveNullAndEmptyArrays: true } },
    ];
}
