import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Project from '../../../model/project.model';
import Artwork from '../../../model/artwork.model';

export const archiveProjectController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }

    try {
        const authUser = (req as any).authUser;
        const { projectId } = req.params as { projectId: string };

        const project = await Project.findOne({ _id: projectId, artistId: authUser._id });
        if (!project) {
            return res.status(404).json({ success: false, message: 'Project not found', data: [] });
        }

        if (project.status === 'archived') {
            return res.status(400).json({ success: false, message: 'Project is already archived', data: [] });
        }

        project.status = 'archived';
        await project.save();

        const artworkFilter = {
            artistId: authUser._id,
            status: { $ne: 'archived' },
            $or: [
                { _id: { $in: project.artworkIds || [] } },
                { projectId }
            ]
        };

        const artworkUpdateResult = await Artwork.updateMany(artworkFilter as any, { status: 'archived' });
        const archivedArtworks = (artworkUpdateResult as any).modifiedCount ?? (artworkUpdateResult as any).nModified ?? 0;

        return res.status(200).json({
            success: true,
            message: 'Project archived successfully',
            data: {
                projectId: project.id,
                archivedArtworks
            }
        });
    } catch (error) {
        console.error('Error archiving project:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default archiveProjectController;


