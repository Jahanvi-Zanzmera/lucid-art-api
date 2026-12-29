import NotificationPreferences, { DEFAULT_ARTIST_PREFERENCES } from '../model/notificationPreferences.model';
import { Types } from 'mongoose';

export type NotificationCategory = 'commissionRequests' | 'payoutUpdates' | 'systemUpdates' | 'messages' | 'artworkSales' | 'artworkFlagged';
export type NotificationChannel = 'inApp' | 'email';

/**
 * Get user's notification preferences, creating defaults if they don't exist
 */
export const getUserNotificationPreferences = async (userId: Types.ObjectId) => {
    let preferences:any = await NotificationPreferences.findOne({ userId }).lean();

    if (!preferences) {
        // Create default preferences
        const newPreferences = new NotificationPreferences({
            userId,
            preferences: DEFAULT_ARTIST_PREFERENCES.preferences
        });
        await newPreferences.save();
        preferences = newPreferences.toObject();
    }

    return preferences;
};

/**
 * Check if a user has enabled a specific notification type for a specific channel
 * @param userId - User ID
 * @param channel - 'inApp' or 'email'
 * @param category - Notification category (e.g., 'commissionRequests', 'payoutUpdates')
 * @returns true if notification should be sent, false otherwise
 */
export const shouldSendNotification = async (
    userId: Types.ObjectId,
    channel: NotificationChannel,
    category: NotificationCategory
): Promise<boolean> => {
    try {
        const preferences:any = await getUserNotificationPreferences(userId);

        // Check if the preference exists and is enabled
        const channelPrefs = preferences.preferences[channel];
        if (!channelPrefs) {
            return false;
        }

        // Check the specific category
        const isEnabled = channelPrefs[category];
        return isEnabled === true;
    } catch (error) {
        console.error('Error checking notification preferences:', error);
        // Default to true if there's an error (fail open)
        return true;
    }
};

/**
 * Batch check multiple notification preferences
 * @param userId - User ID
 * @param checks - Array of {channel, category} to check
 * @returns Object with results for each check
 */
export const checkNotificationPreferences = async (
    userId: Types.ObjectId,
    checks: Array<{ channel: NotificationChannel; category: NotificationCategory }>
): Promise<Record<string, boolean>> => {
    const preferences = await getUserNotificationPreferences(userId);
    const results: Record<string, boolean> = {};

    for (const check of checks) {
        const key = `${check.channel}.${check.category}`;
        const channelPrefs = preferences.preferences[check.channel];
        results[key] = channelPrefs?.[check.category] === true;
    }

    return results;
};

