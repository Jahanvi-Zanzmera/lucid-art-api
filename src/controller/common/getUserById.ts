import { Request, Response } from 'express';
import mongoose from 'mongoose';
import User from '../../model/user.model';
import { isSelfOrAdmin } from '../../middleware/utils/authMiddleware';
import { renameIdDeep } from '../../service/renameId';

const PUBLIC_PROFILE_FIELDS =
    'username fullName bio avtarUrl featuredImageUrl location socialLinks role isVerified availableForAssignment createdAt updatedAt';

/** Public profile lookup. The account owner and admins also get private fields such as email and status. */
export const getUserByIdController = async (req: Request, res: Response) => {
    try {
        const { userId } = req.params;
        if (!mongoose.isObjectIdOrHexString(userId)) {
            return res.status(400).json({ success: false, message: 'Invalid ID format', data: [] });
        }

        const fields = isSelfOrAdmin(req, userId) ? '-secretId -tokensValidAfter' : `${PUBLIC_PROFILE_FIELDS} isDeleted`;
        const user = await User.findById(userId).select(fields).lean();
        if (!user || user.isDeleted) {
            return res.status(404).json({ success: false, message: 'User not found', data: [] });
        }

        return res.status(200).json({ success: true, message: 'User fetched successfully', data: renameIdDeep(user) });
    } catch (error) {
        console.error('Error fetching user:', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default getUserByIdController;
