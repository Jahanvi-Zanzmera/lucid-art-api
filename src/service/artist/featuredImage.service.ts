import { Types } from 'mongoose';
import type { ArtworkAsset } from '../../interface/artwork.interface';
import Artwork from '../../model/artwork.model';
import { toPublicAsset } from '../artwork/publicAssets';

interface ArtistProfile {
    id?: string;
    featuredImageUrl?: string | null;
}

/** Shows the newest published artwork for artists without a featured image. Nothing is saved. */
export async function fillFeaturedImages<T extends ArtistProfile>(artists: T[]): Promise<T[]> {
    const missing = artists.filter(artist => !artist.featuredImageUrl);
    if (!missing.length) return artists;

    const latestArtworks = await Artwork.aggregate<{ _id: Types.ObjectId; assets: ArtworkAsset[] }>([
        {
            $match: {
                artistId: { $in: missing.map(artist => new Types.ObjectId(artist.id)) },
                status: 'published',
                assets: { $exists: true, $ne: [] },
            },
        },
        { $sort: { createdAt: -1 } },
        { $group: { _id: '$artistId', assets: { $first: '$assets' } } },
    ]);
    const imageByArtist = new Map(
        latestArtworks.map(({ _id, assets }) => [_id.toString(), toPublicAsset(assets[0]).url]),
    );

    return artists.map(artist => {
        const imageUrl = imageByArtist.get(String(artist.id));
        return artist.featuredImageUrl || !imageUrl ? artist : { ...artist, featuredImageUrl: imageUrl };
    });
}
