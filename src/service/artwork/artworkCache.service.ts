import { getRedisClient } from '../../config/redis';

const TTL_SECONDS = 300;

const cacheKey = (artworkId: string) => `artwork:details:${artworkId}`;

/** The cache is shared by all callers and optional: a Redis failure only means a slower response. */
export async function getCachedArtwork(artworkId: string): Promise<unknown | null> {
    try {
        const cached = await getRedisClient()?.get(cacheKey(artworkId));
        return cached ? JSON.parse(cached) : null;
    } catch (error) {
        console.error('Artwork cache read error:', error);
        return null;
    }
}

export async function cacheArtwork(artworkId: string, details: unknown): Promise<void> {
    try {
        await getRedisClient()?.setex(cacheKey(artworkId), TTL_SECONDS, JSON.stringify(details));
    } catch (error) {
        console.error('Artwork cache write error:', error);
    }
}

export async function invalidateArtworkCache(...artworkIds: string[]): Promise<void> {
    if (!artworkIds.length) return;
    try {
        await getRedisClient()?.del(...artworkIds.map(cacheKey));
    } catch (error) {
        console.error('Error invalidating artwork cache:', error);
    }
}
