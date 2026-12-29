import { getRedisClient } from '../../config/redis';
import Artwork from '../../model/artwork.model';

/** A viewer counts once per artwork within this window. */
const VIEW_WINDOW_SECONDS = 3600;

const incrementViews = (artworkId: string) =>
    Artwork.updateOne({ _id: artworkId }, { $inc: { viewsCount: 1 } }, { writeConcern: { w: 0 } });

/** Never throws, so it can run in the background. Without Redis every request counts. */
export async function countView(artworkId: string, viewerId: string): Promise<void> {
    try {
        const redis = getRedisClient();
        if (redis) {
            const isFirstView = await redis.set(
                `artwork:view:${artworkId}:${viewerId}`, '1', 'EX', VIEW_WINDOW_SECONDS, 'NX',
            );
            if (!isFirstView) return;
        }
        await incrementViews(artworkId);
    } catch (error) {
        console.error('Error counting artwork view:', error);
    }
}
