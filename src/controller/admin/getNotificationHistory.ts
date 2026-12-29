import { Request, Response } from 'express';
import Notification from '../../model/notification.model';
import User from '../../model/user.model';
import { asyncHandler } from '../../middleware/errorHandler';

export const getNotificationHistoryController = asyncHandler(async (req: Request, res: Response) => {
    const {
        userId,
        type,
        read,
        startDate,
        endDate,
        search,
        page = 1,
        limit = 50
    } = req.query;

    const query: any = {};

    if (userId) {
        query.userId = userId;
    }

    if (type) {
        query.type = type;
    }

    if (read !== undefined) {
        query.read = read === 'true';
    }

    if (startDate || endDate) {
        query.createdAt = {};
        if (startDate) {
            query.createdAt.$gte = new Date(startDate as string);
        }
        if (endDate) {
            query.createdAt.$lte = new Date(endDate as string);
        }
    }

    if (search) {
        query.message = { $regex: search, $options: 'i' };
    }

    const skip = (Number(page) - 1) * Number(limit);
    const total = await Notification.countDocuments(query);

    const notifications = await Notification.find(query)
        .populate('userId', 'username email role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean();

    // Get statistics
    const stats = {
        total: await Notification.countDocuments({}),
        read: await Notification.countDocuments({ read: true }),
        unread: await Notification.countDocuments({ read: false }),
        byType: {
            system: await Notification.countDocuments({ type: 'system' }),
            sale: await Notification.countDocuments({ type: 'sale' }),
            payout: await Notification.countDocuments({ type: 'payout' }),
            flagged: await Notification.countDocuments({ type: 'flagged' })
        }
    };

    return res.status(200).json({
        success: true,
        message: 'NOTIFICATIONS_FETCHED',
        data: {
            notifications,
            pagination: {
                page: Number(page),
                limit: Number(limit),
                total,
                pages: Math.ceil(total / Number(limit))
            },
            stats
        }
    });
});

