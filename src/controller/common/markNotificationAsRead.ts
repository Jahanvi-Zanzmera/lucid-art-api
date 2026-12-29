import { Request, Response } from 'express';
import Notification from '../../model/notification.model';
import { asyncHandler } from '../../middleware/errorHandler';
import mongoose from 'mongoose';

export const markNotificationAsReadController = asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).authUser;
    const userId = authUser?._id;
    const { notificationId } = req.params;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'User not authenticated',
            data: null
        });
    }

    if (!notificationId || !mongoose.Types.ObjectId.isValid(notificationId)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid notification ID format',
            data: null
        });
    }

    // Role-based type filtering
    const roleAllowedTypes: Record<string, string[]> = {
        artist: ['sale', 'payout', 'system'],
        buyer: ['sale', 'system'],
        admin: ['sale', 'payout', 'flagged', 'system']
    };

    const allowedTypes = roleAllowedTypes[authUser?.role] || roleAllowedTypes.buyer;

    // Ensure notification belongs to the user and is accessible by their role
    const notification = await Notification.findOne({
        _id: notificationId,
        userId,
        type: { $in: allowedTypes }
    }).lean();

    if (!notification) {
        return res.status(404).json({
            success: false,
            message: 'Notification not found or you do not have permission to access it',
            data: null
        });
    }

    // If already read, return early
    if (notification.read) {
        const unreadCount = await Notification.countDocuments({
            userId,
            read: false,
            type: { $in: allowedTypes }
        });

        return res.status(200).json({
            success: true,
            message: 'Notification is already marked as read',
            data: {
                notification,
                unreadCount
            }
        });
    }

    // Mark as read
    const updatedNotification = await Notification.findByIdAndUpdate(
        notificationId,
        { read: true },
        { new: true }
    ).lean();

    // Get updated unread count (respects role-based filtering)
    const unreadCount = await Notification.countDocuments({
        userId,
        read: false,
        type: { $in: allowedTypes }
    });

    return res.status(200).json({
        success: true,
        message: 'Notification marked as read successfully',
        data: {
            notification: updatedNotification,
            unreadCount
        }
    });
});

