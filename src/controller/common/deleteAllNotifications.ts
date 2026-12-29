import { Request, Response } from 'express';
import Notification from '../../model/notification.model';
import { asyncHandler } from '../../middleware/errorHandler';
import { NotificationType } from '../../interface/notification.interface';

export const deleteAllNotificationsController = asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).authUser;
    const userId = authUser?._id;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'User not authenticated',
            data: null
        });
    }

    // Optional filters from query
    const type = req.query.type as NotificationType | undefined;
    const read = req.query.read !== undefined ? req.query.read === 'true' : undefined;

    // Role-based type filtering
    const roleAllowedTypes: Record<string, NotificationType[]> = {
        artist: ['sale', 'payout', 'system'],
        buyer: ['sale', 'system'],
        admin: ['sale', 'payout', 'flagged', 'system']
    };

    const allowedTypes = roleAllowedTypes[authUser?.role] || roleAllowedTypes.buyer;

    // Build query for notifications to delete
    const deleteQuery: any = {
        userId,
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
        deleteQuery.type = type;
    }

    // If read filter is provided, apply it
    if (read !== undefined) {
        deleteQuery.read = read;
    }

    // Get count before deletion
    const countBeforeDelete = await Notification.countDocuments(deleteQuery);

    // Delete all matching notifications
    const result = await Notification.deleteMany(deleteQuery);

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
        message: `Successfully deleted ${result.deletedCount} notification(s)`,
        data: {
            deletedCount: result.deletedCount,
            unreadCount
        }
    });
});

