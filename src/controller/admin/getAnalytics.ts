import { Request, Response } from 'express';
import mongoose from 'mongoose';
import User from '../../model/user.model';
import Artwork from '../../model/artwork.model';
import Report from '../../model/report.model';
import LightBox from '../../model/lightBox.model';
import Cart from '../../model/cart.model';
import { asyncHandler } from '../../middleware/errorHandler';

interface DateRange {
    startDate?: Date;
    endDate?: Date;
}

// Helper function to get date range
const getDateRange = (period: string = '30d'): DateRange => {
    const endDate = new Date();
    const startDate = new Date();

    switch (period) {
        case '7d':
            startDate.setDate(endDate.getDate() - 7);
            break;
        case '30d':
            startDate.setDate(endDate.getDate() - 30);
            break;
        case '90d':
            startDate.setDate(endDate.getDate() - 90);
            break;
        case '1y':
            startDate.setFullYear(endDate.getFullYear() - 1);
            break;
        case 'all':
            return {};
        default:
            startDate.setDate(endDate.getDate() - 30);
    }

    return { startDate, endDate };
};

// User Growth Analytics
const getUserGrowth = async (period: string = '30d') => {
    const { startDate, endDate } = getDateRange(period);

    const matchStage: any = { isDeleted: false };
    if (startDate && endDate) {
        matchStage.createdAt = { $gte: startDate, $lte: endDate };
    }

    const pipeline:any = [
        { $match: matchStage },
        {
            $group: {
                _id: {
                    year: { $year: '$createdAt' },
                    month: { $month: '$createdAt' },
                    day: { $dayOfMonth: '$createdAt' }
                },
                count: { $sum: 1 },
                artists: {
                    $sum: { $cond: [{ $eq: ['$role', 'artist'] }, 1, 0] }
                },
                buyers: {
                    $sum: { $cond: [{ $eq: ['$role', 'buyer'] }, 1, 0] }
                }
            }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
    ];

    return await User.aggregate(pipeline as any);
};

// Artwork Performance Analytics
const getArtworkPerformance = async (period: string = '30d') => {
    const { startDate, endDate } = getDateRange(period);

    const matchStage: any = {};
    if (startDate && endDate) {
        matchStage.createdAt = { $gte: startDate, $lte: endDate };
    }

    const pipeline = [
        { $match: matchStage },
        {
            $group: {
                _id: {
                    year: { $year: '$createdAt' },
                    month: { $month: '$createdAt' },
                    day: { $dayOfMonth: '$createdAt' }
                },
                count: { $sum: 1 },
                published: {
                    $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] }
                },
                totalViews: { $sum: '$viewsCount' },
                totalSaves: { $sum: '$savesCount' }
            }
        },
        { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
    ];

    return await Artwork.aggregate(pipeline as any);
};

// Top Performing Artworks
const getTopArtworks = async (limit: number = 10) => {
    return await Artwork.find({ status: 'published' })
        .select('title viewsCount savesCount artistId createdAt')
        .populate('artistId', 'username email')
        .sort({ viewsCount: -1, savesCount: -1 })
        .limit(limit)
        .lean();
};

// Top Artists by Artwork Count
const getTopArtists = async (limit: number = 10) => {
    const pipeline = [
        { $match: { status: 'published' } },
        {
            $group: {
                _id: '$artistId',
                artworkCount: { $sum: 1 },
                totalViews: { $sum: '$viewsCount' },
                totalSaves: { $sum: '$savesCount' }
            }
        },
        { $sort: { artworkCount: -1, totalViews: -1 } },
        { $limit: limit },
        {
            $lookup: {
                from: 'users',
                localField: '_id',
                foreignField: '_id',
                as: 'artist'
            }
        },
        { $unwind: '$artist' },
        {
            $project: {
                artistId: '$_id',
                username: '$artist.username',
                email: '$artist.email',
                artworkCount: 1,
                totalViews: 1,
                totalSaves: 1
            }
        }
    ];

    return await Artwork.aggregate(pipeline as any);
};

