import mongoose from 'mongoose';
import Artwork from '../../model/artwork.model';
import LicenseAssignment from '../../model/license-assignment.model';
import LightBox from '../../model/lightBox.model';
import Payment from '../../model/payment.model';
import Project from '../../model/project.model';
import Report from '../../model/report.model';
import User from '../../model/user.model';

export async function getAdminStatistics() {
    const [
        totalUsers,
        totalArtists,
        totalBuyers,
        activeUsers,
        totalArtworks,
        publishedArtworks,
        totalProjects,
        totalReports,
        pendingReports,
        totalRevenue
    ] = await Promise.all([
        // User counts
        User.countDocuments({ isDeleted: false }),
        User.countDocuments({ role: 'artist', isDeleted: false }),
        User.countDocuments({ role: 'buyer', isDeleted: false }),
        User.countDocuments({ status: 'active', isDeleted: false }),

        // Artwork counts
        Artwork.countDocuments(),
        Artwork.countDocuments({ status: 'published' }),

        // Project counts
        Project.countDocuments(),

        // Report counts
        Report.countDocuments(),
        Report.countDocuments({ status: 'pending' }),

        // Revenue
        Payment.aggregate([
            { $match: { status: 'completed' } },
            { $group: { _id: null, total: { $sum: '$amount' } } }
        ]),

    ]);

    const revenue = totalRevenue.length > 0 ? totalRevenue[0].total : 0;

    return {
        users: {
            total: totalUsers,
            artists: totalArtists,
            buyers: totalBuyers,
            active: activeUsers
        },
        artworks: {
            total: totalArtworks,
            published: publishedArtworks
        },
        projects: {
            total: totalProjects
        },
        reports: {
            total: totalReports,
            pending: pendingReports
        },
        payments: {
            totalRevenue: revenue
        }
    };
}

export async function getArtistStatistics(artistId: string) {
    const [
        totalArtworks,
        publishedArtworks,
        totalProjects,
        totalSales,
        activeSales,
        totalRevenue,
        viewsAndFavoritesResult
    ] = await Promise.all([
        // Artwork counts
        Artwork.countDocuments({ artistId }),
        Artwork.countDocuments({ artistId, status: 'published' }),

        // Project counts
        Project.countDocuments({ artistId }),

        // Sales (license assignments)
        LicenseAssignment.countDocuments({ artistId }),
        LicenseAssignment.countDocuments({ artistId, status: 'active' }),

        // Revenue from completed payments
        Payment.aggregate([
            { $match: { artistId: new mongoose.Types.ObjectId(artistId), status: 'completed' } },
            { $group: { _id: null, total: { $sum: '$amount' } } }
        ]),

        // Total views and favorites from artworks
        Artwork.aggregate([
            { $match: { artistId: new mongoose.Types.ObjectId(artistId) } },
            { $group: { _id: null, totalViews: { $sum: { $ifNull: ['$viewsCount', 0] } }, totalFavorites: { $sum: { $ifNull: ['$savesCount', 0] } } } }
        ])
    ]);

    const revenue = totalRevenue.length > 0 ? totalRevenue[0].total : 0;
    const viewsAndFavorites = viewsAndFavoritesResult.length > 0 ? viewsAndFavoritesResult[0] : { totalViews: 0, totalFavorites: 0 };

    return {
        artworks: {
            total: totalArtworks,
            published: publishedArtworks
        },
        projects: {
            total: totalProjects
        },
        sales: {
            total: totalSales,
            active: activeSales
        },
        revenue: {
            total: revenue
        },
        engagement: {
            totalViews: viewsAndFavorites.totalViews,
            totalFavorites: viewsAndFavorites.totalFavorites
        }
    };
}

export async function getBuyerStatistics(buyerId: string) {
    const [
        totalPurchases,
        activePurchases,
        totalFavoritesResult
    ] = await Promise.all([
        // Purchases (license assignments)
        LicenseAssignment.countDocuments({ buyerId }),
        LicenseAssignment.countDocuments({ buyerId, status: 'active' }),

        // Favorites (lightbox) - use aggregation to count total artworks
        LightBox.aggregate([
            { $match: { buyerId: new mongoose.Types.ObjectId(buyerId) } },
            { $project: { artworkCount: { $size: { $ifNull: ['$artworks', []] } } } },
            { $group: { _id: null, total: { $sum: '$artworkCount' } } }
        ])
    ]);

    const totalFavorites = totalFavoritesResult.length > 0 ? totalFavoritesResult[0].total : 0;

    return {
        purchases: {
            total: totalPurchases,
            active: activePurchases
        },
        favorites: {
            total: totalFavorites
        }
    };
}
