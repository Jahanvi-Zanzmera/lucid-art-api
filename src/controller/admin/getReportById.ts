import { Request, Response } from 'express';
import Report from '../../model/report.model';
import { renameIdDeep } from '../../service/renameId';

export const getReportByIdController = async (req: Request, res: Response) => {
    try {
        const { reportId } = req.params;

        const report = await Report.findById(reportId)
            .populate('reporterId', 'username email role avatarUrl bio location isVerified')
            .populate({
                path: 'artworkId',
                select: 'title description status assets primaryAssetIndex artistId categories tags style mood createdAt updatedAt',
                populate: {
                    path: 'artistId',
                    select: 'username email role avatarUrl bio location isVerified'
                }
            })
            .lean();

        if (!report) {
            return res.status(404).json({
                success: false,
                message: 'Report not found',
                data: null
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Report fetched successfully',
            data: renameIdDeep(report)
        });
    } catch (error) {
        console.error('getReportById error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
};

export default getReportByIdController;

