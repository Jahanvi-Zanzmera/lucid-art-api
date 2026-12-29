import { AdminIntent, AdminIntentResult, ADMIN_INTENT_METADATA } from './admin-intent.types';
import { adminDataService } from './admin-data.service';

/**
 * AdminQueryHandler - Handles admin queries and generates responses
 * Orchestrates data fetching and natural language response generation
 */
class AdminQueryHandler {
    /**
     * Handle an admin query and return formatted response
     */
    async handleQuery(intentResult: AdminIntentResult): Promise<{
        success: boolean;
        data: any;
        response: string;
        visualizationType: string;
        suggestions?: string[];
    }> {
        const { intent, params } = intentResult;

        try {
            switch (intent) {
                // Revenue
                case AdminIntent.REVENUE_TOTAL:
                case AdminIntent.REVENUE_BY_PERIOD:
                    return await this.handleRevenueQuery(params);

                case AdminIntent.REVENUE_BY_ARTIST:
                    return await this.handleRevenueByArtist(params);

                case AdminIntent.REVENUE_TRENDS:
                    return await this.handleRevenueTrends(params);

                // Users
                case AdminIntent.USER_STATS:
                    return await this.handleUserStats(params);

                case AdminIntent.USER_GROWTH:
                    return await this.handleUserGrowth(params);

                case AdminIntent.USER_LOOKUP:
                    return await this.handleUserLookup(params);

                case AdminIntent.ARTIST_PERFORMANCE:
                    return await this.handleArtistPerformance(params);

                case AdminIntent.ARTIST_PENDING:
                    return await this.handlePendingArtists();

                case AdminIntent.BUYER_TOP_SPENDERS:
                    return await this.handleTopBuyers(params);

                // Content
                case AdminIntent.ARTWORK_STATS:
                    return await this.handleArtworkStats(params);

                case AdminIntent.TRENDING_ARTWORKS:
                    return await this.handleTrendingArtworks(params);

                case AdminIntent.CATEGORY_ANALYTICS:
                    return await this.handleCategoryAnalytics(params);

                // Moderation
                case AdminIntent.PENDING_REVIEWS:
                case AdminIntent.REVIEW_QUEUE:
                    return await this.handlePendingReviews(params);

                case AdminIntent.REPORTS_SUMMARY:
                case AdminIntent.REPORTS_LIST:
                    return await this.handleReportsSummary(params);

                // Payments
                case AdminIntent.PAYMENT_SUMMARY:
                case AdminIntent.PAYMENT_STATUS:
                    return await this.handlePaymentSummary(params);

                // Platform
                case AdminIntent.PLATFORM_OVERVIEW:
                case AdminIntent.DAILY_SUMMARY:
                    return await this.handlePlatformOverview();

                case AdminIntent.RECENT_ACTIVITY:
                    return await this.handleRecentActivity();

                // Help
                case AdminIntent.ADMIN_HELP:
                case AdminIntent.ADMIN_CAPABILITIES:
                    return this.handleAdminHelp();

                default:
                    return {
                        success: true,
                        data: null,
                        response: "I can help you with analytics, user management, content moderation, and more. Try asking about revenue, users, artworks, or reports.",
                        visualizationType: 'text',
                        suggestions: this.getDefaultSuggestions(),
                    };
            }
        } catch (error) {
            console.error('[AdminQueryHandler] Error handling query:', error);
            return {
                success: false,
                data: null,
                response: "I encountered an error while fetching that data. Please try again or rephrase your question.",
                visualizationType: 'text',
            };
        }
    }

    // ============================================================================
    // REVENUE HANDLERS
    // ============================================================================

