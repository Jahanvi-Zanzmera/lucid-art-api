import mongoose from 'mongoose';
import { AdminQueryParams } from './admin-intent.types';

/**
 * AdminDataService - Provides admin analytics and data queries
 * Centralized service for all admin dashboard data needs
 */
class AdminDataService {
    /**
     * Get date range from period parameter
     */
    private getDateRange(period?: AdminQueryParams['period']): { start: Date; end: Date } {
        const now = new Date();
        const end = new Date(now);
        let start = new Date(now);

        switch (period) {
            case 'today':
                start.setHours(0, 0, 0, 0);
                break;
            case 'yesterday':
                start.setDate(start.getDate() - 1);
                start.setHours(0, 0, 0, 0);
                end.setDate(end.getDate() - 1);
                end.setHours(23, 59, 59, 999);
                break;
            case 'this_week':
                start.setDate(start.getDate() - start.getDay());
                start.setHours(0, 0, 0, 0);
                break;
            case 'last_week':
                start.setDate(start.getDate() - start.getDay() - 7);
                start.setHours(0, 0, 0, 0);
                end.setDate(end.getDate() - end.getDay() - 1);
                end.setHours(23, 59, 59, 999);
                break;
            case 'this_month':
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                break;
            case 'last_month':
                start.setMonth(start.getMonth() - 1);
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                end.setDate(0);
                end.setHours(23, 59, 59, 999);
                break;
            case 'this_quarter':
                const quarter = Math.floor(start.getMonth() / 3);
                start.setMonth(quarter * 3);
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                break;
            case 'this_year':
                start.setMonth(0);
                start.setDate(1);
                start.setHours(0, 0, 0, 0);
                break;
            case 'all_time':
            default:
                start = new Date(0); // Beginning of time
                break;
        }

        return { start, end };
    }

    // ============================================================================
    // REVENUE & PAYMENTS
    // ============================================================================

