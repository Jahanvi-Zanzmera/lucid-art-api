import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import User from '../../model/user.model';
import { SocialLinks } from '../../interface/user.interface';
import { renameId } from '../../service/renameId';

export const updateProfileController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array(),
            data: []
        });
    }

    const { username, bio, socialLinks, location, availableForAssignment } = req.body || {};
    const userId = (req.user as any)?.authUser?._id || (req.user as any)?.userId || (req.user as any)?.sub;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'User not authenticated',
            data: []
        });
    }

    try {
        // Check if username is being updated and if it's already taken
        if (username) {
            const existingUser = await User.findOne({
                username,
                _id: { $ne: userId }
            }).exec();

            if (existingUser) {
                return res.status(400).json({
                    success: false,
                    message: 'USERNAME_ALREADY_EXISTS',
                    data: []
                });
            }
        }

        // Get current user data to preserve existing social links
        const currentUser = await User.findById(userId).select('socialLinks').lean();
        if (!currentUser) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
                data: []
            });
        }

        // Prepare update object
        const updateData: any = {};

        if (username !== undefined) updateData.username = username;
        if (bio !== undefined) updateData.bio = bio;
        if (location !== undefined) updateData.location = location;
        if (availableForAssignment !== undefined) {
            // Convert string 'true'/'false' to boolean
            updateData.availableForAssignment = availableForAssignment === 'true' || availableForAssignment === true;
        }
        if (socialLinks !== undefined) {
            // Merge with existing social links - only update provided fields
            const existingSocialLinks = currentUser.socialLinks || {};
            const updatedSocialLinks = { ...existingSocialLinks };

            // Only update the social links that are provided in the request
            if (socialLinks.website !== undefined) updatedSocialLinks.website = socialLinks.website;
            if (socialLinks.twitter !== undefined) updatedSocialLinks.twitter = socialLinks.twitter;
            if (socialLinks.instagram !== undefined) updatedSocialLinks.instagram = socialLinks.instagram;
            if (socialLinks.facebook !== undefined) updatedSocialLinks.facebook = socialLinks.facebook;
            if (socialLinks.youtube !== undefined) updatedSocialLinks.youtube = socialLinks.youtube;
            if (socialLinks.tiktok !== undefined) updatedSocialLinks.tiktok = socialLinks.tiktok;

            // Remove fields that are explicitly set to null or empty string
            Object.keys(updatedSocialLinks).forEach(key => {
                if (socialLinks[key] === null || socialLinks[key] === '') {
                    delete updatedSocialLinks[key];
                }
            });

            updateData.socialLinks = updatedSocialLinks;
        }

        // Update user profile
        const updatedUser = await User.findByIdAndUpdate(
            userId,
            updateData,
            { new: true, runValidators: true }
        ).exec();

        if (!updatedUser) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
                data: []
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Profile updated successfully',
            data: renameId(updatedUser.toJSON())
        });

    } catch (error) {
        console.error('Update profile error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};

export default updateProfileController;
