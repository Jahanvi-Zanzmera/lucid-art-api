import { Request, Response } from 'express';
import mongoose from 'mongoose';
import User from '../../model/user.model';
import Artwork from '../../model/artwork.model';
import Report from '../../model/report.model';
import LicenseCustomizationRequest from '../../model/license-customization.model';
import { asyncHandler } from '../../middleware/errorHandler';

export const getRecentActivityController = asyncHandler(async (req: Request, res: Response) => {
    try {
        const { limit = 20 } = req.query;
        const limitNum = Number(limit);

        // Fetch recent activities from different sources
        const [recentUsers, recentArtworks, recentReports, recentLicenseRequests] = await Promise.all([
            // Recent user registrations
            User.find({ isDeleted: false })
                .select('username email role status createdAt')
                .sort({ createdAt: -1 })
                .limit(limitNum)
                .lean(),

            // Recent artwork uploads
            Artwork.find()
                .select('title status artistId createdAt')
                .populate('artistId', 'username email')
                .sort({ createdAt: -1 })
                .limit(limitNum)
                .lean(),

            // Recent reports
            Report.find()
                .select('reason status artworkId reporterId createdAt')
                .populate('artworkId', 'title')
                .populate('reporterId', 'username email')
                .sort({ createdAt: -1 })
                .limit(limitNum)
                .lean(),

            // Recent license customization requests
            LicenseCustomizationRequest.find()
                .select('requesterId artworkId requestType status priority payload.message createdAt')
                .populate('requesterId', 'username email role')
                .populate('artworkId', 'title')
                .sort({ createdAt: -1 })
                .limit(limitNum)
                .lean()
        ]);

        // Combine and format activities
        const activities: any[] = [];

        // User registrations
        recentUsers.forEach((user: any) => {
            activities.push({
                id: `user-${user._id}`,
                type: 'user_registration',
                title: 'New User Registration',
                description: `${user.username || user.email} registered as ${user.role}`,
                user: {
                    id: user._id?.toString(),
                    username: user.username,
                    email: user.email,
                    role: user.role
                },
                status: user.status,
                timestamp: user.createdAt,
                createdAt: user.createdAt
            });
        });

        // Artwork uploads
        recentArtworks.forEach((artwork: any) => {
            activities.push({
                id: `artwork-${artwork._id}`,
                type: 'artwork_upload',
                title: 'New Artwork Uploaded',
                description: `${artwork.artistId?.username || 'Unknown'} uploaded "${artwork.title}"`,
                user: artwork.artistId ? {
                    id: artwork.artistId._id?.toString() || artwork.artistId.id,
                    username: artwork.artistId.username,
                    email: artwork.artistId.email
                } : null,
                artwork: {
                    id: artwork._id?.toString(),
                    title: artwork.title,
                    status: artwork.status
                },
                status: artwork.status === 'published' ? 'completed' : 'pending',
                timestamp: artwork.createdAt,
                createdAt: artwork.createdAt
            });
        });

        // Reports
        recentReports.forEach((report: any) => {
            activities.push({
                id: `report-${report._id}`,
                type: 'artwork_reported',
                title: 'Artwork Reported',
                description: `${report.reporterId?.username || 'Unknown'} reported "${report.artworkId?.title || 'Unknown Artwork'}"`,
                user: report.reporterId ? {
                    id: report.reporterId._id?.toString() || report.reporterId.id,
                    username: report.reporterId.username,
                    email: report.reporterId.email
                } : null,
                artwork: report.artworkId ? {
                    id: report.artworkId._id?.toString() || report.artworkId.id,
                    title: report.artworkId.title
                } : null,
                reason: report.reason,
                status: report.status,
                timestamp: report.createdAt,
                createdAt: report.createdAt
            });
        });

        // License customization requests
        recentLicenseRequests.forEach((request: any) => {
            const requestTypeLabel = request.requestType === 'new_license' ? 'New License' :
                request.requestType === 'update_license' ? 'License Update' :
                    'License Customization';

            activities.push({
                id: `license-request-${request._id}`,
                type: 'license_customization',
                title: 'License Customization Request',
                description: `${request.requesterId?.username || 'Unknown'} requested ${requestTypeLabel.toLowerCase()}${request.artworkId ? ` for "${request.artworkId.title}"` : ''}`,
                user: request.requesterId ? {
                    id: request.requesterId._id?.toString() || request.requesterId.id,
                    username: request.requesterId.username,
                    email: request.requesterId.email,
                    role: request.requesterId.role
                } : null,
                artwork: request.artworkId ? {
                    id: request.artworkId._id?.toString() || request.artworkId.id,
                    title: request.artworkId.title
                } : null,
                reason: request.payload?.message || '',
                status: request.status === 'approved' ? 'approved' :
                    request.status === 'rejected' ? 'rejected' :
                        request.status === 'completed' ? 'completed' :
                            request.status === 'in_review' ? 'pending' : 'pending',
                timestamp: request.createdAt,
                createdAt: request.createdAt
            });
        });

        // Sort by timestamp (most recent first)
        activities.sort((a, b) => {
            const dateA = new Date(a.timestamp || a.createdAt).getTime();
            const dateB = new Date(b.timestamp || b.createdAt).getTime();
            return dateB - dateA;
        });

        // Limit to requested number
        const limitedActivities = activities.slice(0, limitNum);

        return res.status(200).json({
            success: true,
            message: 'Recent activity fetched successfully',
            data: limitedActivities
        });
    } catch (error) {
        console.error('getRecentActivity error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
});