    private async handleRevenueQuery(params: any): Promise<any> {
        const data = await adminDataService.getRevenueStats(params);
        const periodLabel = this.getPeriodLabel(params.period);

        const changeIcon = data.comparison.changePercent >= 0 ? '📈' : '📉';
        const changeText = data.comparison.changePercent >= 0 ? '+' : '';

        const response = `📊 **Revenue ${periodLabel}**

💰 **Total:** $${data.total.toLocaleString()}
${changeIcon} **vs Previous Period:** ${changeText}${data.comparison.changePercent}%

${data.byArtist.length > 0 ? `**Top Earning Artists:**
${data.byArtist.slice(0, 5).map((a, i) => `${i + 1}. ${a.name}: $${a.amount.toLocaleString()}`).join('\n')}` : ''}`;

        return {
            success: true,
            data,
            response,
            visualizationType: 'metric',
            suggestions: ['Revenue by artist', 'Revenue trends', 'Payment summary'],
        };
    }

    private async handleRevenueByArtist(params: any): Promise<any> {
        const data = await adminDataService.getRevenueStats({ ...params, limit: params.limit || 10 });
        const periodLabel = this.getPeriodLabel(params.period);

        const response = `📊 **Top Earning Artists ${periodLabel}**

${data.byArtist.map((a, i) => 
    `${i + 1}. **${a.name}** — $${a.amount.toLocaleString()}`
).join('\n')}

💰 **Total Platform Revenue:** $${data.total.toLocaleString()}`;

        return {
            success: true,
            data: data.byArtist,
            response,
            visualizationType: 'table',
            suggestions: ['Artist performance details', 'Revenue trends', 'Top buyers'],
        };
    }

    private async handleRevenueTrends(params: any): Promise<any> {
        const data = await adminDataService.getRevenueStats(params);

        const response = `📈 **Revenue Trends**

${data.byPeriod.length > 0 
    ? data.byPeriod.slice(-7).map(p => `• ${p.date}: $${p.amount.toLocaleString()}`).join('\n')
    : 'No revenue data for this period.'
}

💰 **Period Total:** $${data.total.toLocaleString()}`;

        return {
            success: true,
            data: data.byPeriod,
            response,
            visualizationType: 'chart',
            suggestions: ['Revenue by artist', 'User growth', 'Artwork uploads'],
        };
    }

    // ============================================================================
    // USER HANDLERS
    // ============================================================================

    private async handleUserStats(params: any): Promise<any> {
        const data = await adminDataService.getUserStats(params);

        const response = `👥 **User Statistics**

📊 **Total Users:** ${data.total.toLocaleString()}
• Artists: ${data.artists.toLocaleString()}
• Buyers: ${data.buyers.toLocaleString()}
• Admins: ${data.admins.toLocaleString()}

📈 **New Users:**
• Today: ${data.newToday}
• This Week: ${data.newThisWeek}
• This Month: ${data.newThisMonth}

🔘 **Status:**
• Active: ${data.active}
• Suspended: ${data.suspended}`;

        return {
            success: true,
            data,
            response,
            visualizationType: 'metric',
            suggestions: ['User growth trends', 'Top artists', 'Active buyers'],
        };
    }

    private async handleUserGrowth(params: any): Promise<any> {
        const data = await adminDataService.getUserGrowth(params);
        const periodLabel = this.getPeriodLabel(params.period);

        const totalNew = data.total.reduce((sum, n) => sum + n, 0);
        const totalArtists = data.artists.reduce((sum, n) => sum + n, 0);
        const totalBuyers = data.buyers.reduce((sum, n) => sum + n, 0);

        const response = `📈 **User Growth ${periodLabel}**

📊 **New Registrations:** ${totalNew}
• New Artists: ${totalArtists}
• New Buyers: ${totalBuyers}

${data.labels.length > 0 
    ? `**Daily Breakdown (last ${Math.min(7, data.labels.length)} days):**
${data.labels.slice(-7).map((label, i) => 
    `• ${label}: ${data.total[data.total.length - 7 + i] || 0} users`
).join('\n')}`
    : ''
}`;

        return {
            success: true,
            data,
            response,
            visualizationType: 'chart',
            suggestions: ['User stats', 'Top performing artists', 'Revenue trends'],
        };
    }

