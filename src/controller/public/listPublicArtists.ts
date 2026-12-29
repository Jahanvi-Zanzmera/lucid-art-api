import { Request, Response } from 'express';
import type { FilterQuery, SortOrder } from 'mongoose';
import type { IUser } from '../../interface/user.interface';
import User from '../../model/user.model';
import { rankArtistsByPopularity } from '../../service/artist/artistPopularity.service';
import { fillFeaturedImages } from '../../service/artist/featuredImage.service';
import { renameIdDeep } from '../../service/renameId';

const MAX_PAGE_SIZE = 100;
const PUBLIC_FIELDS = 'id username bio avtarUrl featuredImageUrl location createdAt updatedAt isVerified';
const SORT_FIELDS = ['createdAt', 'updatedAt', 'username'];

const readText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export const listPublicArtistsController = async (req: Request, res: Response) => {
    const page = Math.max(parseInt(readText(req.query.page), 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(readText(req.query.limit), 10) || 50, 1), MAX_PAGE_SIZE);

    try {
        const search = readText(req.query.q);
        const location = readText(req.query.location);
        const requestedSort = readText(req.query.sortBy) || 'createdAt';

        const filter: FilterQuery<IUser> = {
            role: 'artist',
            status: 'active',
            isDeleted: false,
            ...(location && { location }),
        };

        const rankedIds = req.query.popular === 'true' ? await rankArtistsByPopularity(filter) : null;
        const query: FilterQuery<IUser> = {
            ...filter,
            ...(rankedIds && { _id: { $in: rankedIds } }),
            ...(search && { $text: { $search: search } }),
        };
        const total = await User.countDocuments(query);

        let artists;
        if (rankedIds && requestedSort === 'popularity') {
            // The ranking is not stored, so the matching ids are ordered and paged here
            const matchingIds = new Set((await User.find(query).select('_id').lean()).map(({ _id }) => String(_id)));
            const pageIds = rankedIds.filter(id => matchingIds.has(id)).slice((page - 1) * limit, page * limit);
            const pageArtists = await User.find({ _id: { $in: pageIds } }).select(PUBLIC_FIELDS).lean();
            const artistById = new Map(pageArtists.map(artist => [String(artist._id), artist]));
            artists = pageIds.map(id => artistById.get(id)).filter(artist => artist !== undefined);
        } else {
            const sortField = SORT_FIELDS.includes(requestedSort) ? requestedSort : 'createdAt';
            const sortOrder: SortOrder = readText(req.query.sortOrder).toLowerCase() === 'asc' ? 1 : -1;
            const sorted = User.find(query).select(PUBLIC_FIELDS).sort({ [sortField]: sortOrder });
            if (sortField === 'username') sorted.collation({ locale: 'en', strength: 2 }); // Ignore case
            artists = await sorted.skip((page - 1) * limit).limit(limit).lean();
        }

        return res.status(200).json({
            success: true,
            message: 'Artists fetched successfully',
            data: {
                items: await fillFeaturedImages(renameIdDeep(artists)),
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error) {
        console.error('Error listing public artists:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to fetch artists',
            data: { items: [], page: 1, limit: 50, total: 0, totalPages: 0 },
        });
    }
};

export default listPublicArtistsController;
