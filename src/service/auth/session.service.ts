import User from '../../model/user.model';
import { invalidateUserCache } from './userCache.service';

/** Signs the user out everywhere by rejecting every token issued before now. */
export async function revokeUserSessions(userId: string): Promise<void> {
    await User.findByIdAndUpdate(userId, { tokensValidAfter: new Date() });
    await invalidateUserCache(userId);
}
