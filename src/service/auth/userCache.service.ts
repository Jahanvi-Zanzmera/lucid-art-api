import { getRedisClient } from '../../config/redis';

const USER_CACHE_TTL_SECONDS = 300;
const cacheKey = (userId: string) => `user:${userId}`;

export async function getCachedUser<T>(userId: string): Promise<T | null> {
    const redis = getRedisClient();
    if (!redis) return null;
    try {
        const cached = await redis.get(cacheKey(userId));
        return cached ? JSON.parse(cached) as T : null;
    } catch (error) {
        console.error('User cache read failed:', error);
        return null;
    }
}

export async function cacheUser(userId: string, user: object): Promise<void> {
    const redis = getRedisClient();
    if (!redis) return;
    try {
        await redis.setex(cacheKey(userId), USER_CACHE_TTL_SECONDS, JSON.stringify(user));
    } catch (error) {
        console.error('User cache write failed:', error);
    }
}

/** Call after any change to a user's role, status, deletion flag or sessions, so it applies immediately. */
export async function invalidateUserCache(userId: string): Promise<void> {
    const redis = getRedisClient();
    if (!redis) return;
    try {
        await redis.del(cacheKey(userId));
    } catch (error) {
        console.error('User cache invalidation failed:', error);
    }
}
