import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Project from '../../../model/project.model';
import Artwork from '../../../model/artwork.model';

export const unarchiveProjectController = async (req: Request, res: Response) => {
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

        if (project.status !== 'archived') {
            return res.status(400).json({ success: false, message: 'Project is not archived', data: [] });
        }

        // Restore project to draft status
        project.status = 'draft';
        await project.save();

        // Unarchive all associated artworks (restore to published status)
        const artworkFilter = {
            artistId: authUser._id,
            status: 'archived',
            $or: [
                { _id: { $in: project.artworkIds || [] } },
                { projectId }
            ]
        };

        const artworkUpdateResult = await Artwork.updateMany(artworkFilter as any, { status: 'published' });
        const unarchivedArtworks = (artworkUpdateResult as any).modifiedCount ?? (artworkUpdateResult as any).nModified ?? 0;

        return res.status(200).json({
            success: true,
            message: 'Project unarchived successfully',
            data: {
                projectId: project.id,
                unarchivedArtworks
            }
        });
    } catch (error) {
        console.error('Error unarchiving project:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default unarchiveProjectController;

