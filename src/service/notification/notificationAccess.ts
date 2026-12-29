import type { NotificationType } from '../../interface/notification.interface';

const TYPES_BY_ROLE: Record<string, NotificationType[]> = {
    artist: ['sale', 'payout', 'system'],
    buyer: ['sale', 'system'],
    admin: ['sale', 'payout', 'flagged', 'system'],
};

/** Notification types a role may see and manage. Unknown roles get the buyer's. */
export const getAllowedNotificationTypes = (role: string): NotificationType[] =>
    TYPES_BY_ROLE[role] ?? TYPES_BY_ROLE.buyer;
