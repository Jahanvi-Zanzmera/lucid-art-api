/**
 * Admin Intent Types for Luci Chatbot
 * Defines all possible admin query intents and their metadata
 */

export enum AdminIntent {
    // ============================================================================
    // ANALYTICS & REVENUE
    // ============================================================================
    REVENUE_TOTAL = 'revenue_total',                    // "What's our total revenue?"
    REVENUE_BY_PERIOD = 'revenue_by_period',           // "Revenue this month/week/year"
    REVENUE_BY_ARTIST = 'revenue_by_artist',           // "Top earning artists"
    REVENUE_TRENDS = 'revenue_trends',                 // "Revenue trend last 6 months"
    REVENUE_COMPARISON = 'revenue_comparison',         // "Compare this month to last month"

    // ============================================================================
    // USER ANALYTICS
    // ============================================================================
    USER_STATS = 'user_stats',                         // "How many users do we have?"
    USER_GROWTH = 'user_growth',                       // "User growth this quarter"
    USER_LOOKUP = 'user_lookup',                       // "Show me info about user X"
    USER_SEARCH = 'user_search',                       // "Find users who..."
    ARTIST_STATS = 'artist_stats',                     // "How many artists?"
    ARTIST_PERFORMANCE = 'artist_performance',         // "Top performing artists"
    ARTIST_PENDING = 'artist_pending',                 // "Pending artist applications"
    BUYER_STATS = 'buyer_stats',                       // "Buyer statistics"
    BUYER_ACTIVITY = 'buyer_activity',                 // "Most active buyers"
    BUYER_TOP_SPENDERS = 'buyer_top_spenders',         // "Top spending buyers"

    // ============================================================================
    // CONTENT ANALYTICS
    // ============================================================================
    ARTWORK_STATS = 'artwork_stats',                   // "How many artworks?"
    ARTWORK_UPLOADS = 'artwork_uploads',               // "Artworks uploaded today/this week"
    TRENDING_ARTWORKS = 'trending_artworks',           // "Top trending artworks"
    CATEGORY_ANALYTICS = 'category_analytics',         // "Most popular categories"
    ARTWORK_PERFORMANCE = 'artwork_performance',       // "Best performing artworks"

    // ============================================================================
    // MODERATION & REPORTS
    // ============================================================================
    PENDING_REVIEWS = 'pending_reviews',               // "How many artworks need review?"
    REVIEW_QUEUE = 'review_queue',                     // "Show review queue"
    REPORTS_SUMMARY = 'reports_summary',               // "Summary of pending reports"
    REPORTS_LIST = 'reports_list',                     // "List all reports"
    FLAGGED_CONTENT = 'flagged_content',               // "Show flagged content"
    REPORT_DETAILS = 'report_details',                 // "Details of report #123"

    // ============================================================================
    // LICENSE & PAYMENTS
    // ============================================================================
    LICENSE_STATS = 'license_stats',                   // "License sales statistics"
    LICENSE_BY_TYPE = 'license_by_type',               // "Sales by license type"
    PAYMENT_SUMMARY = 'payment_summary',               // "Payment summary"
    PAYMENT_STATUS = 'payment_status',                 // "Pending payments"
    PAYOUT_SUMMARY = 'payout_summary',                 // "Artist payouts this month"
    REFUND_STATS = 'refund_stats',                     // "Refund statistics"

    // ============================================================================
    // PLATFORM HEALTH
    // ============================================================================
    PLATFORM_OVERVIEW = 'platform_overview',           // "Give me a platform summary"
    RECENT_ACTIVITY = 'recent_activity',               // "What happened in the last hour?"
    DAILY_SUMMARY = 'daily_summary',                   // "Daily summary"
    WEEKLY_SUMMARY = 'weekly_summary',                 // "Weekly summary"
    ENGAGEMENT_STATS = 'engagement_stats',             // "User engagement stats"

    // ============================================================================
    // ADMIN ACTIONS (Require confirmation)
    // ============================================================================
    SUSPEND_USER = 'suspend_user',                     // "Suspend user X"
    RESTORE_USER = 'restore_user',                     // "Restore user X"
    APPROVE_ARTIST = 'approve_artist',                 // "Approve artist application"
    REJECT_ARTIST = 'reject_artist',                   // "Reject artist application"
    RESOLVE_REPORT = 'resolve_report',                 // "Resolve report #123"
    DISMISS_REPORT = 'dismiss_report',                 // "Dismiss report #123"
    UPDATE_ARTWORK_STATUS = 'update_artwork_status',   // "Approve/Reject artwork"