    /**
     * Get revenue statistics
     */
    async getRevenueStats(params?: AdminQueryParams): Promise<{
        total: number;
        currency: string;
        byPeriod: { date: string; amount: number }[];
        byArtist: { artistId: string; name: string; amount: number }[];
        comparison: { current: number; previous: number; changePercent: number };
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const { start, end } = this.getDateRange(params?.period);
        const limit = params?.limit || 10;

        // Get total revenue
        const revenueAgg = await db.collection('payments').aggregate([
            {
                $match: {
                    status: 'completed',
                    createdAt: { $gte: start, $lte: end },
                }
            },
            {
                $group: {
                    _id: null,
                    total: { $sum: '$amount' },
                }
            }
        ]).toArray();

        const total = revenueAgg[0]?.total || 0;

        // Get revenue by day
        const byPeriodAgg = await db.collection('payments').aggregate([
            {
                $match: {
                    status: 'completed',
                    createdAt: { $gte: start, $lte: end },
                }
            },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                    amount: { $sum: '$amount' },
                }
            },
            { $sort: { _id: 1 } },
        ]).toArray();

        const byPeriod = byPeriodAgg.map(p => ({
            date: p._id,
            amount: p.amount,
        }));

        // Get revenue by artist
        const byArtistAgg = await db.collection('payments').aggregate([
            {
                $match: {
                    status: 'completed',
                    createdAt: { $gte: start, $lte: end },
                }
            },
            {
                $group: {
                    _id: '$artistId',
                    amount: { $sum: '$amount' },
                }
            },
            { $sort: { amount: -1 } },
            { $limit: limit },
            {
                $lookup: {
                    from: 'users',
                    localField: '_id',
                    foreignField: '_id',
                    as: 'artist',
                }
            },
            { $unwind: { path: '$artist', preserveNullAndEmptyArrays: true } },
        ]).toArray();

        const byArtist = byArtistAgg.map(a => ({
            artistId: a._id?.toString() || 'unknown',
            name: a.artist?.username || a.artist?.email || 'Unknown Artist',
            amount: a.amount,
        }));

        // Calculate comparison with previous period
        const periodDuration = end.getTime() - start.getTime();
        const previousStart = new Date(start.getTime() - periodDuration);
        const previousEnd = new Date(start.getTime() - 1);

        const previousAgg = await db.collection('payments').aggregate([
            {
                $match: {
                    status: 'completed',
                    createdAt: { $gte: previousStart, $lte: previousEnd },
                }
            },
            {
                $group: {
                    _id: null,
                    total: { $sum: '$amount' },
                }
            }
        ]).toArray();

        const previousTotal = previousAgg[0]?.total || 0;
        const changePercent = previousTotal > 0
            ? ((total - previousTotal) / previousTotal) * 100
            : total > 0 ? 100 : 0;

        return {
            total,
            currency: 'USD',
            byPeriod,
            byArtist,
            comparison: {
                current: total,
                previous: previousTotal,
                changePercent: Math.round(changePercent * 10) / 10,
            },
        };
    }

    /**
     * Get payment summary
     */
    async getPaymentSummary(params?: AdminQueryParams): Promise<{
        total: number;
        completed: { count: number; amount: number };
        pending: { count: number; amount: number };
        failed: { count: number; amount: number };
        refunded: { count: number; amount: number };
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const { start, end } = this.getDateRange(params?.period);

        const agg = await db.collection('payments').aggregate([
            {
                $match: {
                    createdAt: { $gte: start, $lte: end },
                }
            },
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 },
                    amount: { $sum: '$amount' },
                }
            }
        ]).toArray();

        const statusMap = new Map(agg.map(a => [a._id, { count: a.count, amount: a.amount }]));

        return {
            total: agg.reduce((sum, a) => sum + a.count, 0),
            completed: statusMap.get('completed') || { count: 0, amount: 0 },
            pending: statusMap.get('pending') || { count: 0, amount: 0 },
            failed: statusMap.get('failed') || { count: 0, amount: 0 },
            refunded: statusMap.get('refunded') || { count: 0, amount: 0 },
        };
    }

    // ============================================================================
    // USER ANALYTICS
    // ============================================================================

    /**
     * Get user statistics
     */
    async getUserStats(params?: AdminQueryParams): Promise<{
        total: number;
        artists: number;
        buyers: number;
        admins: number;
        active: number;
        suspended: number;
        newToday: number;
        newThisWeek: number;
        newThisMonth: number;
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const now = new Date();
        const todayStart = new Date(now);
        todayStart.setHours(0, 0, 0, 0);

        const weekStart = new Date(now);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        weekStart.setHours(0, 0, 0, 0);

        const monthStart = new Date(now);
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);

        const agg = await db.collection('users').aggregate([
            {
                $facet: {
                    byRole: [
                        { $group: { _id: '$role', count: { $sum: 1 } } }
                    ],
                    byStatus: [
                        { $group: { _id: '$status', count: { $sum: 1 } } }
                    ],
                    newToday: [
                        { $match: { createdAt: { $gte: todayStart } } },
                        { $count: 'count' }
                    ],
                    newThisWeek: [
                        { $match: { createdAt: { $gte: weekStart } } },
                        { $count: 'count' }
                    ],
                    newThisMonth: [
                        { $match: { createdAt: { $gte: monthStart } } },
                        { $count: 'count' }
                    ],
                    total: [
                        { $count: 'count' }
                    ]
                }
            }
        ]).toArray();

        const result = agg[0];
        const roleMap = new Map<string, number>(result.byRole.map((r: any) => [r._id, r.count]));
        const statusMap = new Map<string, number>(result.byStatus.map((s: any) => [s._id, s.count]));

        return {
            total: result.total[0]?.count || 0,
            artists: roleMap.get('artist') ?? 0,
            buyers: roleMap.get('buyer') ?? 0,
            admins: roleMap.get('admin') ?? 0,
            active: statusMap.get('active') ?? 0,
            suspended: statusMap.get('suspended') ?? 0,
            newToday: result.newToday[0]?.count || 0,
            newThisWeek: result.newThisWeek[0]?.count || 0,
            newThisMonth: result.newThisMonth[0]?.count || 0,
        };
    }

    /**
     * Get user growth trends
     */
    async getUserGrowth(params?: AdminQueryParams): Promise<{
        labels: string[];
        artists: number[];
        buyers: number[];
        total: number[];
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const { start, end } = this.getDateRange(params?.period || 'this_month');

        const agg = await db.collection('users').aggregate([
            {
                $match: {
                    createdAt: { $gte: start, $lte: end },
                }
            },
            {
                $group: {
                    _id: {
                        date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                        role: '$role',
                    },
                    count: { $sum: 1 },
                }
            },
            { $sort: { '_id.date': 1 } },
        ]).toArray();

        // Organize data by date
        const dateMap = new Map<string, { artists: number; buyers: number }>();
        agg.forEach(item => {
            const date = item._id.date;
            if (!dateMap.has(date)) {
                dateMap.set(date, { artists: 0, buyers: 0 });
            }
            const entry = dateMap.get(date)!;
            if (item._id.role === 'artist') entry.artists = item.count;
            if (item._id.role === 'buyer') entry.buyers = item.count;
        });

        const sortedDates = Array.from(dateMap.keys()).sort();

        return {
            labels: sortedDates,
            artists: sortedDates.map(d => dateMap.get(d)?.artists || 0),
            buyers: sortedDates.map(d => dateMap.get(d)?.buyers || 0),
            total: sortedDates.map(d => {
                const entry = dateMap.get(d);
                return (entry?.artists || 0) + (entry?.buyers || 0);
            }),
        };
    }

    /**
     * Get top performing artists
     */
    async getTopArtists(params?: AdminQueryParams): Promise<{
        artists: {
            id: string;
            name: string;
            email: string;
            artworkCount: number;
            totalViews: number;
            totalSales: number;
            revenue: number;
        }[];
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const limit = params?.limit || 10;
        const { start, end } = this.getDateRange(params?.period);

        const agg = await db.collection('users').aggregate([
            { $match: { role: 'artist', isDeleted: { $ne: true } } },
            {
                $lookup: {
                    from: 'artworks',
                    localField: '_id',
                    foreignField: 'artist',
                    as: 'artworks',
                }
            },
            {
                $lookup: {
                    from: 'payments',
                    let: { artistId: '$_id' },
                    pipeline: [
                        {
                            $match: {
                                $expr: { $eq: ['$artistId', '$$artistId'] },
                                status: 'completed',
                                createdAt: { $gte: start, $lte: end },
                            }
                        }
                    ],
                    as: 'payments',
                }
            },
            {
                $project: {
                    username: 1,
                    email: 1,
                    artworkCount: { $size: '$artworks' },
                    totalViews: { $sum: '$artworks.views' },
                    totalSales: { $size: '$payments' },
                    revenue: { $sum: '$payments.amount' },
                }
            },
            { $sort: { revenue: -1 } },
            { $limit: limit },
        ]).toArray();

        return {
            artists: agg.map(a => ({
                id: a._id.toString(),
                name: a.username || 'Unknown',
                email: a.email,
                artworkCount: a.artworkCount,
                totalViews: a.totalViews || 0,
                totalSales: a.totalSales,
                revenue: a.revenue,
            })),
        };
    }

    /**
     * Get top buyers/spenders
     */
    async getTopBuyers(params?: AdminQueryParams): Promise<{
        buyers: {
            id: string;
            name: string;
            email: string;
            purchases: number;
            totalSpent: number;
        }[];
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const limit = params?.limit || 10;
        const { start, end } = this.getDateRange(params?.period);

        const agg = await db.collection('payments').aggregate([
            {
                $match: {
                    status: 'completed',
                    createdAt: { $gte: start, $lte: end },
                }
            },
            {
                $group: {
                    _id: '$buyerId',
                    purchases: { $sum: 1 },
                    totalSpent: { $sum: '$amount' },
                }
            },
            { $sort: { totalSpent: -1 } },
            { $limit: limit },
            {
                $lookup: {
                    from: 'users',
                    localField: '_id',
                    foreignField: '_id',
                    as: 'buyer',
                }
            },
            { $unwind: { path: '$buyer', preserveNullAndEmptyArrays: true } },
        ]).toArray();

        return {
            buyers: agg.map(b => ({
                id: b._id?.toString() || 'unknown',
                name: b.buyer?.username || 'Unknown',
                email: b.buyer?.email || 'unknown',
                purchases: b.purchases,
                totalSpent: b.totalSpent,
            })),
        };
    }

    /**
     * Lookup specific user
     */
    async lookupUser(params: AdminQueryParams): Promise<{
        found: boolean;
        user?: {
            id: string;
            username: string;
            email: string;
            role: string;
            status: string;
            createdAt: Date;
            artworkCount?: number;
            purchaseCount?: number;
            revenue?: number;
        };
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const query: any = {};
        if (params.userId) {
            try {
                query._id = new mongoose.Types.ObjectId(params.userId);
            } catch {
                query._id = params.userId;
            }
        } else if (params.email) {
            query.email = { $regex: params.email, $options: 'i' };
        } else if (params.username) {
            query.username = { $regex: params.username, $options: 'i' };
        } else {
            return { found: false };
        }

        const user = await db.collection('users').findOne(query);
        if (!user) return { found: false };

        // Get additional stats based on role
        let stats: any = {};
        if (user.role === 'artist') {
            const artworkCount = await db.collection('artworks').countDocuments({ artist: user._id });
            const revenueAgg = await db.collection('payments').aggregate([
                { $match: { artistId: user._id, status: 'completed' } },
                { $group: { _id: null, total: { $sum: '$amount' } } }
            ]).toArray();
            stats = {
                artworkCount,
                revenue: revenueAgg[0]?.total || 0,
            };
        } else if (user.role === 'buyer') {
            const purchaseCount = await db.collection('payments').countDocuments({
                buyerId: user._id,
                status: 'completed'
            });
            stats = { purchaseCount };
        }

        return {
            found: true,
            user: {
                id: user._id.toString(),
                username: user.username || 'N/A',
                email: user.email,
                role: user.role,
                status: user.status,
                createdAt: user.createdAt,
                ...stats,
            },
        };
    }

    // ============================================================================
    // CONTENT ANALYTICS
    // ============================================================================

    /**
     * Get artwork statistics
     */
    async getArtworkStats(params?: AdminQueryParams): Promise<{
        total: number;
        published: number;
        draft: number;
        pendingReview: number;
        uploadedToday: number;
        uploadedThisWeek: number;
        totalViews: number;
        totalSaves: number;
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const now = new Date();
        const todayStart = new Date(now);
        todayStart.setHours(0, 0, 0, 0);

        const weekStart = new Date(now);
        weekStart.setDate(weekStart.getDate() - weekStart.getDay());
        weekStart.setHours(0, 0, 0, 0);

        const agg = await db.collection('artworks').aggregate([
            {
                $facet: {
                    byStatus: [
                        { $group: { _id: '$status', count: { $sum: 1 } } }
                    ],
                    uploadedToday: [
                        { $match: { createdAt: { $gte: todayStart } } },
                        { $count: 'count' }
                    ],
                    uploadedThisWeek: [
                        { $match: { createdAt: { $gte: weekStart } } },
                        { $count: 'count' }
                    ],
                    totals: [
                        {
                            $group: {
                                _id: null,
                                total: { $sum: 1 },
                                views: { $sum: '$views' },
                                saves: { $sum: '$saves' },
                            }
                        }
                    ]
                }
            }
        ]).toArray();

        const result = agg[0];
        const statusMap = new Map<string, number>(result.byStatus.map((s: any) => [s._id, s.count]));
        const totals = result.totals[0] || { total: 0, views: 0, saves: 0 };

        return {
            total: totals.total,
            published: statusMap.get('published') ?? 0,
            draft: statusMap.get('draft') ?? 0,
            pendingReview: statusMap.get('pending_review') ?? statusMap.get('pending') ?? 0,
            uploadedToday: result.uploadedToday[0]?.count || 0,
            uploadedThisWeek: result.uploadedThisWeek[0]?.count || 0,
            totalViews: totals.views || 0,
            totalSaves: totals.saves || 0,
        };
    }

    /**
     * Get trending artworks
     */
    async getTrendingArtworks(params?: AdminQueryParams): Promise<{
        artworks: {
            id: string;
            title: string;
            artistName: string;
            views: number;
            saves: number;
            createdAt: Date;
        }[];
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const limit = params?.limit || 10;
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

        const agg = await db.collection('artworks').aggregate([
            {
                $match: {
                    status: 'published',
                    createdAt: { $gte: sevenDaysAgo },
                }
            },
            {
                $lookup: {
                    from: 'users',
                    localField: 'artist',
                    foreignField: '_id',
                    as: 'artistData',
                }
            },
            { $unwind: { path: '$artistData', preserveNullAndEmptyArrays: true } },
            {
                $project: {
                    title: 1,
                    artistName: '$artistData.username',
                    views: { $ifNull: ['$views', 0] },
                    saves: { $ifNull: ['$saves', 0] },
                    createdAt: 1,
                    score: { $add: [{ $ifNull: ['$views', 0] }, { $multiply: [{ $ifNull: ['$saves', 0] }, 2] }] },
                }
            },
            { $sort: { score: -1 } },
            { $limit: limit },
        ]).toArray();

        return {
            artworks: agg.map(a => ({
                id: a._id.toString(),
                title: a.title || 'Untitled',
                artistName: a.artistName || 'Unknown',
                views: a.views,
                saves: a.saves,
                createdAt: a.createdAt,
            })),
        };
    }

    /**
     * Get category analytics
     */
    async getCategoryAnalytics(params?: AdminQueryParams): Promise<{
        categories: {
            category: string;
            count: number;
            views: number;
            saves: number;
        }[];
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const limit = params?.limit || 10;

        const agg = await db.collection('artworks').aggregate([
            { $match: { status: 'published' } },
            { $unwind: '$categories' },
            {
                $group: {
                    _id: '$categories',
                    count: { $sum: 1 },
                    views: { $sum: { $ifNull: ['$views', 0] } },
                    saves: { $sum: { $ifNull: ['$saves', 0] } },
                }
            },
            { $sort: { count: -1 } },
            { $limit: limit },
        ]).toArray();

        return {
            categories: agg.map(c => ({
                category: c._id || 'Uncategorized',
                count: c.count,
                views: c.views,
                saves: c.saves,
            })),
        };
    }

    // ============================================================================
    // MODERATION
    // ============================================================================

    /**
     * Get pending reviews count and list
     */
    async getPendingReviews(params?: AdminQueryParams): Promise<{
        count: number;
        items: {
            id: string;
            title: string;
            artistName: string;
            submittedAt: Date;
        }[];
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const limit = params?.limit || 10;

        const agg = await db.collection('artworks').aggregate([
            {
                $match: {
                    $or: [
                        { status: 'pending_review' },
                        { status: 'pending' },
                    ]
                }
            },
            {
                $lookup: {
                    from: 'users',
                    localField: 'artist',
                    foreignField: '_id',
                    as: 'artistData',
                }
            },
            { $unwind: { path: '$artistData', preserveNullAndEmptyArrays: true } },
            { $sort: { createdAt: 1 } },
            {
                $facet: {
                    count: [{ $count: 'total' }],
                    items: [
                        { $limit: limit },
                        {
                            $project: {
                                title: 1,
                                artistName: '$artistData.username',
                                submittedAt: '$createdAt',
                            }
                        }
                    ]
                }
            }
        ]).toArray();

        const result = agg[0];

        return {
            count: result.count[0]?.total || 0,
            items: result.items.map((i: any) => ({
                id: i._id.toString(),
                title: i.title || 'Untitled',
                artistName: i.artistName || 'Unknown',
                submittedAt: i.submittedAt,
            })),
        };
    }

    /**
     * Get reports summary
     */
    async getReportsSummary(params?: AdminQueryParams): Promise<{
        total: number;
        pending: number;
        resolved: number;
        dismissed: number;
        byReason: { reason: string; count: number }[];
        recentReports: {
            id: string;
            reason: string;
            artworkTitle: string;
            createdAt: Date;
        }[];
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const agg = await db.collection('reports').aggregate([
            {
                $facet: {
                    byStatus: [
                        { $group: { _id: '$status', count: { $sum: 1 } } }
                    ],
                    byReason: [
                        { $group: { _id: '$reason', count: { $sum: 1 } } },
                        { $sort: { count: -1 } },
                        { $limit: 5 }
                    ],
                    recent: [
                        { $match: { status: 'pending' } },
                        { $sort: { createdAt: -1 } },
                        { $limit: 5 },
                        {
                            $lookup: {
                                from: 'artworks',
                                localField: 'artworkId',
                                foreignField: '_id',
                                as: 'artwork',
                            }
                        },
                        { $unwind: { path: '$artwork', preserveNullAndEmptyArrays: true } },
                    ],
                    total: [{ $count: 'count' }]
                }
            }
        ]).toArray();

        const result = agg[0];
        const statusMap = new Map<string, number>(result.byStatus.map((s: any) => [s._id, s.count]));

        return {
            total: result.total[0]?.count || 0,
            pending: statusMap.get('pending') ?? 0,
            resolved: statusMap.get('resolved') ?? 0,
            dismissed: statusMap.get('dismissed') ?? 0,
            byReason: result.byReason.map((r: any) => ({
                reason: r._id || 'Unknown',
                count: r.count,
            })),
            recentReports: result.recent.map((r: any) => ({
                id: r._id.toString(),
                reason: r.reason,
                artworkTitle: r.artwork?.title || 'Unknown',
                createdAt: r.createdAt,
            })),
        };
    }

    // ============================================================================
    // PLATFORM OVERVIEW
    // ============================================================================

    /**
     * Get comprehensive platform overview
     */
    async getPlatformOverview(): Promise<{
        users: { total: number; new24h: number; artists: number; buyers: number };
        artworks: { total: number; new24h: number; published: number };
        revenue: { total: number; today: number; thisMonth: number };
        reports: { pending: number; total: number };
        pendingReviews: number;
        engagement: { totalViews: number; totalSaves: number };
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const now = new Date();
        const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const monthStart = new Date(now);
        monthStart.setDate(1);
        monthStart.setHours(0, 0, 0, 0);

        const [userStats, artworkStats, revenueStats, reportStats] = await Promise.all([
            // User stats
            db.collection('users').aggregate([
                {
                    $facet: {
                        total: [{ $count: 'count' }],
                        new24h: [
                            { $match: { createdAt: { $gte: oneDayAgo } } },
                            { $count: 'count' }
                        ],
                        byRole: [
                            { $group: { _id: '$role', count: { $sum: 1 } } }
                        ]
                    }
                }
            ]).toArray(),

            // Artwork stats
            db.collection('artworks').aggregate([
                {
                    $facet: {
                        total: [{ $count: 'count' }],
                        new24h: [
                            { $match: { createdAt: { $gte: oneDayAgo } } },
                            { $count: 'count' }
                        ],
                        published: [
                            { $match: { status: 'published' } },
                            { $count: 'count' }
                        ],
                        engagement: [
                            {
                                $group: {
                                    _id: null,
                                    views: { $sum: { $ifNull: ['$views', 0] } },
                                    saves: { $sum: { $ifNull: ['$saves', 0] } },
                                }
                            }
                        ]
                    }
                }
            ]).toArray(),

            // Revenue stats
            db.collection('payments').aggregate([
                { $match: { status: 'completed' } },
                {
                    $facet: {
                        total: [
                            { $group: { _id: null, amount: { $sum: '$amount' } } }
                        ],
                        today: [
                            {
                                $match: {
                                    createdAt: {
                                        $gte: new Date(new Date().setHours(0, 0, 0, 0))
                                    }
                                }
                            },
                            { $group: { _id: null, amount: { $sum: '$amount' } } }
                        ],
                        thisMonth: [
                            { $match: { createdAt: { $gte: monthStart } } },
                            { $group: { _id: null, amount: { $sum: '$amount' } } }
                        ]
                    }
                }
            ]).toArray(),

            // Report stats
            db.collection('reports').aggregate([
                {
                    $facet: {
                        total: [{ $count: 'count' }],
                        pending: [
                            { $match: { status: 'pending' } },
                            { $count: 'count' }
                        ]
                    }
                }
            ]).toArray(),
        ]);

        // Get pending reviews count
        const pendingReviews = await db.collection('artworks').countDocuments({
            $or: [{ status: 'pending_review' }, { status: 'pending' }]
        });

        const userResult = userStats[0];
        const artworkResult = artworkStats[0];
        const revenueResult = revenueStats[0];
        const reportResult = reportStats[0];

        const roleMap = new Map<string, number>(userResult.byRole.map((r: any) => [r._id, r.count]));

        return {
            users: {
                total: userResult.total[0]?.count || 0,
                new24h: userResult.new24h[0]?.count || 0,
                artists: roleMap.get('artist') ?? 0,
                buyers: roleMap.get('buyer') ?? 0,
            },
            artworks: {
                total: artworkResult.total[0]?.count || 0,
                new24h: artworkResult.new24h[0]?.count || 0,
                published: artworkResult.published[0]?.count || 0,
            },
            revenue: {
                total: revenueResult.total[0]?.amount || 0,
                today: revenueResult.today[0]?.amount || 0,
                thisMonth: revenueResult.thisMonth[0]?.amount || 0,
            },
            reports: {
                total: reportResult.total[0]?.count || 0,
                pending: reportResult.pending[0]?.count || 0,
            },
            pendingReviews,
            engagement: {
                totalViews: artworkResult.engagement[0]?.views || 0,
                totalSaves: artworkResult.engagement[0]?.saves || 0,
            },
        };
    }

    /**
     * Get recent activity feed
     */
    async getRecentActivity(hours: number = 24): Promise<{
        activities: {
            type: 'user_registered' | 'artwork_uploaded' | 'report_filed' | 'payment_completed' | 'artist_application';
            description: string;
            timestamp: Date;
            metadata?: Record<string, any>;
        }[];
    }> {
        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const since = new Date(Date.now() - hours * 60 * 60 * 1000);

        const [users, artworks, reports, payments] = await Promise.all([
            db.collection('users')
                .find({ createdAt: { $gte: since } })
                .sort({ createdAt: -1 })
                .limit(10)
                .toArray(),

            db.collection('artworks')
                .find({ createdAt: { $gte: since } })
                .sort({ createdAt: -1 })
                .limit(10)
                .toArray(),

            db.collection('reports')
                .find({ createdAt: { $gte: since } })
                .sort({ createdAt: -1 })
                .limit(10)
                .toArray(),

            db.collection('payments')
                .find({ createdAt: { $gte: since }, status: 'completed' })
                .sort({ createdAt: -1 })
                .limit(10)
                .toArray(),
        ]);

        const activities: any[] = [];

        users.forEach(u => {
            activities.push({
                type: 'user_registered',
                description: `New ${u.role} registered: ${u.username || u.email}`,
                timestamp: u.createdAt,
                metadata: { userId: u._id.toString(), role: u.role },
            });
        });

        artworks.forEach(a => {
            activities.push({
                type: 'artwork_uploaded',
                description: `New artwork uploaded: "${a.title || 'Untitled'}"`,
                timestamp: a.createdAt,
                metadata: { artworkId: a._id.toString() },
            });
        });

        reports.forEach(r => {
            activities.push({
                type: 'report_filed',
                description: `New report filed: ${r.reason}`,
                timestamp: r.createdAt,
                metadata: { reportId: r._id.toString() },
            });
        });

        payments.forEach(p => {
            activities.push({
                type: 'payment_completed',
                description: `Payment completed: $${p.amount}`,
                timestamp: p.createdAt,
                metadata: { paymentId: p._id.toString(), amount: p.amount },
            });
        });

        // Sort by timestamp descending
        activities.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

        return { activities: activities.slice(0, 20) };
    }
}

// Export singleton instance
export const adminDataService = new AdminDataService();
export default AdminDataService;