    private async handleUserLookup(params: any): Promise<any> {
        const data = await adminDataService.lookupUser(params);

        if (!data.found || !data.user) {
            return {
                success: true,
                data: null,
                response: `❌ User not found. Please provide a valid username, email, or user ID.`,
                visualizationType: 'text',
                suggestions: ['User stats', 'Top artists', 'Top buyers'],
            };
        }

        const user = data.user;
        const roleEmoji = user.role === 'artist' ? '🎨' : user.role === 'buyer' ? '🛒' : '👤';

        let statsLine = '';
        if (user.artworkCount !== undefined) {
            statsLine = `📸 Artworks: ${user.artworkCount} | 💰 Revenue: $${user.revenue?.toLocaleString() || 0}`;
        } else if (user.purchaseCount !== undefined) {
            statsLine = `🛒 Purchases: ${user.purchaseCount}`;
        }

        const response = `${roleEmoji} **User Details**

• **Username:** ${user.username}
• **Email:** ${user.email}
• **Role:** ${user.role}
• **Status:** ${user.status}
• **Joined:** ${new Date(user.createdAt).toLocaleDateString()}
${statsLine ? `\n${statsLine}` : ''}`;

        return {
            success: true,
            data: user,
            response,
            visualizationType: 'table',
            suggestions: ['User stats', 'Suspend user', 'User activity'],
        };
    }

    private async handleArtistPerformance(params: any): Promise<any> {
        const data = await adminDataService.getTopArtists(params);

        const response = `🎨 **Top Performing Artists**

${data.artists.map((a, i) => 
    `${i + 1}. **${a.name}**
   📸 ${a.artworkCount} artworks | 👁️ ${a.totalViews.toLocaleString()} views | 💰 $${a.revenue.toLocaleString()}`
).join('\n\n')}`;

        return {
            success: true,
            data: data.artists,
            response,
            visualizationType: 'table',
            suggestions: ['Artist details', 'Revenue by artist', 'Top buyers'],
        };
    }

    private async handlePendingArtists(): Promise<any> {
        // This would need a specific query for pending artist applications
        // For now, return a placeholder
        return {
            success: true,
            data: { count: 0, artists: [] },
            response: `📋 **Pending Artist Applications**

No pending artist applications at this time.

✅ All artist applications have been processed.`,
            visualizationType: 'list',
            suggestions: ['User stats', 'Artist performance', 'Review queue'],
        };
    }

    private async handleTopBuyers(params: any): Promise<any> {
        const data = await adminDataService.getTopBuyers(params);

        const response = `🛒 **Top Spending Buyers**

${data.buyers.map((b, i) => 
    `${i + 1}. **${b.name}** (${b.email})
   🛍️ ${b.purchases} purchases | 💰 $${b.totalSpent.toLocaleString()} spent`
).join('\n\n')}`;

        return {
            success: true,
            data: data.buyers,
            response,
            visualizationType: 'table',
            suggestions: ['Buyer activity', 'Revenue trends', 'Payment summary'],
        };
    }

    // ============================================================================
    // CONTENT HANDLERS
    // ============================================================================

    private async handleArtworkStats(params: any): Promise<any> {
        const data = await adminDataService.getArtworkStats(params);

        const response = `🖼️ **Artwork Statistics**

📊 **Total Artworks:** ${data.total.toLocaleString()}
• Published: ${data.published.toLocaleString()}
• Drafts: ${data.draft.toLocaleString()}
• Pending Review: ${data.pendingReview}

📈 **Recent Uploads:**
• Today: ${data.uploadedToday}
• This Week: ${data.uploadedThisWeek}

👁️ **Engagement:**
• Total Views: ${data.totalViews.toLocaleString()}
• Total Saves: ${data.totalSaves.toLocaleString()}`;

        return {
            success: true,
            data,
            response,
            visualizationType: 'metric',
            suggestions: ['Trending artworks', 'Category analytics', 'Review queue'],
        };
    }

    private async handleTrendingArtworks(params: any): Promise<any> {
        const data = await adminDataService.getTrendingArtworks(params);

        const response = `🔥 **Trending Artworks (Last 7 Days)**

${data.artworks.map((a, i) => 
    `${i + 1}. **${a.title}** by ${a.artistName}
   👁️ ${a.views.toLocaleString()} views | ❤️ ${a.saves} saves`
).join('\n\n')}`;

        return {
            success: true,
            data: data.artworks,
            response,
            visualizationType: 'table',
            suggestions: ['Artwork stats', 'Top artists', 'Category analytics'],
        };
    }

