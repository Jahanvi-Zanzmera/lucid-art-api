import { Request, Response } from 'express';
import Report from '../../model/report.model';
import { renameIdDeep } from '../../service/renameId';

export const updateReportStatusController = async (req: Request, res: Response) => {
    try {
        const { reportId } = req.params;
        const { status } = req.body;
        const authUser = (req as any).authUser;

        // Validate status
        const validStatuses = ['pending', 'reviewed', 'resolved', 'dismissed'];
        if (!status || !validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
                data: null
            });
        }

        // Validate report exists
        const report = await Report.findById(reportId);
        if (!report) {
            return res.status(404).json({
                success: false,
                message: 'Report not found',
                data: null
            });
        }

        // Update report status
        report.status = status;

        // If status is resolved or dismissed, record who reviewed it and when
        if (status === 'resolved' || status === 'dismissed') {
            report.reviewedBy = authUser._id;
            report.reviewedAt = new Date();
        }

        await report.save();

        // Fetch updated report with populated data
        const updatedReport = await Report.findById(reportId)
            .populate('reporterId', 'username email role avatarUrl bio location isVerified')
            .populate('reviewedBy', 'username email role')
            .populate({
                path: 'artworkId',
                select: 'title description status assets primaryAssetIndex artistId categories tags style mood createdAt updatedAt',
                populate: {
                    path: 'artistId',
                    select: 'username email role avatarUrl bio location isVerified'
                }
            })
            .lean();

        return res.status(200).json({
            success: true,
            message: 'Report status updated successfully',
            data: renameIdDeep(updatedReport)
        });
    } catch (error) {
        console.error('updateReportStatus error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: null
        });
    }
};

export default updateReportStatusController;

