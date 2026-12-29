import { Request, Response } from 'express';
import User from '../../model/user.model';
import Report from '../../model/report.model';
import LightBox from '../../model/lightBox.model';
import Cart from '../../model/cart.model';
import Artwork from '../../model/artwork.model';
import { renameIdDeep } from '../../service/renameId';
import mongoose from 'mongoose';

export const getUserDetailsController = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params;

        if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid user ID',
                data: null,
            });
        }

        const userObjectId = new mongoose.Types.ObjectId(userId);

        // Fetch user basic info
        const user = await User.findById(userObjectId)
            .select('-secretId')
            .lean();

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
                data: null,
            });
        }

        // Prepare parallel queries for performance
        const queries: Promise<any>[] = [];

        // 1. Personal details (already fetched)
        const personalDetails = renameIdDeep(user);

        // 2. Reported artworks (with artist details)
        const reportsQuery = Report.find({ reporterId: userObjectId })
            .populate({
                path: 'artworkId',
                select: 'title description status assets primaryAssetIndex artistId createdAt',
                populate: {
                    path: 'artistId',
                    select: 'username email role avtarUrl bio location isVerified',
                },
            })
            .sort({ createdAt: -1 })
            .lean();

        queries.push(reportsQuery.exec());

        // 3. Favorite arts (lightbox)
        const lightboxQuery = LightBox.findOne({ buyerId: userObjectId })
            .populate({
                path: 'artworks',
                select: 'title description status assets primaryAssetIndex artistId price currency createdAt',
                populate: {
                    path: 'artistId',
                    select: 'username email role avtarUrl bio location isVerified',
                },
            })
            .lean();

        queries.push(lightboxQuery.exec());

        // 4. Cart items (for buyers)
        const cartQuery = Cart.findOne({ buyerId: userObjectId })
            .populate({
                path: 'items.artworkId',
                select: 'title description status assets primaryAssetIndex artistId',
                populate: {
                    path: 'artistId',
                    select: 'username email role avtarUrl bio location isVerified',
                },
            })
            .populate({
                path: 'items.licenseId',
                select: 'name type description price',
            })
            .lean();

        queries.push(cartQuery.exec());

        // 5. Artist artworks (if user is an artist)
        const artworksQuery = user.role === 'artist'
            ? Artwork.find({ artistId: userObjectId })
                .select('title description status assets primaryAssetIndex price currency orientation tags categories style mood viewsCount savesCount createdAt updatedAt')
                .sort({ createdAt: -1 })
                .lean()
            : Promise.resolve([]);

        queries.push(artworksQuery);

        // 6. Additional stats
        // For buyers: count of reports
        const reportsCountQuery = user.role === 'buyer'
            ? Report.countDocuments({ reporterId: userObjectId }).lean()
            : Promise.resolve(0);

        queries.push(reportsCountQuery);

        // Execute all queries in parallel
        const [
            reports,
            lightbox,
            cart,
            artworks,
            reportsCount,
        ] = await Promise.all(queries);

        // Format the response
        const response: any = {
            personalDetails: personalDetails,
            stats: {
                artworksCount: Array.isArray(artworks) ? artworks.length : 0,
                reportsCount: reportsCount || 0,
                favoritesCount: lightbox?.artworks?.length || 0,
                cartItemsCount: cart?.items?.length || 0,
            },
        };

        // Add reported artworks with artist details
        if (reports && Array.isArray(reports)) {
            response.reportedArtworks = reports.map((report: any) => {
                const reportData = renameIdDeep(report);
                const artwork = reportData.artworkId;
                return {
                    id: reportData.id,
                    reason: reportData.reason,
                    description: reportData.description,
                    status: reportData.status,
                    adminNotes: reportData.adminNotes,
                    createdAt: reportData.createdAt,
                    updatedAt: reportData.updatedAt,
                    artwork: artwork ? {
                        id: artwork.id || artwork._id?.toString(),
                        title: artwork.title,
                        description: artwork.description,
                        artist: artwork.artistId ? {
                            id: artwork.artistId.id || artwork.artistId._id?.toString(),
                            username: artwork.artistId.username,
                            email: artwork.artistId.email,
                            role: artwork.artistId.role,
                            avtarUrl: artwork.artistId.avtarUrl,
                            bio: artwork.artistId.bio,
                            location: artwork.artistId.location,
                            isVerified: artwork.artistId.isVerified,
                        } : null,
                        status: artwork.status,
                        thumbnail: artwork?.assets?.[0]?.url,
                    } : null,
                };
            });
        } else {
            response.reportedArtworks = [];
        }

        // Add favorite arts
        if (lightbox) {
            const lightboxData = renameIdDeep(lightbox);
            response.favoriteArts = lightboxData.artworks?.map((artwork: any) => ({
                id: artwork.id || artwork._id?.toString(),
                title: artwork.title,
                description: artwork.description,
                artist: artwork.artistId ? {
                    id: artwork.artistId.id || artwork.artistId._id?.toString(),
                    username: artwork.artistId.username,
                    email: artwork.artistId.email,
                    role: artwork.artistId.role,
                    avtarUrl: artwork.artistId.avtarUrl,
                    bio: artwork.artistId.bio,
                    location: artwork.artistId.location,
                    isVerified: artwork.artistId.isVerified,
                } : null,
                status: artwork.status,
                price: artwork.price,
                currency: artwork.currency,
                thumbnail: artwork?.assets?.[0]?.url,
                createdAt: artwork.createdAt,
            })) || [];
        } else {
            response.favoriteArts = [];
        }

        // Add artist artworks (if user is an artist)
        if (user.role === 'artist' && artworks && Array.isArray(artworks)) {
            response.artworks = artworks.map((artwork: any) => {
                const artworkData = renameIdDeep(artwork);
                return {
                    id: artworkData.id || artworkData._id?.toString(),
                    title: artworkData.title,
                    description: artworkData.description,
                    status: artworkData.status,
                    orientation: artworkData.orientation,
                    price: artworkData.price,
                    currency: artworkData.currency,
                    tags: artworkData.tags || [],
                    categories: artworkData.categories || [],
                    style: artworkData.style || [],
                    mood: artworkData.mood || [],
                    viewsCount: artworkData.viewsCount || 0,
                    savesCount: artworkData.savesCount || 0,
                    assets: artworkData.assets || [],
                    primaryAssetIndex: artworkData.primaryAssetIndex || 0,
                    thumbnail: artworkData?.assets?.[0]?.url,
                    createdAt: artworkData.createdAt,
                    updatedAt: artworkData.updatedAt,
                };
            });
        } else {
            response.artworks = [];
        }

        // Add cart items
        if (cart) {
            const cartData = renameIdDeep(cart);
            response.cartItems = cartData.items?.map((item: any) => ({
                id: item._id?.toString() || item.id,
                artwork: item.artworkId ? {
                    id: item.artworkId.id || item.artworkId._id?.toString(),
                    title: item.artworkId.title,
                    description: item.artworkId.description,
                    artist: item.artworkId.artistId ? {
                        id: item.artworkId.artistId.id || item.artworkId.artistId._id?.toString(),
                        username: item.artworkId.artistId.username,
                        email: item.artworkId.artistId.email,
                        role: item.artworkId.artistId.role,
                        avtarUrl: item.artworkId.artistId.avtarUrl,
                        bio: item.artworkId.artistId.bio,
                        location: item.artworkId.artistId.location,
                        isVerified: item.artworkId.artistId.isVerified,
                    } : null,
                    status: item.artworkId.status,
                    thumbnail: item.artworkId?.assets?.[0]?.url,
                } : null,
                license: item.licenseId ? {
                    id: item.licenseId.id || item.licenseId._id?.toString(),
                    name: item.licenseId.name,
                    type: item.licenseId.type,
                    description: item.licenseId.description,
                    price: item.licenseId.price,
                } : null,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                currency: item.currency,
                artworkTitle: item.artworkTitle,
                thumbnailUrl: item.thumbnailUrl,
            })) || [];
            response.cartSummary = {
                subtotal: cartData.subtotal,
                discountTotal: cartData.discountTotal,
                total: cartData.total,
                currency: cartData.currency,
            };
        } else {
            response.cartItems = [];
            response.cartSummary = null;
        }

        return res.status(200).json({
            success: true,
            message: 'User details fetched successfully',
            data: response,
        });
    } catch (error) {
        console.error('getUserDetails error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null,
        });
    }
};

export default getUserDetailsController;

