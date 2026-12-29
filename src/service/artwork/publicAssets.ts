interface AssetLike {
    key?: string;
    url?: string;
    thumbnailUrl?: string;
    watermarkedKey?: string;
    watermarkedUrl?: string;
}

/**
 * Removes the storage keys and the original file URL from an asset shown to someone who has not
 * bought it. `url` becomes the watermarked version, or null while that is still being generated.
 * Assets that predate watermarking (no `watermarkedKey`) keep their URL so existing pages still render.
 */
export function toPublicAsset<T extends AssetLike>(asset: T) {
    const { key: _key, watermarkedKey, ...rest } = asset;
    const isWatermarkedAsset = Boolean(asset.watermarkedUrl || watermarkedKey);
    return {
        ...rest,
        url: isWatermarkedAsset ? asset.watermarkedUrl ?? null : asset.url,
    };
}

/** Applies `toPublicAsset` to an artwork read with `.lean()` or an aggregation. */
export function withPublicAssets<T extends { assets?: AssetLike[]; fileLocation?: unknown }>(artwork: T) {
    const { fileLocation: _fileLocation, ...rest } = artwork;
    return { ...rest, assets: (artwork.assets ?? []).map(toPublicAsset) };
}
