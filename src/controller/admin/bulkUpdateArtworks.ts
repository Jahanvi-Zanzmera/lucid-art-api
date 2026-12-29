import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Artwork from '../../model/artwork.model';
import { asyncHandler } from '../../middleware/errorHandler';
import { invalidateArtworkCache } from '../../service/artwork/artworkCache.service';
import { sendBulkArtworkStatusChangeNotifications } from '../../service/email/artworkStatusNotifications';

export const bulkUpdateArtworksController = asyncHandler(async (req: Request, res: Response) => {
    try {
        const { artworkIds, status, action, reason } = req.body;

        // Validate input
        if (!artworkIds || !Array.isArray(artworkIds) || artworkIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'artworkIds must be a non-empty array',
                data: null
            });
        }

        // Determine the status to set and action
        let targetStatus: string;
        let finalAction: string;

        if (status) {
            const validStatuses = ['draft', 'published', 'archived', 'flagged', 'removed'];
            if (!validStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
                    data: null
                });
            }
            targetStatus = status;
            // Derive action from status if not provided
            if (action) {
                finalAction = action;
            } else {
                const statusToActionMap: Record<string, string> = {
                    'published': 'publish',
                    'archived': 'archive',
                    'flagged': 'flag',
                    'removed': 'remove',
                    'draft': 'archive'
                };
                finalAction = statusToActionMap[status] || 'update';
            }
        } else if (action) {
            // Map action to status
            const actionMap: Record<string, string> = {
                'approve': 'published',
                'publish': 'published',
                'reject': 'archived',
                'flag': 'flagged',
                'remove': 'removed',
                'archive': 'archived',
                'unflag': 'published'
            };
            targetStatus = actionMap[action.toLowerCase()];
            finalAction = action.toLowerCase();
            if (!targetStatus) {
                return res.status(400).json({
                    success: false,
                    message: `Invalid action. Must be one of: ${Object.keys(actionMap).join(', ')}`,
                    data: null
                });
            }
        } else {
            return res.status(400).json({
                success: false,
                message: 'Either status or action must be provided',
                data: null
            });
        }

        // Validate reason for actions that require it
        const actionsRequiringReason = ['reject', 'flag', 'remove', 'archive'];
        if (actionsRequiringReason.includes(finalAction.toLowerCase()) && !reason) {
            return res.status(400).json({
                success: false,
                message: `Reason is required for ${finalAction} action`,
                data: null
            });
        }

        // Validate all artwork IDs
        const validIds = artworkIds.filter((id: string) => mongoose.Types.ObjectId.isValid(id));
        if (validIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No valid artwork IDs provided',
                data: null
            });
        }

        // Convert to ObjectIds
        const artworkObjectIds = validIds.map((id: string) => new mongoose.Types.ObjectId(id));

        // Fetch artworks before updating to get artist information and images
        const artworks = await Artwork.find({ _id: { $in: artworkObjectIds } })
            .select('_id title artistId assets primaryAssetIndex')
            .lean();

        if (artworks.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No artworks found with the provided IDs',
                data: null
            });
        }

        // Group artworks by artistId and extract image URLs
        const artistArtworksMap = new Map<string, Array<{ id: string; title: string; artistId: string; imageUrl?: string }>>();
        artworks.forEach(artwork => {
            const artistId = artwork.artistId.toString();
            if (!artistArtworksMap.has(artistId)) {
                artistArtworksMap.set(artistId, []);
            }

            // Get primary image URL (prefer thumbnailUrl, fallback to url, then watermarkedUrl)
            let imageUrl: string | undefined;
            if (artwork.assets && artwork.assets.length > 0) {
                const primaryIndex = artwork.primaryAssetIndex !== undefined && artwork.primaryAssetIndex >= 0
                    ? artwork.primaryAssetIndex
                    : 0;
                const primaryAsset = artwork.assets[primaryIndex] || artwork.assets[0];
                imageUrl = primaryAsset.thumbnailUrl || primaryAsset.url || primaryAsset.watermarkedUrl;
            }

            artistArtworksMap.get(artistId)!.push({
                id: artwork._id.toString(),
                title: artwork.title,
                artistId: artistId,
                imageUrl: imageUrl
            });
        });

        // Update artworks
        const result = await Artwork.updateMany(
            { _id: { $in: artworkObjectIds } },
            { $set: { status: targetStatus } }
        );
        await invalidateArtworkCache(...validIds);

        // Send notifications and emails to artists (non-blocking)
        sendBulkArtworkStatusChangeNotifications(artistArtworksMap, finalAction, targetStatus, reason)
            .catch(err => {
                console.error('Failed to send artwork status change notifications:', err);
                // Don't fail the request if notifications fail
            });

        return res.status(200).json({
            success: true,
            message: `Successfully updated ${result.modifiedCount} artwork(s) to ${targetStatus}`,
            data: {
                updatedCount: result.modifiedCount,
                totalRequested: artworkIds.length,
                validIds: validIds.length,
                status: targetStatus
            }
        });
    } catch (error) {
        console.error('bulkUpdateArtworks error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
});

