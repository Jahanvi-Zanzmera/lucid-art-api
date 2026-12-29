import { Request, Response } from 'express';
import mongoose from 'mongoose';
import User from '../../model/user.model';
import Artwork from '../../model/artwork.model';
import Project from '../../model/project.model';
import Payment from '../../model/payment.model';
import LicenseAssignment from '../../model/license-assignment.model';
import Report from '../../model/report.model';
import LightBox from '../../model/lightBox.model';

// Get statistics based on user role
export const getStatisticsController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        const userRole = authUser?.role;

        if (!userRole) {
            return res.status(401).json({
                success: false,
                message: 'Unauthorized',
                data: null
            });
        }

        // Admin statistics
        if (userRole === 'admin') {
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

            return res.status(200).json({
                success: true,
                message: 'Statistics fetched successfully',
                data: {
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
                }
            });
        }

        // Artist statistics
        if (userRole === 'artist') {
            const artistId = authUser._id;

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

            return res.status(200).json({
                success: true,
                message: 'Statistics fetched successfully',
                data: {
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
                }
            });
        }

        // Buyer statistics
        if (userRole === 'buyer') {
            const buyerId = authUser._id;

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

            return res.status(200).json({
                success: true,
                message: 'Statistics fetched successfully',
                data: {
                    purchases: {
                        total: totalPurchases,
                        active: activePurchases
                    },
                    favorites: {
                        total: totalFavorites
                    }
                }
            });
        }

        return res.status(403).json({
            success: false,
            message: 'Forbidden',
            data: null
        });
    } catch (error) {
        console.error('Error fetching statistics:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
};