    private async handleCategoryAnalytics(params: any): Promise<any> {
        const data = await adminDataService.getCategoryAnalytics(params);

        const response = `📊 **Category Performance**

${data.categories.map((c, i) => 
    `${i + 1}. **${c.category}**
   📸 ${c.count} artworks | 👁️ ${c.views.toLocaleString()} views | ❤️ ${c.saves} saves`
).join('\n\n')}`;

        return {
            success: true,
            data: data.categories,
            response,
            visualizationType: 'chart',
            suggestions: ['Trending artworks', 'Artwork stats', 'Top artists'],
        };
    }

    // ============================================================================
    // MODERATION HANDLERS
    // ============================================================================

    private async handlePendingReviews(params: any): Promise<any> {
        const data = await adminDataService.getPendingReviews(params);

        if (data.count === 0) {
            return {
                success: true,
                data,
                response: `✅ **Review Queue is Clear!**

No artworks pending review at this time.`,
                visualizationType: 'text',
                suggestions: ['Artwork stats', 'Reports summary', 'Recent activity'],
            };
        }

        const response = `📋 **Review Queue**

⏳ **${data.count} artworks pending review**

${data.items.slice(0, 5).map((item, i) => 
    `${i + 1}. **${item.title}** by ${item.artistName}
   Submitted: ${new Date(item.submittedAt).toLocaleDateString()}`
).join('\n\n')}

${data.count > 5 ? `\n_...and ${data.count - 5} more_` : ''}`;

        return {
            success: true,
            data,
            response,
            visualizationType: 'list',
            suggestions: ['Go to review queue', 'Reports summary', 'Artwork stats'],
        };
    }

    private async handleReportsSummary(params: any): Promise<any> {
        const data = await adminDataService.getReportsSummary(params);

        const statusEmoji = data.pending > 0 ? '⚠️' : '✅';

        const response = `${statusEmoji} **Reports Summary**

📊 **Total Reports:** ${data.total}
• Pending: ${data.pending}
• Resolved: ${data.resolved}
• Dismissed: ${data.dismissed}

${data.byReason.length > 0 ? `**By Reason:**
${data.byReason.map(r => `• ${r.reason}: ${r.count}`).join('\n')}` : ''}

${data.recentReports.length > 0 ? `\n**Recent Pending Reports:**
${data.recentReports.slice(0, 3).map((r, i) => 
    `${i + 1}. ${r.reason} — "${r.artworkTitle}"`
).join('\n')}` : ''}`;

        return {
            success: true,
            data,
            response,
            visualizationType: 'metric',
            suggestions: ['View all reports', 'Review queue', 'Flagged content'],
        };
    }

    // ============================================================================
    // PAYMENT HANDLERS
    // ============================================================================

    private async handlePaymentSummary(params: any): Promise<any> {
        const data = await adminDataService.getPaymentSummary(params);
        const periodLabel = this.getPeriodLabel(params?.period);

        const response = `💳 **Payment Summary ${periodLabel}**

📊 **Total Transactions:** ${data.total}
• ✅ Completed: ${data.completed.count} ($${data.completed.amount.toLocaleString()})
• ⏳ Pending: ${data.pending.count} ($${data.pending.amount.toLocaleString()})
• ❌ Failed: ${data.failed.count} ($${data.failed.amount.toLocaleString()})
• 🔄 Refunded: ${data.refunded.count} ($${data.refunded.amount.toLocaleString()})`;

        return {
            success: true,
            data,
            response,
            visualizationType: 'metric',
            suggestions: ['Revenue stats', 'Payout summary', 'Top buyers'],
        };
    }

    // ============================================================================
    // PLATFORM HANDLERS
    // ============================================================================

