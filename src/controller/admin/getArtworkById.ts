import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Artwork from '../../model/artwork.model';
import Report from '../../model/report.model';
import { renameIdDeep } from '../../service/renameId';

export const getArtworkByIdController = async (req: Request, res: Response) => {
    try {
        const { artworkId } = req.params;

        if (!artworkId || !mongoose.Types.ObjectId.isValid(artworkId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid artwork ID',
                data: null
            });
        }

        const artwork = await Artwork.findById(artworkId)
            .populate({
                path: 'artistId',
                select: 'username email role status isVerified avtarUrl bio location createdAt'
            })
            .lean();

        if (!artwork) {
            return res.status(404).json({
                success: false,
                message: 'Artwork not found',
                data: null
            });
        }

        const [reportCount, pendingReportCount] = await Promise.all([
            Report.countDocuments({ artworkId }),
            Report.countDocuments({ artworkId, status: 'pending' })
        ]);

        const normalizedArtwork = renameIdDeep({
            ...artwork,
            reportCount,
            pendingReportCount
        }) as Record<string, unknown>;

        if (normalizedArtwork.artistId) {
            normalizedArtwork.artist = normalizedArtwork.artistId;
            delete normalizedArtwork.artistId;
        }

        const responseData = normalizedArtwork;

        return res.status(200).json({
            success: true,
            message: 'Artwork retrieved successfully',
            data: responseData
        });
    } catch (error) {
        console.error('Error fetching artwork by ID:', error);
        return res.status(500).json({
            success: false,
            message: 'Internal server error',
            data: null
        });
    }
};

export default getArtworkByIdController;


