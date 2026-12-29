import axios from 'axios';
import path from 'path';
import type { ArtworkAsset } from '../../interface/artwork.interface';
import { generatePresignedUrl } from '../aws/s3Service';

const DOWNLOAD_TIMEOUT_MS = 30_000;
const LINK_LIFETIME_SECONDS = 3600;

export interface PurchasedFile {
    name: string;
    content: Buffer;
}

/** A license covers one asset when the buyer picked one, and every asset of the artwork otherwise. */
export function selectPurchasedAssets(assets: ArtworkAsset[], selectedAssetIndex?: number | null): ArtworkAsset[] {
    if (selectedAssetIndex === undefined || selectedAssetIndex === null || selectedAssetIndex < 0) return assets;
    return assets.filter((_asset, index) => index === Number(selectedAssetIndex));
}

/** File names come from the artist's upload, so any folder part is dropped before it reaches a ZIP. */
function getFileName(asset: ArtworkAsset, position: number): string {
    const name = path.basename((asset.originalFilename ?? '').replace(/\\/g, '/'));
    if (name && name !== '..') return name;
    return `asset_${position}.${asset.mimeType?.split('/')[1] || 'jpg'}`;
}

/** Downloads the original files. A file that fails is logged and skipped, so the rest still arrive. */
export async function* downloadPurchasedAssets(assets: ArtworkAsset[]): AsyncGenerator<PurchasedFile> {
    for (const [index, asset] of assets.entries()) {
        try {
            const url = asset.key
                ? await generatePresignedUrl({ key: asset.key, expiresIn: LINK_LIFETIME_SECONDS })
                : asset.url;
            if (!url) continue;

            const { data } = await axios.get<ArrayBuffer>(url, {
                responseType: 'arraybuffer',
                timeout: DOWNLOAD_TIMEOUT_MS,
            });
            yield { name: getFileName(asset, index + 1), content: Buffer.from(data) };
        } catch (error) {
            console.error(`Error downloading asset ${index}:`, error instanceof Error ? error.message : error);
        }
    }
}
