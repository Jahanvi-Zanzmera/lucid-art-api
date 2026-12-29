import { Request, Response } from 'express';
import User from '../../model/user.model';
import { renameId } from '../../service/renameId';

export const getCurrentUserController = async (req: Request, res: Response) => {
    try {
        const userId = (req.user as any)?.userId || (req.user as any)?.sub;
        if (!userId) {
            return res.status(401).json({ success: false, message: 'User not authenticated', data: [] });
        }

        const user = await User.findById(userId).lean();
        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found', data: [] });
        }


        return res.status(200).json({
            success: true,
            message: 'User fetched successfully',
            data: renameId({
                id: user._id,
                email: user.email,
                role: user.role,
                username: user.username,
                fullName: user.fullName,
                status: user.status,
                avtarUrl: user.avtarUrl,
                featuredImageUrl: user.featuredImageUrl,
                location: user.location,
                isDeleted: user.isDeleted,
                isVerified: user.isVerified,
                termsAccepted: user.termsAccepted,
                createdAt: user.createdAt,
                updatedAt: user.updatedAt,
                bio: user.bio,
                socialLinks: user.socialLinks,
                availableForAssignment: user.availableForAssignment,
            })
        });

    } catch (error) {
        console.error('getCurrentUserController error', error);
        return res.status(500).json({ success: false, message: 'INTERNAL_SERVER_ERROR', data: [] });
    }
};

export default getCurrentUserController;
