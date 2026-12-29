import type { FilterQuery } from 'mongoose';
import type { IUser } from '../../interface/user.interface';
import Artwork from '../../model/artwork.model';
import LicenseAssignment from '../../model/license-assignment.model';
import User from '../../model/user.model';

/** A purchase says more about demand than a save, and a save more than a view. */
const VIEW_WEIGHT = 0.1;
const SAVE_WEIGHT = 5;
const PURCHASE_WEIGHT = 10;

interface Engagement {
    views: number;
    saves: number;
    purchases: number;
}

export const calculatePopularityScore = ({ views, saves, purchases }: Engagement): number =>
    views * VIEW_WEIGHT + saves * SAVE_WEIGHT + purchases * PURCHASE_WEIGHT;

/** Returns the ids of matching artists with any engagement, most popular first. */
export async function rankArtistsByPopularity(filter: FilterQuery<IUser>): Promise<string[]> {
    const [artists, artworkStats, purchaseStats] = await Promise.all([
        User.find(filter).select('_id').lean(),
        Artwork.aggregate<{ _id: unknown; views: number; saves: number }>([
            { $match: { status: 'published' } },
            { $group: { _id: '$artistId', views: { $sum: '$viewsCount' }, saves: { $sum: '$savesCount' } } },
        ]),
        LicenseAssignment.aggregate<{ _id: unknown; purchases: number }>([
            { $match: { status: 'active' } },
            { $group: { _id: '$artistId', purchases: { $sum: 1 } } },
        ]),
    ]);
    const statsByArtist = new Map(artworkStats.map(stats => [String(stats._id), stats]));
    const purchasesByArtist = new Map(purchaseStats.map(stats => [String(stats._id), stats.purchases]));

    return artists
        .map(({ _id }) => {
            const id = String(_id);
            const { views = 0, saves = 0 } = statsByArtist.get(id) ?? {};
            return { id, score: calculatePopularityScore({ views, saves, purchases: purchasesByArtist.get(id) ?? 0 }) };
        })
        .filter(({ score }) => score > 0)
        .sort((a, b) => b.score - a.score)
        .map(({ id }) => id);
}
