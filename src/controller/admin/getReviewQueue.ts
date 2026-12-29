import { Request, Response } from 'express';
import Artwork from '../../model/artwork.model';
import Report from '../../model/report.model';
import { asyncHandler } from '../../middleware/errorHandler';
import { renameIdDeep } from '../../service/renameId';
import mongoose from 'mongoose';

export const getReviewQueueController = asyncHandler(async (req: Request, res: Response) => {
    try {
        const { type = 'all', page = 1, limit = 20 } = req.query;
        const pageNum = Math.max(1, Number(page) || 1);
        const limitNum = Math.max(1, Math.min(100, Number(limit) || 20));

        let filter: any = {};

        // Filter based on type
        switch (type) {
            case 'flagged':
                filter.status = 'flagged';
                break;
            case 'draft':
                filter.status = 'draft';
                break;
            case 'reported':
                // Get artworks that have reports with status "pending"
                // Include all artworks with pending reports, regardless of their status
                const pendingReportArtworkIds = await Report.distinct('artworkId', { status: 'pending' });
                if (pendingReportArtworkIds.length > 0) {
                    filter = {
                        _id: { $in: pendingReportArtworkIds }
                    };
                } else {
                    // No pending reports, return empty result
                    filter = { _id: { $in: [] } };
                }
                break;
            case 'all':
                // All artworks that need review: flagged, draft, or have pending reports
                // Get artworks with pending reports
                const allPendingReportIds = await Report.distinct('artworkId', { status: 'pending' });
                filter = {
                    $or: [
                        { status: 'flagged' },
                        { status: 'draft' },
                        ...(allPendingReportIds.length > 0 ? [{ _id: { $in: allPendingReportIds } }] : [])
                    ]
                };
                break;
            default:
                filter.status = type;
        }

        // Define license fields needed
        const licenseFields = 'name licenseType currency price isPerpetual durationYears maxCopies usageRights restrictions status';

        // Fetch artworks with artist info, license details, and report counts
        const [artworks, total] = await Promise.all([
            Artwork.find(filter)
                .populate('artistId', 'id username email bio avtarUrl location status isVerified')
                .populate('license', licenseFields)
                .sort({ createdAt: -1 })
                .skip((pageNum - 1) * limitNum)
                .limit(limitNum)
                .lean(),
            Artwork.countDocuments(filter)
        ]);

        // Get report counts for each artwork
        const artworkIds = artworks.map((art: any) => art._id);
        const reportCounts = await Report.aggregate([
            { $match: { artworkId: { $in: artworkIds } } },
            {
                $group: {
                    _id: '$artworkId',
                    count: { $sum: 1 },
                    pendingCount: {
                        $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
                    }
                }
            }
        ]);

        const reportCountMap = new Map(
            reportCounts.map((r: any) => [r._id.toString(), r])
        );

        // Transform artworks
        const transformedArtworks = artworks.map((artwork: any) => {
            const reportInfo = reportCountMap.get(artwork._id.toString()) || { count: 0, pendingCount: 0 };
            const { artistId, ...rest } = artwork;
            return {
                ...rest,
                artist: artistId,
                reportCount: reportInfo.count,
                pendingReportCount: reportInfo.pendingCount
            };
        });

        return res.status(200).json({
            success: true,
            message: 'Review queue fetched successfully',
            data: {
                items: renameIdDeep(transformedArtworks),
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum)
            }
        });
    } catch (error) {
        console.error('getReviewQueue error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
});