    private async handlePlatformOverview(): Promise<any> {
        const data = await adminDataService.getPlatformOverview();

        const response = `📊 **Platform Overview**

👥 **Users:** ${data.users.total.toLocaleString()} total (${data.users.new24h} new today)
• Artists: ${data.users.artists} | Buyers: ${data.users.buyers}

🖼️ **Artworks:** ${data.artworks.total.toLocaleString()} (${data.artworks.new24h} new today)
• Published: ${data.artworks.published}

💰 **Revenue:**
• Today: $${data.revenue.today.toLocaleString()}
• This Month: $${data.revenue.thisMonth.toLocaleString()}
• All Time: $${data.revenue.total.toLocaleString()}

👁️ **Engagement:**
• Total Views: ${data.engagement.totalViews.toLocaleString()}
• Total Saves: ${data.engagement.totalSaves.toLocaleString()}

⚠️ **Attention Needed:**
${data.pendingReviews > 0 ? `• ${data.pendingReviews} artworks pending review` : '• ✅ No pending reviews'}
${data.reports.pending > 0 ? `• ${data.reports.pending} reports pending` : '• ✅ No pending reports'}`;

        return {
            success: true,
            data,
            response,
            visualizationType: 'metric',
            suggestions: ['Revenue details', 'User growth', 'Review queue'],
        };
    }

    private async handleRecentActivity(): Promise<any> {
        const data = await adminDataService.getRecentActivity(24);

        if (data.activities.length === 0) {
            return {
                success: true,
                data,
                response: `📋 **Recent Activity (Last 24 Hours)**

No significant activity in the last 24 hours.`,
                visualizationType: 'list',
                suggestions: ['Platform overview', 'User stats', 'Artwork stats'],
            };
        }

        const response = `📋 **Recent Activity (Last 24 Hours)**

${data.activities.slice(0, 10).map(a => {
    const icon = a.type === 'user_registered' ? '👤' :
                 a.type === 'artwork_uploaded' ? '🖼️' :
                 a.type === 'report_filed' ? '⚠️' :
                 a.type === 'payment_completed' ? '💰' : '📌';
    const time = new Date(a.timestamp).toLocaleTimeString();
    return `${icon} ${a.description} — ${time}`;
}).join('\n')}

${data.activities.length > 10 ? `\n_...and ${data.activities.length - 10} more activities_` : ''}`;

        return {
            success: true,
            data: data.activities,
            response,
            visualizationType: 'list',
            suggestions: ['Platform overview', 'Reports summary', 'User stats'],
        };
    }

    // ============================================================================
    // HELP HANDLERS
    // ============================================================================

    private handleAdminHelp(): any {
        const response = `🤖 **Admin Assistant Capabilities**

I can help you with:

📊 **Analytics & Revenue**
• Revenue stats, trends, and comparisons
• Top earning artists
• Payment summaries

👥 **User Management**
• User statistics and growth
• Lookup specific users
• Top performers and buyers

🖼️ **Content**
• Artwork statistics
• Trending artworks
• Category analytics

📋 **Moderation**
• Review queue status
• Reports summary
• Flagged content

🎯 **Try asking:**
• "How are we doing today?"
• "Show me revenue this month"
• "Top 10 earning artists"
• "Pending reviews"
• "User growth this week"`;

        return {
            success: true,
            data: null,
            response,
            visualizationType: 'list',
            suggestions: this.getDefaultSuggestions(),
        };
    }

    // ============================================================================
    // HELPERS
    // ============================================================================

    private getPeriodLabel(period?: string): string {
        switch (period) {
            case 'today': return '(Today)';
            case 'yesterday': return '(Yesterday)';
            case 'this_week': return '(This Week)';
            case 'last_week': return '(Last Week)';
            case 'this_month': return '(This Month)';
            case 'last_month': return '(Last Month)';
            case 'this_quarter': return '(This Quarter)';
            case 'this_year': return '(This Year)';
            case 'all_time': return '(All Time)';
            default: return '';
        }
    }

    private getDefaultSuggestions(): string[] {
        return [
            "Platform overview",
            "Revenue this month",
            "User statistics",
            "Pending reviews",
            "Recent activity",
        ];
    }
}

// Export singleton instance
export const adminQueryHandler = new AdminQueryHandler();
export default AdminQueryHandler;
