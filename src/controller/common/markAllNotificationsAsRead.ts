import { Request, Response } from 'express';
import Notification from '../../model/notification.model';
import { asyncHandler } from '../../middleware/errorHandler';
import { NotificationType } from '../../interface/notification.interface';

export const markAllNotificationsAsReadController = asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).authUser;
    const userId = authUser?._id;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'User not authenticated',
            data: null
        });
    }

    // Optional type filter from query
    const type = req.query.type as NotificationType | undefined;

    // Role-based type filtering
    const roleAllowedTypes: Record<string, NotificationType[]> = {
        artist: ['sale', 'payout', 'system'],
        buyer: ['sale', 'system'],
        admin: ['sale', 'payout', 'flagged', 'system']
    };

    const allowedTypes = roleAllowedTypes[authUser?.role] || roleAllowedTypes.buyer;

    // Build query for notifications to mark as read
    const updateQuery: any = {
        userId,
        read: false,
        type: { $in: allowedTypes }
    };

    // If type filter is provided, validate and apply it
    if (type) {
        if (!allowedTypes.includes(type)) {
            return res.status(403).json({
                success: false,
                message: `Notification type '${type}' is not accessible for your role`,
                data: null
            });
        }
        updateQuery.type = type;
    }

    // Mark all matching unread notifications as read
    const result = await Notification.updateMany(
        updateQuery,
        { read: true }
    );

    // Get updated unread count (respects role-based filtering)
    const unreadQuery: any = {
        userId,
        read: false,
        type: { $in: allowedTypes }
    };

    // If type filter was applied, include it in unread count
    if (type && allowedTypes.includes(type)) {
        unreadQuery.type = type;
    }

    const unreadCount = await Notification.countDocuments(unreadQuery);

    return res.status(200).json({
        success: true,
        message: `Successfully marked ${result.modifiedCount} notification(s) as read`,
        data: {
            modifiedCount: result.modifiedCount,
            unreadCount
        }
    });
});

