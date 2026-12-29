import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import jwt from 'jsonwebtoken';
import User from '../../model/user.model';
import { uploadSingleFileToS3, createAssetFromS3Key } from '../../service/aws/s3Service';
import { renameId } from '../../service/renameId';

const ACCESS_TOKEN_EXPIRES_IN = '24h';
const REFRESH_TOKEN_EXPIRES_IN = '7d';

// Validate JWT secrets on module load
const JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

if (!JWT_ACCESS_SECRET || !JWT_REFRESH_SECRET) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be configured in environment variables');
}

function signAccessToken(payload: object) {
    return jwt.sign(payload, JWT_ACCESS_SECRET || '', { expiresIn: ACCESS_TOKEN_EXPIRES_IN });
}

function signRefreshToken(payload: object) {
    return jwt.sign(payload, JWT_REFRESH_SECRET || '', { expiresIn: REFRESH_TOKEN_EXPIRES_IN });
}

export const updateArtistProfileController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array(),
            data: []
        });
    }

    const { username, bio, location, socialLinks, portfolio, fullName, userId: bodyUserId, availableForAssignment: availableForAssignmentRaw, featuredImageUrl: providedFeaturedImageUrl } = req.body || {};
    // Handle updateRoleToArtist from FormData (comes as string "true" or "false")
    const updateRoleToArtistRaw = req.body?.updateRoleToArtist;
    const updateRoleToArtist = updateRoleToArtistRaw === 'true' || updateRoleToArtistRaw === true;
    // Handle isOnboarding flag from FormData
    const isOnboardingRaw = req.body?.isOnboarding;
    const isOnboarding = isOnboardingRaw === 'true' || isOnboardingRaw === true;
    // Handle removal flags from FormData
    const removeAvatarRaw = req.body?.removeAvatar;
    const removeAvatar = removeAvatarRaw === 'true' || removeAvatarRaw === true;
    const removeFeaturedImageRaw = req.body?.removeFeaturedImage;
    const removeFeaturedImage = removeFeaturedImageRaw === 'true' || removeFeaturedImageRaw === true;
    // Handle availableForAssignment from FormData
    const availableForAssignment = availableForAssignmentRaw === 'true' || availableForAssignmentRaw === true;
    // Handle S3 keys (for direct uploads - faster method)
    const avatarS3Key = req.body?.avatarS3Key;
    const featuredImageS3Key = req.body?.featuredImageS3Key;
    // Legacy file uploads (fallback)
    const avatarFile = (req.files as any)?.avatar?.[0];
    const featuredImageFile = (req.files as any)?.featuredImage?.[0];

    // Use userId from request body if provided, otherwise use authenticated user's ID
    const userId = bodyUserId || (req.user as any)?.userId || (req.user as any)?.authUser?._id || (req.user as any)?.sub;
    console.log("userId", userId);

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'User not authenticated',
            data: []
        });
    }

    try {
        // Get current user
        const currentUser = await User.findById(userId).exec();
        if (!currentUser) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
                data: []
            });
        }

        // Check if username is being updated and if it's already taken
        if (username && username !== currentUser.username) {
            const existingUser = await User.findOne({ username }).exec();
            if (existingUser) {
                return res.status(400).json({
                    success: false,
                    message: 'Username already taken',
                    data: []
                });
            }
        }

        // Prepare update data
        const updateData: any = {};

        // Basic profile fields
        if (username !== undefined) updateData.username = username;
        if (fullName !== undefined) updateData.fullName = fullName;
        if (bio !== undefined) updateData.bio = bio;
        if (location !== undefined) updateData.location = location;
        if (availableForAssignmentRaw !== undefined) {
            updateData.availableForAssignment = availableForAssignment;
        }

        // Handle role update during onboarding (buyer -> artist)
        if (updateRoleToArtist === true) {
            if (currentUser.role === 'buyer') {
                updateData.role = 'artist';
                updateData.isVerified = true; // Auto-verify when becoming artist
            }
        }

        // If this is onboarding, always activate the user and verify them
        if (isOnboarding === true) {
            if (currentUser.status === 'pending') {
                updateData.status = 'active';
            }
            updateData.isVerified = true; // Auto-verify when completing onboarding
        }

        // Handle social links - generic handling for all social link types
        if (socialLinks !== undefined) {
            let parsedSocialLinks;

            // Parse socialLinks if it's a JSON string (from FormData)
            if (typeof socialLinks === 'string') {
                try {
                    parsedSocialLinks = JSON.parse(socialLinks);
                } catch (error) {
                    console.error('Error parsing socialLinks JSON:', error);
                    return res.status(400).json({
                        success: false,
                        message: 'Invalid socialLinks format',
                        data: []
                    });
                }
            } else {
                parsedSocialLinks = socialLinks;
            }

            // Ensure parsedSocialLinks is an object, not an array
            if (Array.isArray(parsedSocialLinks)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid socialLinks format: expected object, got array',
                    data: []
                });
            }

            // Ensure it's an object
            if (typeof parsedSocialLinks !== 'object' || parsedSocialLinks === null) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid socialLinks format: expected object',
                    data: []
                });
            }

            // Replace entire socialLinks object (don't merge with existing)
            // Filter out empty/null values to clean up the data
            const cleanedSocialLinks: any = {};
            Object.keys(parsedSocialLinks).forEach(key => {
                const value = parsedSocialLinks[key];
                // Only include non-empty, non-null values
                if (value !== null && value !== undefined && value !== '') {
                    cleanedSocialLinks[key] = value;
                }
            });

            updateData.socialLinks = cleanedSocialLinks;
        }

        // Handle avatar removal
        if (removeAvatar) {
            updateData.avtarUrl = null;
            updateData.avatar = null;
        }
        // Handle avatar upload via S3 key (fast method - file already uploaded)
        else if (avatarS3Key) {
            try {
                const assetInfo = await createAssetFromS3Key(avatarS3Key, userId, 'avatars');

                updateData.avtarUrl = assetInfo.url;
                updateData.avatar = {
                    key: assetInfo.key,
                    url: assetInfo.url,
                    mimeType: assetInfo.mimeType,
                    width: undefined, // Will be set if image processing is needed
                    height: undefined, // Will be set if image processing is needed
                    sizeBytes: assetInfo.sizeBytes,
                    originalFilename: assetInfo.originalFilename
                };

                // If it's an image, try to get dimensions (optional optimization)
                if (assetInfo.mimeType.startsWith('image/')) {
                    try {
                        // For now, we'll skip dimension extraction for performance
                        // Can be added later if needed
                    } catch (dimError) {
                        console.warn('Could not extract image dimensions:', dimError);
                        // Continue without dimensions
                    }
                }
            } catch (s3Error) {
                console.error('Avatar S3 key processing error:', s3Error);
                return res.status(500).json({
                    success: false,
                    message: 'Failed to process avatar from S3',
                    data: []
                });
            }
        }
        // Handle avatar upload via file (legacy method - slower)
        else if (avatarFile) {

            // Validate avatar file type
            const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
            if (!allowedTypes.includes(avatarFile.mimetype)) {
                console.log('Invalid avatar file type:', avatarFile.mimetype);
                return res.status(400).json({
                    success: false,
                    message: 'Invalid avatar file type. Only JPEG, PNG, and WebP images are allowed.',
                    data: []
                });
            }

            // Validate avatar file size (5MB limit)
            const maxAvatarSize = 5 * 1024 * 1024; // 5MB
            if (avatarFile.size > maxAvatarSize) {
                console.log('Avatar file too large:', avatarFile.size, 'bytes');
                return res.status(400).json({
                    success: false,
                    message: 'Avatar file size too large. Maximum 5MB allowed.',
                    data: []
                });
            }

            try {
                const uploadResult = await uploadSingleFileToS3(
                    avatarFile,
                    userId,
                    'avatars'
                );


                updateData.avtarUrl = uploadResult.url;
                updateData.avatar = {
                    key: uploadResult.key,
                    url: uploadResult.url,
                    mimeType: avatarFile.mimetype,
                    width: uploadResult.asset.width,
                    height: uploadResult.asset.height,
                    sizeBytes: avatarFile.size,
                    originalFilename: avatarFile.originalname
                };
            } catch (uploadError) {
                console.error('Avatar upload error:', uploadError);
                return res.status(500).json({
                    success: false,
                    message: 'Failed to upload avatar',
                    data: []
                });
            }
        }

        // Handle featured image/video removal
        if (removeFeaturedImage) {
            updateData.featuredImageUrl = null;
            updateData.featuredImage = null;
        }
        // Handle featured image/video upload via S3 key (fast method - file already uploaded)
        else if (featuredImageS3Key) {
            try {
                const assetInfo = await createAssetFromS3Key(featuredImageS3Key, userId, 'featured-images');
                const isImage = assetInfo.mimeType.startsWith('image/');
                const isVideo = assetInfo.mimeType.startsWith('video/');

                if (!isImage && !isVideo) {
                    return res.status(400).json({
                        success: false,
                        message: 'Invalid featured media file type. Only images and videos are allowed.',
                        data: []
                    });
                }

                updateData.featuredImageUrl = assetInfo.url;
                updateData.featuredImage = {
                    key: assetInfo.key,
                    url: assetInfo.url,
                    mimeType: assetInfo.mimeType,
                    width: isImage ? undefined : undefined, // Will be set if image processing is needed
                    height: isImage ? undefined : undefined, // Will be set if image processing is needed
                    sizeBytes: assetInfo.sizeBytes,
                    originalFilename: assetInfo.originalFilename
                };

                // If it's an image, try to get dimensions (optional optimization)
                if (isImage) {
                    try {
                        // For now, we'll skip dimension extraction for performance
                        // Can be added later if needed
                    } catch (dimError) {
                        console.warn('Could not extract image dimensions:', dimError);
                        // Continue without dimensions
                    }
                }
            } catch (s3Error) {
                console.error('Featured image S3 key processing error:', s3Error);
                return res.status(500).json({
                    success: false,
                    message: 'Failed to process featured media from S3',
                    data: []
                });
            }
        }
        // Handle featured image/video URL provided directly (from media library selection)
        else if (providedFeaturedImageUrl) {
            // Simply set the URL - the asset already exists in the system
            updateData.featuredImageUrl = providedFeaturedImageUrl;
        }
        // Handle featured image/video upload via file (legacy method - slower)
        else if (featuredImageFile) {
            const isImage = featuredImageFile.mimetype.startsWith('image/');
            const isVideo = featuredImageFile.mimetype.startsWith('video/');

            // Validate featured media file type
            const allowedImageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
            const allowedVideoTypes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo'];

            if (!isImage && !isVideo) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid featured media file type. Only JPEG, PNG, WebP images or MP4, WebM, MOV, AVI videos are allowed.',
                    data: []
                });
            }

            if (isImage && !allowedImageTypes.includes(featuredImageFile.mimetype)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid featured image file type. Only JPEG, PNG, and WebP images are allowed.',
                    data: []
                });
            }

            if (isVideo && !allowedVideoTypes.includes(featuredImageFile.mimetype)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid featured video file type. Only MP4, WebM, MOV, and AVI videos are allowed.',
                    data: []
                });
            }

            // Validate file size (10MB for images, 100MB for videos)
            const maxImageSize = 10 * 1024 * 1024; // 10MB
            const maxVideoSize = 100 * 1024 * 1024; // 100MB

            if (isImage && featuredImageFile.size > maxImageSize) {
                return res.status(400).json({
                    success: false,
                    message: 'Featured image file size too large. Maximum 10MB allowed.',
                    data: []
                });
            }

            if (isVideo && featuredImageFile.size > maxVideoSize) {
                return res.status(400).json({
                    success: false,
                    message: 'Featured video file size too large. Maximum 100MB allowed.',
                    data: []
                });
            }

            try {
                const uploadResult = await uploadSingleFileToS3(
                    featuredImageFile,
                    userId,
                    'featured-images'
                );

                updateData.featuredImageUrl = uploadResult.url;
                updateData.featuredImage = {
                    key: uploadResult.key,
                    url: uploadResult.url,
                    mimeType: featuredImageFile.mimetype,
                    width: isImage ? uploadResult.asset?.width : undefined,
                    height: isImage ? uploadResult.asset?.height : undefined,
                    sizeBytes: featuredImageFile.size,
                    originalFilename: featuredImageFile.originalname
                };
            } catch (uploadError) {
                console.error('Featured media upload error:', uploadError);
                return res.status(500).json({
                    success: false,
                    message: 'Failed to upload featured media',
                    data: []
                });
            }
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

        const userData = renameId(updatedUser.toJSON());

        // If this is onboarding, generate and return tokens
        if (isOnboarding === true) {
            const userIdString = String(updatedUser._id);
            const payload = {
                userId: userIdString,
                role: updatedUser.role,
            };

            const accessToken = signAccessToken(payload);
            const refreshToken = signRefreshToken(payload);

            return res.status(200).json({
                success: true,
                message: 'Artist profile updated successfully',
                data: {
                    ...userData,
                    accessToken,
                    refreshToken,
                    user: {
                        id: userData.id,
                        email: userData.email,
                        username: userData.username,
                        role: userData.role,
                        status: userData.status
                    }
                }
            });
        }

        // Regular update response (no tokens)
        return res.status(200).json({
            success: true,
            message: 'Artist profile updated successfully',
            data: userData
        });

    } catch (error) {
        console.error('Update artist profile error:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR',
            data: []
        });
    }
};

export default updateArtistProfileController;
