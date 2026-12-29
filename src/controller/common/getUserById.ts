import { Request, Response } from 'express';
import User from '../../model/user.model';
import { renameIdDeep } from '../../service/renameId';

export const getUserByIdController = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params as { userId: string };
        if (!userId) {
            return res.status(400).json({ success: false, message: 'USER_ID_REQUIRED', data: [] });
        }

        const user = await User.findById(userId).select('-secretId').lean();
        if (!user || user.isDeleted) {
            return res.status(404).json({ success: false, message: 'User not found', data: [] });
        }

        const data = renameIdDeep(user);
        return res.status(200).json({ success: true, message: 'User fetched successfully', data });
    } catch (error) {
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default getUserByIdController;