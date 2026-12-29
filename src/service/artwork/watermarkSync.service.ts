import Artwork from '../../model/artwork.model';
import { updateWatermarkedUrls } from '../aws/s3Service';
import { invalidateArtworkCache } from './artworkCache.service';

/** Stores watermarked URLs that the Lambda has finished since the upload. Never throws. */
export async function syncWatermarkedUrls(artworkId: string): Promise<void> {
    try {
        const artwork = await Artwork.findById(artworkId);
        if (!artwork?.assets?.length) return;

        const assets = await updateWatermarkedUrls(artwork.assets);
        const hasNewUrls = assets.some((asset, index) => asset.watermarkedUrl && !artwork.assets[index]?.watermarkedUrl);
        if (!hasNewUrls) return;

        await Artwork.updateOne({ _id: artworkId }, { $set: { assets } });
        await invalidateArtworkCache(artworkId);
    } catch (error) {
        console.error('Watermarked URL sync failed:', error);
    }
}
