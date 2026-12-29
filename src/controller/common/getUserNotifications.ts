import { Request, Response } from 'express';
import Notification from '../../model/notification.model';
import { asyncHandler } from '../../middleware/errorHandler';
import { NotificationType } from '../../interface/notification.interface';
import { getUserNotificationPreferences } from '../../service/notificationPreferences.service';
import { NotificationCategory } from '../../service/notificationPreferences.service';

export const getUserNotificationsController = asyncHandler(async (req: Request, res: Response) => {
    const authUser = (req as any).authUser;
    const userId = authUser?._id;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: 'User not authenticated',
            data: null
        });
    }

    // Parse and validate query parameters
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const type = req.query.type as NotificationType | undefined;
    const read = req.query.read !== undefined ? req.query.read === 'true' : undefined;
    const startDate = req.query.startDate as string | undefined;
    const endDate = req.query.endDate as string | undefined;
    const sortBy = (req.query.sortBy as string) || 'createdAt';
    const sortOrder = (req.query.sortOrder as string) === 'asc' ? 1 : -1;

    // Validate type if provided
    const validTypes: NotificationType[] = ['sale', 'payout', 'flagged', 'system'];
    if (type && !validTypes.includes(type)) {
        return res.status(400).json({
            success: false,
            message: `Invalid notification type. Allowed types: ${validTypes.join(', ')}`,
            data: null
        });
    }

    // Build query - only current user's notifications
    const query: any = { userId };

    // Role-based type filtering
    const roleAllowedTypes: Record<string, NotificationType[]> = {
        artist: ['sale', 'payout', 'system'],
        buyer: ['sale', 'system'],
        admin: validTypes
    };

    const allowedTypes = roleAllowedTypes[authUser?.role] || roleAllowedTypes.buyer;

    // Ensure allowedTypes is always an array
    if (!Array.isArray(allowedTypes) || allowedTypes.length === 0) {
        console.error('Invalid allowedTypes:', { role: authUser?.role, allowedTypes });
        return res.status(500).json({
            success: false,
            message: 'Invalid user role configuration',
            data: null
        });
    }

    if (type) {
        // Validate type is allowed for user's role
        if (allowedTypes.includes(type)) {
            query.type = type;
        } else {
            return res.status(403).json({
                success: false,
                message: `Notification type '${type}' is not accessible for your role`,
                data: null
            });
        }
    } else {
        // Filter by role-allowed types
        query.type = { $in: allowedTypes };
    }

    // Read status filter
    if (read !== undefined) {
        query.read = read;
    }

    // Date range filtering
    if (startDate || endDate) {
        const dateQuery: any = {};
        if (startDate) {
            const start = new Date(startDate);
            if (isNaN(start.getTime())) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid startDate format. Use ISO 8601 format (YYYY-MM-DD)',
                    data: null
                });
            }
            dateQuery.$gte = start;
        }
        if (endDate) {
            const end = new Date(endDate);
            if (isNaN(end.getTime())) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid endDate format. Use ISO 8601 format (YYYY-MM-DD)',
                    data: null
                });
            }
            // Set to end of day
            end.setHours(23, 59, 59, 999);
            dateQuery.$lte = end;
        }
        // Only add createdAt query if we have at least one valid date
        if (Object.keys(dateQuery).length > 0) {
            query.createdAt = dateQuery;
        }
    }

    const skip = (page - 1) * limit;

    // Map notification types to preference categories
    const typeToCategoryMap: Record<NotificationType, NotificationCategory> = {
        'sale': 'artworkSales',
        'payout': 'payoutUpdates',
        'flagged': 'artworkFlagged',
        'system': 'systemUpdates'
    };

    // Get user's notification preferences to filter by in-app settings
    let userPreferences;
    try {
        userPreferences = await getUserNotificationPreferences(userId);
    } catch (error) {
        console.error('Error fetching notification preferences:', error);
        // Continue without filtering if preferences can't be loaded
    }

    // Build unread count query (respects role-based filtering)
    const unreadQuery: any = {
        userId,
        read: false,
        type: { $in: allowedTypes }
    };

    // If type filter is applied, include it in unread count
    if (type && allowedTypes.includes(type)) {
        unreadQuery.type = type;
    }

    // Validate sort field
    const allowedSortFields = ['createdAt', 'read', 'type'];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    const sortOptions: any = { [sortField]: sortOrder };

    // Get all notifications first (we'll filter by preferences after)
    const [notificationsRaw, total, unreadCountRaw] = await Promise.all([
        Notification.find(query)
            .sort(sortOptions)
            .skip(skip)
            .limit(limit)
            .lean(),
        Notification.countDocuments(query),
        Notification.find(unreadQuery).lean() // Get all unread to filter properly
    ]);

    // Transform _id to id
    let notifications = notificationsRaw.map((notification: any) => {
        const { _id, __v, ...rest } = notification;
        return {
            ...rest,
            id: _id ? _id.toString() : undefined
        };
    });

    let unreadNotifications = unreadCountRaw.map((notification: any) => {
        const { _id, __v, ...rest } = notification;
        return {
            ...rest,
            id: _id ? _id.toString() : undefined
        };
    });

    // Filter notifications based on user's in-app preferences
    if (userPreferences) {
        notifications = notifications.filter((notification: any) => {
            const category = typeToCategoryMap[notification.type as NotificationType];
            if (!category) {
                // If type doesn't map to a category, allow it (fail open)
                return true;
            }

            // Check if in-app notifications are enabled for this category
            const inAppPrefs = userPreferences.preferences.inApp;
            const isEnabled = inAppPrefs[category];

            // Only show notification if preference is explicitly true
            return isEnabled === true;
        });

        // Filter unread notifications the same way
        unreadNotifications = unreadNotifications.filter((notification: any) => {
            const category = typeToCategoryMap[notification.type as NotificationType];
            if (!category) {
                return true;
            }

            const inAppPrefs = userPreferences.preferences.inApp;
            const isEnabled = inAppPrefs[category];
            return isEnabled === true;
        });
    }

    // Calculate filtered unread count
    const filteredUnreadCount = unreadNotifications.length;

    return res.status(200).json({
        success: true,
        message: 'Notifications fetched successfully',
        data: {
            notifications,
            unreadCount: userPreferences ? filteredUnreadCount : unreadCountRaw.length,
            pagination: {
                page,
                limit,
                total: userPreferences ? notifications.length : total, // Use filtered count if preferences applied
                pages: Math.ceil((userPreferences ? notifications.length : total) / limit),
                hasNextPage: (userPreferences ? notifications.length : total) > page * limit,
                hasPrevPage: page > 1
            }
        }
    });
});
