import Redis, { RedisOptions } from 'ioredis';

const MAX_RECONNECT_ATTEMPTS = 5;

let redisClient: Redis | null = null;

export const getRedisUrl = (): string | undefined =>
    process.env.REDIS_URL || process.env.UPSTASH_REDIS_ENDPOINT || process.env.UPSTASH_REDIS_URL;

/** Upstash only accepts TLS, so it is turned on even when the URL has no scheme. */
export function createRedisOptions(redisUrl: string): RedisOptions {
    const url = new URL(/^rediss?:\/\//.test(redisUrl) ? redisUrl : `rediss://${redisUrl}`);
    const useTls = url.protocol === 'rediss:' || url.hostname.endsWith('.upstash.io');
    const database = parseInt(url.pathname.slice(1), 10);

    return {
        host: url.hostname,
        port: parseInt(url.port, 10) || 6379,
        username: decodeURIComponent(url.username) || undefined,
        password: decodeURIComponent(url.password)
            || process.env.UPSTASH_REDIS_PASSWORD
            || process.env.UPSTASH_REDIS_TOKEN
            || undefined,
        db: Number.isNaN(database) ? 0 : database,
        tls: useTls ? {} : undefined,
        connectTimeout: 10_000,
        keepAlive: 30_000,
        maxRetriesPerRequest: null, // Retry limits are set by retryStrategy
    };
}

/** Returns the shared cache connection, or null when Redis is not configured (caching is optional). */
export const getRedisClient = (): Redis | null => {
    if (redisClient) return redisClient;

    const redisUrl = getRedisUrl();
    if (!redisUrl) return null;

    try {
        redisClient = new Redis({
            ...createRedisOptions(redisUrl),
            retryStrategy: attempt => {
                if (attempt > MAX_RECONNECT_ATTEMPTS) {
                    console.error(`Redis: gave up after ${MAX_RECONNECT_ATTEMPTS} reconnection attempts`);
                    return null;
                }
                return Math.min(attempt * 200, 3000);
            },
        });
        redisClient.on('error', error => {
            console.error('Redis connection error:', error.message);
        });
    } catch (error) {
        console.error('Redis initialization error:', error instanceof Error ? error.message : error);
        redisClient = null;
    }
    return redisClient;
};

export const closeRedis = async (): Promise<void> => {
    if (redisClient) {
        await redisClient.quit();
        redisClient = null;
    }
};
