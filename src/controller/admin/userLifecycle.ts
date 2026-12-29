import { Request, Response } from 'express';
import User from '../../model/user.model';
import { invalidateUserCache } from '../../service/auth/userCache.service';
import { renameId } from '../../service/renameId';

export const softDeleteUserController = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params as { userId: string };
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found', data: [] });
        }
        if (user.isDeleted) {
            return res.status(200).json({ success: true, message: 'User already soft-deleted', data: renameId(user.toJSON()) });
        }
        user.isDeleted = true;
        await user.save();
        await invalidateUserCache(userId);
        return res.status(200).json({ success: true, message: 'User soft-deleted successfully', data: renameId(user.toJSON()) });
    } catch (error) {
        console.error('User status change failed:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export const restoreUserController = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params as { userId: string };
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found', data: [] });
        }
        if (!user.isDeleted) {
            return res.status(200).json({ success: true, message: 'User is already active', data: renameId(user.toJSON()) });
        }
        user.isDeleted = false;
        await user.save();
        await invalidateUserCache(userId);
        return res.status(200).json({ success: true, message: 'User restored successfully', data: renameId(user.toJSON()) });
    } catch (error) {
        console.error('User status change failed:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};
