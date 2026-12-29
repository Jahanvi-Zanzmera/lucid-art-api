import type { FilterQuery } from 'mongoose';
import type { IArtwork } from '../../interface/artwork.interface';
import Artwork from '../../model/artwork.model';
import Report from '../../model/report.model';

const ARTIST_FIELDS = 'id username email bio avtarUrl location status isVerified';
const LICENSE_FIELDS = 'name licenseType currency price isPerpetual durationYears maxCopies usageRights restrictions status';

export interface ReviewQueuePage {
    items: Record<string, unknown>[];
    total: number;
}

const getReportedArtworkIds = () => Report.distinct('artworkId', { status: 'pending' });

/** "reported" and "all" include artworks with open reports, whatever their status is. */
async function buildFilter(type: string): Promise<FilterQuery<IArtwork>> {
    switch (type) {
        case 'reported':
            return { _id: { $in: await getReportedArtworkIds() } };
        case 'all':
            return {
                $or: [
                    { status: { $in: ['flagged', 'draft'] } },
                    { _id: { $in: await getReportedArtworkIds() } },
                ],
            };
        default:
            return { status: type };
    }
}

async function countReports(artworkIds: unknown[]) {
    const counts = await Report.aggregate<{ _id: unknown; count: number; pendingCount: number }>([
        { $match: { artworkId: { $in: artworkIds } } },
        {
            $group: {
                _id: '$artworkId',
                count: { $sum: 1 },
                pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
            },
        },
    ]);
    return new Map(counts.map(entry => [String(entry._id), entry]));
}

/** Artworks that a moderator should look at, newest first. */
export async function getReviewQueue(type: string, page: number, limit: number): Promise<ReviewQueuePage> {
    const filter = await buildFilter(type);
    const [artworks, total] = await Promise.all([
        Artwork.find(filter)
            .populate('artistId', ARTIST_FIELDS)
            .populate('license', LICENSE_FIELDS)
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),
        Artwork.countDocuments(filter),
    ]);
    const reports = await countReports(artworks.map(({ _id }) => _id));

    return {
        items: artworks.map(({ artistId, ...artwork }) => {
            const report = reports.get(String(artwork._id));
            return {
                ...artwork,
                artist: artistId,
                reportCount: report?.count ?? 0,
                pendingReportCount: report?.pendingCount ?? 0,
            };
        }),
        total,
    };
}
