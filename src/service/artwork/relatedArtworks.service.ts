import type { FilterQuery, Types } from 'mongoose';
import type { IArtwork } from '../../interface/artwork.interface';
import Artwork from '../../model/artwork.model';

const SIMILAR_LIMIT = 8;
const SAME_ARTIST_LIMIT = 4;
const MATCHED_FIELDS = ['categories', 'tags', 'style', 'mood'] as const;

type MatchedAttributes = Partial<Pick<IArtwork, (typeof MATCHED_FIELDS)[number]>>;

/** Published artworks that share a category, tag, style or mood, most viewed first. */
export async function findSimilarArtworks(artworkId: string, attributes: MatchedAttributes, artistFields: string) {
    const conditions: FilterQuery<IArtwork>[] = MATCHED_FIELDS
        .filter(field => attributes[field]?.length)
        .map(field => ({ [field]: { $in: attributes[field] } }));
    if (!conditions.length) return [];

    return Artwork.find({ _id: { $ne: artworkId }, status: 'published', $or: conditions })
        .select('title previewUrl assets primaryAssetIndex viewsCount artistId')
        .populate('artistId', artistFields)
        .sort({ viewsCount: -1 })
        .limit(SIMILAR_LIMIT)
        .lean();
}

export async function findArtworksBySameArtist(artworkId: string, artistId: Types.ObjectId | string) {
    return Artwork.find({ _id: { $ne: artworkId }, artistId, status: 'published' })
        .select('title previewUrl assets primaryAssetIndex viewsCount createdAt')
        .sort({ createdAt: -1 })
        .limit(SAME_ARTIST_LIMIT)
        .lean();
}