    // ============================================================================
    // NOTIFICATIONS & COMMUNICATION
    // ============================================================================
    SEND_ANNOUNCEMENT = 'send_announcement',           // "Send announcement to all users"
    NOTIFICATION_STATS = 'notification_stats',         // "Notification delivery stats"

    // ============================================================================
    // HELP & NAVIGATION
    // ============================================================================
    ADMIN_HELP = 'admin_help',                         // "What can you help me with?"
    ADMIN_CAPABILITIES = 'admin_capabilities',         // "List your capabilities"
    NAVIGATION = 'navigation',                         // "Take me to X page"

    // ============================================================================
    // GENERAL
    // ============================================================================
    GENERAL = 'general',                               // General conversation
    UNKNOWN = 'unknown',                               // Unclassified intent
}

/**
 * Intent metadata for response formatting
 */
export interface AdminIntentMetadata {
    intent: AdminIntent;
    description: string;
    requiresConfirmation: boolean;
    visualizationType: 'metric' | 'table' | 'chart' | 'list' | 'text' | 'confirmation';
    category: 'analytics' | 'users' | 'content' | 'moderation' | 'payments' | 'platform' | 'actions' | 'help';
}

export const ADMIN_INTENT_METADATA: Record<AdminIntent, AdminIntentMetadata> = {
    // Revenue
    [AdminIntent.REVENUE_TOTAL]: {
        intent: AdminIntent.REVENUE_TOTAL,
        description: 'Total platform revenue',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'analytics',
    },
    [AdminIntent.REVENUE_BY_PERIOD]: {
        intent: AdminIntent.REVENUE_BY_PERIOD,
        description: 'Revenue for specific period',
        requiresConfirmation: false,
        visualizationType: 'chart',
        category: 'analytics',
    },
    [AdminIntent.REVENUE_BY_ARTIST]: {
        intent: AdminIntent.REVENUE_BY_ARTIST,
        description: 'Revenue breakdown by artist',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'analytics',
    },
    [AdminIntent.REVENUE_TRENDS]: {
        intent: AdminIntent.REVENUE_TRENDS,
        description: 'Revenue trends over time',
        requiresConfirmation: false,
        visualizationType: 'chart',
        category: 'analytics',
    },
    [AdminIntent.REVENUE_COMPARISON]: {
        intent: AdminIntent.REVENUE_COMPARISON,
        description: 'Compare revenue between periods',
        requiresConfirmation: false,
        visualizationType: 'chart',
        category: 'analytics',
    },

    // Users
    [AdminIntent.USER_STATS]: {
        intent: AdminIntent.USER_STATS,
        description: 'User statistics overview',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'users',
    },
    [AdminIntent.USER_GROWTH]: {
        intent: AdminIntent.USER_GROWTH,
        description: 'User growth trends',
        requiresConfirmation: false,
        visualizationType: 'chart',
        category: 'users',
    },
    [AdminIntent.USER_LOOKUP]: {
        intent: AdminIntent.USER_LOOKUP,
        description: 'Lookup specific user details',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'users',
    },
    [AdminIntent.USER_SEARCH]: {
        intent: AdminIntent.USER_SEARCH,
        description: 'Search users by criteria',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'users',
    },
    [AdminIntent.ARTIST_STATS]: {
        intent: AdminIntent.ARTIST_STATS,
        description: 'Artist statistics',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'users',
    },
    [AdminIntent.ARTIST_PERFORMANCE]: {
        intent: AdminIntent.ARTIST_PERFORMANCE,
        description: 'Top performing artists',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'users',
    },
    [AdminIntent.ARTIST_PENDING]: {
        intent: AdminIntent.ARTIST_PENDING,
        description: 'Pending artist applications',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'users',
    },
    [AdminIntent.BUYER_STATS]: {
        intent: AdminIntent.BUYER_STATS,
        description: 'Buyer statistics',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'users',
    },
    [AdminIntent.BUYER_ACTIVITY]: {
        intent: AdminIntent.BUYER_ACTIVITY,
        description: 'Most active buyers',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'users',
    },
    [AdminIntent.BUYER_TOP_SPENDERS]: {
        intent: AdminIntent.BUYER_TOP_SPENDERS,
        description: 'Top spending buyers',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'users',
    },

    // Content
    [AdminIntent.ARTWORK_STATS]: {
        intent: AdminIntent.ARTWORK_STATS,
        description: 'Artwork statistics',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'content',
    },
    [AdminIntent.ARTWORK_UPLOADS]: {
        intent: AdminIntent.ARTWORK_UPLOADS,
        description: 'Recent artwork uploads',
        requiresConfirmation: false,
        visualizationType: 'chart',
        category: 'content',
    },
    [AdminIntent.TRENDING_ARTWORKS]: {
        intent: AdminIntent.TRENDING_ARTWORKS,
        description: 'Trending artworks',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'content',
    },
    [AdminIntent.CATEGORY_ANALYTICS]: {
        intent: AdminIntent.CATEGORY_ANALYTICS,
        description: 'Category performance',
        requiresConfirmation: false,
        visualizationType: 'chart',
        category: 'content',
    },
    [AdminIntent.ARTWORK_PERFORMANCE]: {
        intent: AdminIntent.ARTWORK_PERFORMANCE,
        description: 'Best performing artworks',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'content',
    },

    // Moderation
    [AdminIntent.PENDING_REVIEWS]: {
        intent: AdminIntent.PENDING_REVIEWS,
        description: 'Pending review count',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'moderation',
    },
    [AdminIntent.REVIEW_QUEUE]: {
        intent: AdminIntent.REVIEW_QUEUE,
        description: 'Review queue items',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'moderation',
    },
    [AdminIntent.REPORTS_SUMMARY]: {
        intent: AdminIntent.REPORTS_SUMMARY,
        description: 'Reports summary',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'moderation',
    },
    [AdminIntent.REPORTS_LIST]: {
        intent: AdminIntent.REPORTS_LIST,
        description: 'List all reports',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'moderation',
    },
    [AdminIntent.FLAGGED_CONTENT]: {
        intent: AdminIntent.FLAGGED_CONTENT,
        description: 'Flagged content',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'moderation',
    },
    [AdminIntent.REPORT_DETAILS]: {
        intent: AdminIntent.REPORT_DETAILS,
        description: 'Report details',
        requiresConfirmation: false,
        visualizationType: 'table',
        category: 'moderation',
    },

    // Payments
    [AdminIntent.LICENSE_STATS]: {
        intent: AdminIntent.LICENSE_STATS,
        description: 'License statistics',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'payments',
    },
    [AdminIntent.LICENSE_BY_TYPE]: {
        intent: AdminIntent.LICENSE_BY_TYPE,
        description: 'License sales by type',
        requiresConfirmation: false,
        visualizationType: 'chart',
        category: 'payments',
    },
    [AdminIntent.PAYMENT_SUMMARY]: {
        intent: AdminIntent.PAYMENT_SUMMARY,
        description: 'Payment summary',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'payments',
    },
    [AdminIntent.PAYMENT_STATUS]: {
        intent: AdminIntent.PAYMENT_STATUS,
        description: 'Payment status breakdown',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'payments',
    },
    [AdminIntent.PAYOUT_SUMMARY]: {
        intent: AdminIntent.PAYOUT_SUMMARY,
        description: 'Payout summary',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'payments',
    },
    [AdminIntent.REFUND_STATS]: {
        intent: AdminIntent.REFUND_STATS,
        description: 'Refund statistics',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'payments',
    },

    // Platform
    [AdminIntent.PLATFORM_OVERVIEW]: {
        intent: AdminIntent.PLATFORM_OVERVIEW,
        description: 'Platform overview',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'platform',
    },
    [AdminIntent.RECENT_ACTIVITY]: {
        intent: AdminIntent.RECENT_ACTIVITY,
        description: 'Recent platform activity',
        requiresConfirmation: false,
        visualizationType: 'list',
        category: 'platform',
    },
    [AdminIntent.DAILY_SUMMARY]: {
        intent: AdminIntent.DAILY_SUMMARY,
        description: 'Daily summary',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'platform',
    },
    [AdminIntent.WEEKLY_SUMMARY]: {
        intent: AdminIntent.WEEKLY_SUMMARY,
        description: 'Weekly summary',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'platform',
    },
    [AdminIntent.ENGAGEMENT_STATS]: {
        intent: AdminIntent.ENGAGEMENT_STATS,
        description: 'Engagement statistics',
        requiresConfirmation: false,
        visualizationType: 'chart',
        category: 'platform',
    },

    // Actions
    [AdminIntent.SUSPEND_USER]: {
        intent: AdminIntent.SUSPEND_USER,
        description: 'Suspend a user',
        requiresConfirmation: true,
        visualizationType: 'confirmation',
        category: 'actions',
    },
    [AdminIntent.RESTORE_USER]: {
        intent: AdminIntent.RESTORE_USER,
        description: 'Restore a suspended user',
        requiresConfirmation: true,
        visualizationType: 'confirmation',
        category: 'actions',
    },
    [AdminIntent.APPROVE_ARTIST]: {
        intent: AdminIntent.APPROVE_ARTIST,
        description: 'Approve artist application',
        requiresConfirmation: true,
        visualizationType: 'confirmation',
        category: 'actions',
    },
    [AdminIntent.REJECT_ARTIST]: {
        intent: AdminIntent.REJECT_ARTIST,
        description: 'Reject artist application',
        requiresConfirmation: true,
        visualizationType: 'confirmation',
        category: 'actions',
    },
    [AdminIntent.RESOLVE_REPORT]: {
        intent: AdminIntent.RESOLVE_REPORT,
        description: 'Resolve a report',
        requiresConfirmation: true,
        visualizationType: 'confirmation',
        category: 'actions',
    },
    [AdminIntent.DISMISS_REPORT]: {
        intent: AdminIntent.DISMISS_REPORT,
        description: 'Dismiss a report',
        requiresConfirmation: true,
        visualizationType: 'confirmation',
        category: 'actions',
    },
    [AdminIntent.UPDATE_ARTWORK_STATUS]: {
        intent: AdminIntent.UPDATE_ARTWORK_STATUS,
        description: 'Update artwork status',
        requiresConfirmation: true,
        visualizationType: 'confirmation',
        category: 'actions',
    },

    // Notifications
    [AdminIntent.SEND_ANNOUNCEMENT]: {
        intent: AdminIntent.SEND_ANNOUNCEMENT,
        description: 'Send announcement',
        requiresConfirmation: true,
        visualizationType: 'confirmation',
        category: 'actions',
    },
    [AdminIntent.NOTIFICATION_STATS]: {
        intent: AdminIntent.NOTIFICATION_STATS,
        description: 'Notification statistics',
        requiresConfirmation: false,
        visualizationType: 'metric',
        category: 'platform',
    },

    // Help
    [AdminIntent.ADMIN_HELP]: {
        intent: AdminIntent.ADMIN_HELP,
        description: 'Admin help',
        requiresConfirmation: false,
        visualizationType: 'list',
        category: 'help',
    },
    [AdminIntent.ADMIN_CAPABILITIES]: {
        intent: AdminIntent.ADMIN_CAPABILITIES,
        description: 'List capabilities',
        requiresConfirmation: false,
        visualizationType: 'list',
        category: 'help',
    },
    [AdminIntent.NAVIGATION]: {
        intent: AdminIntent.NAVIGATION,
        description: 'Navigate to page',
        requiresConfirmation: false,
        visualizationType: 'text',
        category: 'help',
    },

    // General
    [AdminIntent.GENERAL]: {
        intent: AdminIntent.GENERAL,
        description: 'General conversation',
        requiresConfirmation: false,
        visualizationType: 'text',
        category: 'help',
    },
    [AdminIntent.UNKNOWN]: {
        intent: AdminIntent.UNKNOWN,
        description: 'Unknown intent',
        requiresConfirmation: false,
        visualizationType: 'text',
        category: 'help',
    },
};

/**
 * Extracted parameters from admin queries
 */
export interface AdminQueryParams {
    // Time parameters
    period?: 'today' | 'yesterday' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'this_quarter' | 'this_year' | 'all_time';
    startDate?: Date;
    endDate?: Date;
    
    // Entity parameters
    userId?: string;
    username?: string;
    email?: string;
    artistId?: string;
    artworkId?: string;
    reportId?: string;
    
    // Query parameters
    limit?: number;
    offset?: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    
    // Filter parameters
    status?: string;
    role?: string;
    category?: string;
    
    // Action parameters
    action?: string;
    reason?: string;
    message?: string;
    
    // Comparison
    compareTo?: string;
}

/**
 * Admin intent classification result
 */
export interface AdminIntentResult {
    intent: AdminIntent;
    confidence: number;
    params: AdminQueryParams;
    metadata: AdminIntentMetadata;
    rawQuery: string;
}
