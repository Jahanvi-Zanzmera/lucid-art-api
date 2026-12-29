/**
 * Redis Client for Job Queue
 * Supports both Upstash (REST API) and traditional Redis (ioredis)
 * 
 * Note: BullMQ requires a Redis-compatible connection. For Upstash, we need to use
 * the Redis endpoint (not REST API) or use ioredis with Upstash's Redis endpoint.
 */

import { Redis as UpstashRedis } from '@upstash/redis';
import IORedis from 'ioredis';

// Check if using Upstash (serverless-friendly) or traditional Redis
const isUpstash = !!process.env.UPSTASH_REDIS_REST_URL;

let redisClient: UpstashRedis | IORedis | null = null;
let ioredisClient: IORedis | null = null; // For BullMQ compatibility

/**
 * Get Redis client instance for general use (Upstash REST API)
 * Uses Upstash REST API for serverless (Vercel) or ioredis for traditional deployments
 */
export function getRedisClient(): UpstashRedis | IORedis {
    if (redisClient) {
        return redisClient;
    }

    if (isUpstash) {
        // Use Upstash REST API (serverless-friendly)
        const restUrl = process.env.UPSTASH_REDIS_REST_URL;
        const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;

        if (!restUrl || !restToken) {
            throw new Error(
                'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set for Upstash Redis'
            );
        }

        redisClient = new UpstashRedis({
            url: restUrl,
            token: restToken,
        });

        console.log('✅ Redis client initialized (Upstash REST API)');
    } else {
        // Use traditional Redis connection (ioredis)
        const redisUrl = process.env.REDIS_URL || process.env.REDIS_HOST;

        if (!redisUrl) {
            throw new Error(
                'REDIS_URL or REDIS_HOST must be set for traditional Redis, or use Upstash with UPSTASH_REDIS_REST_URL'
            );
        }

        redisClient = new IORedis(redisUrl, {
            maxRetriesPerRequest: 3,
            retryStrategy: (times) => {
                const delay = Math.min(times * 50, 2000);
                return delay;
            },
            enableReadyCheck: true,
            lazyConnect: true,
        });

        // Handle connection events
        redisClient.on('connect', () => {
            console.log('✅ Redis client connected (ioredis)');
        });

        redisClient.on('error', (err) => {
            console.error('❌ Redis client error:', err);
        });

        console.log('✅ Redis client initialized (ioredis)');
    }

    return redisClient;
}

/**
 * Get IORedis client for BullMQ compatibility
 * BullMQ requires a Redis-compatible connection (not REST API)
 * 
 * For Upstash: We need to use the Redis endpoint URL (not REST API)
 * Get this from Upstash dashboard under "Redis" tab (not REST API tab)
 */
export function getIORedisClient(): IORedis {
    if (ioredisClient) {
        return ioredisClient;
    }

    if (isUpstash) {
        // For Upstash with BullMQ, we need the Redis endpoint (not REST API)
        // This is different from UPSTASH_REDIS_REST_URL
        // Get it from Upstash dashboard → Your Database → Redis tab
        const redisEndpoint = process.env.UPSTASH_REDIS_ENDPOINT || process.env.UPSTASH_REDIS_URL;
        const redisPassword = process.env.UPSTASH_REDIS_PASSWORD || process.env.UPSTASH_REDIS_TOKEN;

        if (!redisEndpoint) {
            console.warn('⚠️ UPSTASH_REDIS_ENDPOINT not set. BullMQ requires Redis endpoint (not REST API).');
            console.warn('   Get it from Upstash dashboard → Your Database → Redis tab');
            console.warn('   Format: redis://default:password@host:port');
            throw new Error(
                'UPSTASH_REDIS_ENDPOINT must be set for BullMQ. Get it from Upstash dashboard (Redis tab, not REST API tab)'
            );
        }

        // Parse Redis URL and enforce TLS for Upstash
        const url = new URL(redisEndpoint.startsWith('redis://') || redisEndpoint.startsWith('rediss://') ? redisEndpoint : `rediss://${redisEndpoint}`);
        const useTls = url.protocol === 'rediss:' || url.hostname.includes('upstash.io');

        ioredisClient = new IORedis({
            host: url.hostname,
            port: parseInt(url.port) || 6379,
            password: redisPassword || url.password || undefined,
            maxRetriesPerRequest: null, // avoid MaxRetriesPerRequestError for BullMQ
            retryStrategy: (times) => Math.min(times * 200, 2000),
            enableReadyCheck: false,
            lazyConnect: false,
            tls: useTls ? {} : undefined,
            connectTimeout: 10000,
        });

        ioredisClient.on('connect', () => {
            console.log('✅ IORedis client connected (Upstash Redis endpoint)');
        });

        ioredisClient.on('error', (err) => {
            console.error('❌ IORedis client error:', err);
        });

        console.log('✅ IORedis client initialized (Upstash Redis endpoint)');
    } else {
        // Use traditional Redis
        const redisUrl = process.env.REDIS_URL;
        console.log('redisUrl', redisUrl);

        if (!redisUrl) {
            throw new Error('REDIS_URL or REDIS_HOST must be set');
        }

        ioredisClient = new IORedis(redisUrl, {
            maxRetriesPerRequest: null,
            retryStrategy: (times) => Math.min(times * 200, 2000),
            enableReadyCheck: false,
            lazyConnect: false,
            connectTimeout: 10000,
        });

        ioredisClient.on('connect', () => {
            console.log('✅ IORedis client connected');
        });

        ioredisClient.on('error', (err) => {
            console.error('❌ IORedis client error:', err);
        });

        console.log('✅ IORedis client initialized');
    }

    return ioredisClient;
}

/**
 * Close Redis connection (for graceful shutdown)
 */
export async function closeRedisClient(): Promise<void> {
    if (redisClient && !isUpstash && redisClient instanceof IORedis) {
        await redisClient.quit();
        redisClient = null;
        console.log('✅ Redis client closed');
    }

    if (ioredisClient) {
        await ioredisClient.quit();
        ioredisClient = null;
        console.log('✅ IORedis client closed');
    }
}

/**
 * Test Redis connection
 */
export async function testRedisConnection(): Promise<boolean> {
    try {
        const client = getRedisClient();

        if (isUpstash) {
            // Upstash REST API
            await (client as UpstashRedis).ping();
        } else {
            // Traditional Redis
            await (client as IORedis).ping();
        }

        console.log('✅ Redis connection test successful (REST API)');

        // Also test IORedis connection if using Upstash
        if (isUpstash) {
            try {
                const ioClient = getIORedisClient();
                await ioClient.ping();
                console.log('✅ IORedis connection test successful (Redis endpoint)');
            } catch (ioError) {
                console.warn('⚠️ IORedis connection test failed (BullMQ may not work):', ioError);
                console.warn('   Make sure UPSTASH_REDIS_ENDPOINT is set for BullMQ');
            }
        }

        return true;
    } catch (error) {
        console.error('❌ Redis connection test failed:', error);
        return false;
    }
}

