import { Request, Response } from 'express';
import User from '../../model/user.model';
import { renameId } from '../../service/renameId';

export const approveArtistController = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params as { userId: string };
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found', data: [] });
        }
        // if (user.role !== 'artist') {
        //     return res.status(400).json({ success: false, message: 'Only artist users can be approved', data: [] });
        // }

        user.status = 'active';
        user.isVerified = true;
        await user.save();

        return res.status(200).json({ success: true, message: 'Artist approved successfully', data: renameId(user.toJSON()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export const suspendArtistController = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params as { userId: string };
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found', data: [] });
        }
        // if (user.role !== 'artist') {
        //     return res.status(400).json({ success: false, message: 'Only artist users can be suspended', data: [] });
        // }

        user.status = 'suspended';
        await user.save();

        return res.status(200).json({ success: true, message: 'Artist suspended successfully', data: renameId(user.toJSON()) });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default { approveArtistController, suspendArtistController };