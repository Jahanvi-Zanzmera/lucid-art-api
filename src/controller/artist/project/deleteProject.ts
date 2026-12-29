import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import Project from '../../../model/project.model';
import Artwork from '../../../model/artwork.model';

export const deleteProjectController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: errors.array(), data: [] });
    }
    try {
        const authUser = req.authUser!;
        const { projectId } = req.params as any;

        const result = await Project.findOneAndDelete({ _id: projectId, artistId: authUser._id }).lean();
        if (!result) {
            return res.status(404).json({ success: false, message: 'Project not found', data: [] });
        }

        // Detach this project from any artworks that reference it
        await Artwork.updateMany(
            { artistId: authUser._id, projectId },
            { $unset: { projectId: '' } }
        );

        return res.status(200).json({ success: true, message: 'Project deleted', data: [] });
    } catch (error) {
        console.error('deleteProject failed:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default deleteProjectController;

