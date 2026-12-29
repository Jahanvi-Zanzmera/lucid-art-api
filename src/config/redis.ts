import Redis from 'ioredis';

let redisClient: Redis | null = null;
let isConnecting = false;
let connectionAttempts = 0;
const MAX_CONNECTION_ATTEMPTS = 5;

export const getRedisClient = (): Redis | null => {
    // Prefer explicit REDIS_URL, otherwise fall back to Upstash Redis endpoint
    const redisUrl = process.env.REDIS_URL || process.env.UPSTASH_REDIS_ENDPOINT;

    if (!redisUrl) {
        console.warn('Redis not configured (set REDIS_URL or UPSTASH_REDIS_ENDPOINT) - caching disabled');
        return null;
    }

    if (!redisClient && !isConnecting) {
        try {
            isConnecting = true;

            // Force TLS for Upstash endpoints if scheme missing or non-TLS
            const url = new URL(redisUrl.startsWith('redis://') || redisUrl.startsWith('rediss://') ? redisUrl : `rediss://${redisUrl}`);
            const useTls = url.protocol === 'rediss:' || url.hostname.includes('upstash.io');

            redisClient = new Redis({
                host: url.hostname,
                port: parseInt(url.port || '6379'),
                password: url.password || undefined,
                maxRetriesPerRequest: null, // disable limit to avoid MaxRetriesPerRequestError on slow networks
                enableReadyCheck: true,
                lazyConnect: false,
                // Retry strategy with exponential backoff
                retryStrategy: (times) => {
                    if (times > MAX_CONNECTION_ATTEMPTS) {
                        console.error(`Redis: Max reconnection attempts (${MAX_CONNECTION_ATTEMPTS}) reached`);
                        return null; // Stop retrying
                    }
                    const delay = Math.min(times * 200, 3000); // Max 3 seconds delay
                    return delay;
                },
                // Connection timeout
                connectTimeout: 10000, // 10 seconds
                // Keep alive to prevent connection drops
                keepAlive: 30000, // 30 seconds
                // Enable offline queue to buffer commands when disconnected
                enableOfflineQueue: true,
                // TLS options
                tls: useTls ? {
                    rejectUnauthorized: false, // Upstash uses self-signed certs
                } : undefined,
            });

            redisClient.on('error', (err) => {
                // Only log non-connection errors to reduce spam
                if (err.message && !err.message.includes('ECONNRESET') && !err.message.includes('MaxRetriesPerRequestError')) {
                    console.error('Redis connection error:', err.message);
                }
            });

            redisClient.on('connect', () => {
                console.log('Redis connected successfully');
                connectionAttempts = 0;
                isConnecting = false;
            });

            redisClient.on('ready', () => {
                console.log('Redis ready to accept commands');
                connectionAttempts = 0;
                isConnecting = false;
            });

            redisClient.on('close', () => {
                console.log('Redis connection closed');
                isConnecting = false;
            });

            redisClient.on('reconnecting', (delay: any) => {
                connectionAttempts++;
                console.log(`Redis reconnecting (attempt ${connectionAttempts}/${MAX_CONNECTION_ATTEMPTS}) in ${delay}ms`);
            });
        } catch (error) {
            console.error('Redis initialization error:', error);
            redisClient = null;
            isConnecting = false;
        }
    }

    return redisClient;
};

export const closeRedis = async (): Promise<void> => {
    if (redisClient) {
        await redisClient.quit();
        redisClient = null;
    }
};
