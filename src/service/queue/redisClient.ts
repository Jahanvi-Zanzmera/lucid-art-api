import IORedis from 'ioredis';
import { createRedisOptions, getRedisUrl } from '../../config/redis';

let queueConnection: IORedis | null = null;

/** Connection for BullMQ, which needs the Redis protocol (not Upstash's REST API) and unlimited retries. */
export function getIORedisClient(): IORedis {
    if (queueConnection) return queueConnection;

    const redisUrl = getRedisUrl();
    if (!redisUrl) {
        throw new Error('REDIS_URL or UPSTASH_REDIS_ENDPOINT must be set to use the job queue');
    }

    queueConnection = new IORedis({
        ...createRedisOptions(redisUrl),
        enableReadyCheck: false,
        retryStrategy: attempt => Math.min(attempt * 200, 2000),
    });
    queueConnection.on('error', error => {
        console.error('Queue Redis error:', error.message);
    });
    return queueConnection;
}
