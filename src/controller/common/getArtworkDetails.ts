import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import mongoose from 'mongoose';
import Artwork from '../../model/artwork.model';
import { isSelfOrAdmin } from '../../middleware/utils/authMiddleware';
import { cacheArtwork, getCachedArtwork } from '../../service/artwork/artworkCache.service';
import { toPublicAsset } from '../../service/artwork/publicAssets';
import { findArtworksBySameArtist, findSimilarArtworks } from '../../service/artwork/relatedArtworks.service';
import { countView } from '../../service/artwork/viewCounter.service';
import { syncWatermarkedUrls } from '../../service/artwork/watermarkSync.service';

const ARTWORK_FIELDS = 'title description categories tags style mood orientation subjectModel fileSize toolsUsed '
    + 'realPersonTalent projectId assets primaryAssetIndex previewUrl status viewsCount savesCount createdAt '
    + 'updatedAt artistId license';
const ARTIST_FIELDS = 'username bio avtarUrl location isVerified';
const LICENSE_FIELDS = 'name licenseType currency price isPerpetual durationYears maxCopies usageRights restrictions';

const toArtistDto = (artist: any) => ({
    id: artist._id?.toString() || artist.id,
    username: artist.username,
    bio: artist.bio,
    avtarUrl: artist.avtarUrl,
    location: artist.location,
    isVerified: artist.isVerified,
});

const toLicenseDto = ({ _id, ...license }: any) => ({ id: _id?.toString(), ...license });

const toArtworkDto = ({ _id, __v, artistId, license, assets, ...artwork }: any) => ({
    id: _id.toString(),
    ...artwork,
    ...(artistId && { artist: toArtistDto(artistId) }),
    ...(Array.isArray(license) && { licenses: license.map(toLicenseDto) }),
    assets: (assets ?? []).map(toPublicAsset),
});

const sendNotFound = (res: Response) =>
    res.status(404).json({ success: false, message: 'Artwork not found', data: null });

export const getArtworkDetailsController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed',
            errors: errors.array(),
            data: null
        });
    }

    try {
        const { artworkId } = req.params;
        if (!mongoose.isObjectIdOrHexString(artworkId)) {
            return res.status(400).json({ success: false, message: 'Invalid artwork ID format', data: null });
        }
        const viewerId = req.authUser?._id?.toString() || req.ip || 'anonymous';

        const cached = await getCachedArtwork(artworkId);
        if (cached) {
            void countView(artworkId, viewerId);
            return res.status(200).json({
                success: true,
                message: 'Artwork details retrieved successfully (cached)',
                data: cached
            });
        }

        const artwork = await Artwork.findById(artworkId)
            .select(ARTWORK_FIELDS)
            .populate('artistId', ARTIST_FIELDS)
            .populate('license', LICENSE_FIELDS)
            .lean();
        if (!artwork) return sendNotFound(res);

        const isPublished = artwork.status === 'published';
        const artistId = (artwork.artistId as any)?._id ?? artwork.artistId;
        if (!isPublished && !isSelfOrAdmin(req, artistId)) return sendNotFound(res);

        void countView(artworkId, viewerId);
        if (artwork.assets?.some(asset => asset.watermarkedKey && !asset.watermarkedUrl)) {
            void syncWatermarkedUrls(artworkId);
        }

        const [similarArtworks, artistArtworks] = await Promise.all([
            findSimilarArtworks(artworkId, artwork, ARTIST_FIELDS),
            findArtworksBySameArtist(artworkId, artistId),
        ]);
        const details = {
            artwork: toArtworkDto(artwork),
            similarArtworks: similarArtworks.map(toArtworkDto),
            artistArtworks: artistArtworks.map(toArtworkDto),
        };

        // Unpublished artworks are never cached because the cache is shared by all callers
        if (isPublished) void cacheArtwork(artworkId, details);

        return res.status(200).json({
            success: true,
            message: 'Artwork details retrieved successfully',
            data: details
        });
    } catch (error) {
        console.error('Error in getArtworkDetailsController:', error);
        return res.status(500).json({ success: false, message: 'Internal server error', data: null });
    }
};

export default getArtworkDetailsController;