// Engagement Analytics
const getEngagementStats = async (period: string = '30d') => {
    const { startDate, endDate } = getDateRange(period);

    const artworkMatch: any = {};
    if (startDate && endDate) {
        artworkMatch.createdAt = { $gte: startDate, $lte: endDate };
    }

    const [artworkStats, lightboxStats, cartStats] = await Promise.all([
        Artwork.aggregate([
            { $match: artworkMatch },
            {
                $group: {
                    _id: null,
                    totalViews: { $sum: '$viewsCount' },
                    totalSaves: { $sum: '$savesCount' },
                    avgViews: { $avg: '$viewsCount' },
                    avgSaves: { $avg: '$savesCount' }
                }
            }
        ]),
        LightBox.aggregate([
            {
                $group: {
                    _id: null,
                    totalFavorites: { $sum: { $size: { $ifNull: ['$artworks', []] } } },
                    uniqueUsers: { $addToSet: '$buyerId' }
                }
            },
            {
                $project: {
                    totalFavorites: 1,
                    uniqueUsers: { $size: '$uniqueUsers' }
                }
            }
        ]),
        Cart.aggregate([
            {
                $group: {
                    _id: null,
                    totalCartItems: { $sum: { $size: { $ifNull: ['$items', []] } } },
                    uniqueUsers: { $addToSet: '$buyerId' }
                }
            },
            {
                $project: {
                    totalCartItems: 1,
                    uniqueUsers: { $size: '$uniqueUsers' }
                }
            }
        ])
    ]);

    return {
        artwork: artworkStats[0] || { totalViews: 0, totalSaves: 0, avgViews: 0, avgSaves: 0 },
        lightbox: lightboxStats[0] || { totalFavorites: 0, uniqueUsers: 0 },
        cart: cartStats[0] || { totalCartItems: 0, uniqueUsers: 0 }
    };
};

// Category/Style Analytics
const getCategoryAnalytics = async () => {
    const pipeline = [
        { $match: { status: 'published' } },
        { $unwind: '$categories' },
        {
            $group: {
                _id: '$categories',
                count: { $sum: 1 },
                totalViews: { $sum: '$viewsCount' },
                totalSaves: { $sum: '$savesCount' }
            }
        },
        { $sort: { count: -1 } },
        { $limit: 10 }
    ];

    return await Artwork.aggregate(pipeline as any);
};

// Report Analytics
const getReportAnalytics = async (period: string = '30d') => {
    const { startDate, endDate } = getDateRange(period);

    const matchStage: any = {};
    if (startDate && endDate) {
        matchStage.createdAt = { $gte: startDate, $lte: endDate };
    }

    const pipeline = [
        { $match: matchStage },
        {
            $group: {
                _id: '$status',
                count: { $sum: 1 }
            }
        }
    ];

    const statusCounts = await Report.aggregate(pipeline);

    const totalReports = await Report.countDocuments(matchStage);

    return {
        total: totalReports,
        byStatus: statusCounts.reduce((acc: any, item: any) => {
            acc[item._id] = item.count;
            return acc;
        }, {})
    };
};

export const getAnalyticsController = asyncHandler(async (req: Request, res: Response) => {
    try {
        const { period = '30d', limit = 10 } = req.query;

        const [
            userGrowth,
            artworkPerformance,
            topArtworks,
            topArtists,
            engagementStats,
            categoryAnalytics,
            reportAnalytics
        ] = await Promise.all([
            getUserGrowth(period as string),
            getArtworkPerformance(period as string),
            getTopArtworks(Number(limit)),
            getTopArtists(Number(limit)),
            getEngagementStats(period as string),
            getCategoryAnalytics(),
            getReportAnalytics(period as string)
        ]);

        // Overall statistics
        const [totalUsers, totalArtists, totalBuyers, totalArtworks, publishedArtworks, totalReports] = await Promise.all([
            User.countDocuments({ isDeleted: false }),
            User.countDocuments({ role: 'artist', isDeleted: false }),
            User.countDocuments({ role: 'buyer', isDeleted: false }),
            Artwork.countDocuments(),
            Artwork.countDocuments({ status: 'published' }),
            Report.countDocuments()
        ]);

        return res.status(200).json({
            success: true,
            message: 'Analytics fetched successfully',
            data: {
                overview: {
                    totalUsers,
                    totalArtists,
                    totalBuyers,
                    totalArtworks,
                    publishedArtworks,
                    totalReports
                },
                userGrowth,
                artworkPerformance,
                topArtworks: topArtworks.map((artwork: any) => ({
                    id: artwork._id?.toString() || artwork.id,
                    title: artwork.title,
                    viewsCount: artwork.viewsCount || 0,
                    savesCount: artwork.savesCount || 0,
                    artist: artwork.artistId ? {
                        id: artwork.artistId._id?.toString() || artwork.artistId.id,
                        username: artwork.artistId.username,
                        email: artwork.artistId.email
                    } : null,
                    createdAt: artwork.createdAt
                })),
                topArtists,
                engagement: engagementStats,
                categoryAnalytics,
                reportAnalytics
            }
        });
    } catch (error) {
        console.error('getAnalytics error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
});

