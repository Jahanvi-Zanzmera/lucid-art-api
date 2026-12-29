import OpenAI from 'openai';
import { AdminIntent, AdminQueryParams, AdminIntentResult, ADMIN_INTENT_METADATA } from './admin-intent.types';

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

/**
 * AdminIntentClassifier - Classifies admin queries into intents
 * Uses hybrid approach: keyword matching first, GPT fallback for complex queries
 */
class AdminIntentClassifier {
    /**
     * Keyword patterns for fast rule-based classification
     */
    private keywordPatterns: Map<AdminIntent, RegExp[]> = new Map([
        // Revenue
        [AdminIntent.REVENUE_TOTAL, [
            /total\s*revenue/i,
            /how\s*much.*(?:made|earned|revenue)/i,
            /overall\s*revenue/i,
            /revenue\s*total/i,
        ]],
        [AdminIntent.REVENUE_BY_PERIOD, [
            /revenue\s*(?:this|last)\s*(?:month|week|quarter|year)/i,
            /(?:this|last)\s*(?:month|week|quarter|year)(?:'s)?\s*revenue/i,
            /(?:monthly|weekly|quarterly|yearly)\s*revenue/i,
        ]],
        [AdminIntent.REVENUE_BY_ARTIST, [
            /(?:top|best)\s*earning\s*artists?/i,
            /revenue\s*by\s*artist/i,
            /artist.*revenue/i,
            /who.*earning.*most/i,
        ]],
        [AdminIntent.REVENUE_TRENDS, [
            /revenue\s*trend/i,
            /revenue\s*over\s*time/i,
            /revenue\s*growth/i,
            /how.*revenue.*(?:doing|trending)/i,
        ]],

        // Users
        [AdminIntent.USER_STATS, [
            /how\s*many\s*users/i,
            /total\s*users/i,
            /user\s*(?:count|stats|statistics)/i,
            /registered\s*users/i,
        ]],
        [AdminIntent.USER_GROWTH, [
            /user\s*growth/i,
            /new\s*(?:users?|signups?|registrations?)/i,
            /(?:users?|signups?)\s*(?:this|last)\s*(?:week|month)/i,
        ]],
        [AdminIntent.USER_LOOKUP, [
            /(?:show|find|get|lookup)\s*(?:me\s*)?(?:info|information|details)\s*(?:about|for|on)\s*(?:user|artist|buyer)/i,
            /(?:who\s*is|tell\s*me\s*about)\s*(?:user|artist|buyer)/i,
            /user\s*(?:profile|details)/i,
        ]],
        [AdminIntent.ARTIST_STATS, [
            /how\s*many\s*artists/i,
            /total\s*artists/i,
            /artist\s*(?:count|stats)/i,
        ]],
        [AdminIntent.ARTIST_PERFORMANCE, [
            /(?:top|best)\s*(?:performing)?\s*artists/i,
            /artist\s*performance/i,
            /artist\s*rankings?/i,
        ]],
        [AdminIntent.ARTIST_PENDING, [
            /pending\s*(?:artist)?\s*applications?/i,
            /artists?\s*(?:waiting|pending)\s*(?:for\s*)?approval/i,
            /unapproved\s*artists?/i,
        ]],
        [AdminIntent.BUYER_STATS, [
            /how\s*many\s*buyers/i,
            /total\s*buyers/i,
            /buyer\s*(?:count|stats)/i,
        ]],
        [AdminIntent.BUYER_ACTIVITY, [
            /(?:most\s*)?active\s*buyers/i,
            /buyer\s*activity/i,
        ]],
        [AdminIntent.BUYER_TOP_SPENDERS, [
            /top\s*(?:spending)?\s*buyers/i,
            /(?:biggest|top)\s*spenders/i,
            /who\s*(?:spent|spending)\s*(?:the\s*)?most/i,
        ]],

        // Content
        [AdminIntent.ARTWORK_STATS, [
            /how\s*many\s*artworks?/i,
            /total\s*artworks?/i,
            /artwork\s*(?:count|stats)/i,
        ]],
        [AdminIntent.ARTWORK_UPLOADS, [
            /artworks?\s*uploaded\s*(?:today|this\s*week|this\s*month)/i,
            /(?:new|recent)\s*uploads?/i,
            /upload\s*(?:stats|statistics)/i,
        ]],
        [AdminIntent.TRENDING_ARTWORKS, [
            /trending\s*artworks?/i,
            /(?:top|popular|hot)\s*artworks?/i,
            /most\s*(?:viewed|popular)\s*artworks?/i,
        ]],
        [AdminIntent.CATEGORY_ANALYTICS, [
            /(?:popular|top)\s*categories/i,
            /category\s*(?:stats|analytics|performance)/i,
            /(?:best|worst)\s*(?:performing)?\s*categories/i,
        ]],

        // Moderation
        [AdminIntent.PENDING_REVIEWS, [
            /(?:how\s*many\s*)?(?:artworks?\s*)?(?:pending|need(?:ing)?)\s*review/i,
            /review\s*queue\s*(?:count|size)/i,
            /(?:pending|awaiting)\s*(?:moderation|review)/i,
        ]],
        [AdminIntent.REVIEW_QUEUE, [
            /(?:show|list|get)\s*(?:the\s*)?review\s*queue/i,
            /what(?:'s)?\s*in\s*(?:the\s*)?review\s*queue/i,
        ]],
        [AdminIntent.REPORTS_SUMMARY, [
            /report\s*(?:summary|overview)/i,
            /(?:how\s*many\s*)?(?:pending\s*)?reports?/i,
            /(?:open|unresolved)\s*reports?/i,
        ]],
        [AdminIntent.REPORTS_LIST, [
            /(?:list|show|all)\s*reports?/i,
            /(?:get|view)\s*(?:all\s*)?reports?/i,
        ]],
        [AdminIntent.FLAGGED_CONTENT, [
            /flagged\s*(?:content|artworks?)/i,
            /(?:reported|flagged)\s*(?:items?|content)/i,
        ]],

        // Payments
        [AdminIntent.LICENSE_STATS, [
            /license\s*(?:sales?|stats|statistics)/i,
            /(?:how\s*many\s*)?licenses?\s*sold/i,
        ]],
        [AdminIntent.PAYMENT_SUMMARY, [
            /payment\s*(?:summary|overview)/i,
            /(?:all\s*)?payments?/i,
        ]],
        [AdminIntent.PAYMENT_STATUS, [
            /pending\s*payments?/i,
            /payment\s*status/i,
            /(?:failed|completed|pending)\s*payments?/i,
        ]],
        [AdminIntent.PAYOUT_SUMMARY, [
            /(?:artist\s*)?payouts?/i,
            /payout\s*(?:summary|stats)/i,
        ]],

        // Platform
        [AdminIntent.PLATFORM_OVERVIEW, [
            /(?:platform|dashboard)\s*(?:overview|summary)/i,
            /how(?:'s| is| are)\s*(?:the\s*)?(?:platform|we|things)\s*doing/i,
            /(?:give|show)\s*(?:me\s*)?(?:a\s*)?(?:summary|overview)/i,
            /what(?:'s| is)\s*(?:happening|going\s*on)/i,
        ]],
        [AdminIntent.RECENT_ACTIVITY, [
            /(?:recent|latest)\s*activity/i,
            /what\s*(?:happened|'s\s*new)/i,
            /(?:activity|events?)\s*(?:in\s*)?(?:the\s*)?(?:last|past)\s*(?:hour|day)/i,
        ]],
        [AdminIntent.DAILY_SUMMARY, [
            /(?:daily|today(?:'s)?)\s*(?:summary|report)/i,
            /(?:summary|report)\s*(?:for\s*)?today/i,
        ]],
        [AdminIntent.WEEKLY_SUMMARY, [
            /(?:weekly|this\s*week(?:'s)?)\s*(?:summary|report)/i,
            /(?:summary|report)\s*(?:for\s*)?(?:this\s*)?week/i,
        ]],

        // Actions
        [AdminIntent.SUSPEND_USER, [
            /suspend\s*(?:user|artist|buyer)/i,
            /ban\s*(?:user|artist|buyer)/i,
        ]],
        [AdminIntent.RESTORE_USER, [
            /restore\s*(?:user|artist|buyer)/i,
            /unsuspend\s*(?:user|artist|buyer)/i,
            /unban\s*(?:user|artist|buyer)/i,
        ]],
        [AdminIntent.APPROVE_ARTIST, [
            /approve\s*(?:artist|application)/i,
            /accept\s*artist/i,
        ]],
        [AdminIntent.RESOLVE_REPORT, [
            /resolve\s*report/i,
            /mark\s*report\s*(?:as\s*)?resolved/i,
        ]],
        [AdminIntent.DISMISS_REPORT, [
            /dismiss\s*report/i,
            /(?:close|ignore)\s*report/i,
        ]],

        // Help
        [AdminIntent.ADMIN_HELP, [
            /(?:help|assist(?:ance)?)/i,
            /what\s*can\s*you\s*(?:do|help)/i,
        ]],
        [AdminIntent.ADMIN_CAPABILITIES, [
            /(?:list|show)\s*(?:your\s*)?capabilities/i,
            /what\s*(?:are\s*)?(?:your\s*)?(?:features|capabilities)/i,
        ]],
    ]);

    /**
     * Time period extraction patterns
     */
    private periodPatterns: { pattern: RegExp; period: AdminQueryParams['period'] }[] = [
        { pattern: /today/i, period: 'today' },
        { pattern: /yesterday/i, period: 'yesterday' },
        { pattern: /this\s*week/i, period: 'this_week' },
        { pattern: /last\s*week/i, period: 'last_week' },
        { pattern: /this\s*month/i, period: 'this_month' },
        { pattern: /last\s*month/i, period: 'last_month' },
        { pattern: /this\s*quarter/i, period: 'this_quarter' },
        { pattern: /this\s*year/i, period: 'this_year' },
        { pattern: /all\s*time/i, period: 'all_time' },
    ];

    /**
     * Classify an admin query
     */
    async classify(query: string): Promise<AdminIntentResult> {
        const normalizedQuery = query.toLowerCase().trim();

        // Try keyword matching first (fast)
        const keywordResult = this.classifyWithKeywords(normalizedQuery);
        if (keywordResult.confidence >= 0.8) {
            return {
                ...keywordResult,
                params: this.extractParams(query, keywordResult.intent),
                metadata: ADMIN_INTENT_METADATA[keywordResult.intent],
                rawQuery: query,
            };
        }

        // Fall back to GPT classification for complex queries
        try {
            const gptResult = await this.classifyWithGPT(query);
            return {
                ...gptResult,
                metadata: ADMIN_INTENT_METADATA[gptResult.intent],
                rawQuery: query,
            };
        } catch (error) {
            console.error('[AdminIntentClassifier] GPT classification error:', error);
            // Return best keyword match or unknown
            return {
                intent: keywordResult.intent || AdminIntent.UNKNOWN,
                confidence: keywordResult.confidence || 0.3,
                params: this.extractParams(query, keywordResult.intent || AdminIntent.UNKNOWN),
                metadata: ADMIN_INTENT_METADATA[keywordResult.intent || AdminIntent.UNKNOWN],
                rawQuery: query,
            };
        }
    }

    /**
     * Keyword-based classification
     */
    private classifyWithKeywords(query: string): { intent: AdminIntent; confidence: number } {
        for (const [intent, patterns] of this.keywordPatterns) {
            for (const pattern of patterns) {
                if (pattern.test(query)) {
                    return { intent, confidence: 0.85 };
                }
            }
        }

        return { intent: AdminIntent.GENERAL, confidence: 0.3 };
    }

    /**
     * GPT-based classification for complex queries
     */
    private async classifyWithGPT(query: string): Promise<{
        intent: AdminIntent;
        confidence: number;
        params: AdminQueryParams;
    }> {
        const intentList = Object.values(AdminIntent).join(', ');

        const response = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            messages: [
                {
                    role: 'system',
                    content: `You are an intent classifier for an admin dashboard chatbot.
                    
Classify the admin query into one of these intents:
${intentList}

Extract relevant parameters:
- period: today, yesterday, this_week, last_week, this_month, last_month, this_quarter, this_year, all_time
- userId, username, email: if a specific user is mentioned
- artistId, artworkId, reportId: if specific IDs are mentioned
- limit: if a number of results is specified (e.g., "top 10")
- status: if a status filter is mentioned
- action, reason: for action intents

Return JSON only:
{
    "intent": "INTENT_NAME",
    "confidence": 0.0-1.0,
    "params": { extracted parameters }
}`
                },
                {
                    role: 'user',
                    content: query
                }
            ],
            response_format: { type: 'json_object' },
            temperature: 0.3,
            max_tokens: 200,
        });

        const content = response.choices[0]?.message?.content || '{}';
        const parsed = JSON.parse(content);

        return {
            intent: AdminIntent[parsed.intent as keyof typeof AdminIntent] || AdminIntent.UNKNOWN,
            confidence: parsed.confidence || 0.7,
            params: parsed.params || {},
        };
    }

    /**
     * Extract parameters from query
     */
    private extractParams(query: string, intent: AdminIntent): AdminQueryParams {
        const params: AdminQueryParams = {};

        // Extract time period
        for (const { pattern, period } of this.periodPatterns) {
            if (pattern.test(query)) {
                params.period = period;
                break;
            }
        }

        // Extract limit (e.g., "top 10", "first 5")
        const limitMatch = query.match(/(?:top|first|show|get)\s*(\d+)/i);
        if (limitMatch) {
            params.limit = parseInt(limitMatch[1], 10);
        }

        // Extract username/email
        const emailMatch = query.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
        if (emailMatch) {
            params.email = emailMatch[1];
        }

        const usernameMatch = query.match(/(?:user|username|artist|buyer)\s*[:\s]+["']?([a-zA-Z0-9_-]+)["']?/i);
        if (usernameMatch) {
            params.username = usernameMatch[1];
        }

        // Extract IDs
        const idMatch = query.match(/(?:report|artwork|user)\s*(?:#|id:?\s*)(\w+)/i);
        if (idMatch) {
            const id = idMatch[1];
            if (intent.includes('REPORT')) params.reportId = id;
            else if (intent.includes('ARTWORK')) params.artworkId = id;
            else if (intent.includes('USER')) params.userId = id;
        }

        // Extract status
        const statusMatch = query.match(/(?:status|with\s*status)\s*[:\s]+["']?(\w+)["']?/i);
        if (statusMatch) {
            params.status = statusMatch[1];
        }

        return params;
    }

    /**
     * Get suggested queries for admin
     */
    getSuggestedQueries(): string[] {
        return [
            "How are we doing today?",
            "Show me today's revenue",
            "Top 10 earning artists this month",
            "How many new users this week?",
            "Pending artist applications",
            "Artworks awaiting review",
            "Open reports summary",
            "Top trending artworks",
            "User growth this month",
            "Payment summary",
        ];
    }
}

// Export singleton instance
export const adminIntentClassifier = new AdminIntentClassifier();
export default AdminIntentClassifier;
