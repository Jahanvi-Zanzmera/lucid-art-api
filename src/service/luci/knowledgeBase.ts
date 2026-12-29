import { Types } from 'mongoose';

/**
 * Decides what the assistant may know. Everything stored in the vector database can surface in any
 * visitor's chat, so only documents that are already public may be indexed, and only named fields.
 */

export const ARTIST_VECTOR_COLLECTION = 'lucid_artist_data';
export const BUYER_VECTOR_COLLECTION = 'lucid_buyer_data';
export const CATEGORY_VECTOR_COLLECTION = 'lucid_category_options';

export const CATEGORY_OPTIONS = 'categoryOptions';

/** Vectors written before this marker existed may hold private data, so searches ignore them. */
export const PUBLIC_VECTOR_MARKER = { visibility: 'public' } as const;
export const PUBLIC_VECTOR_FILTER = {
    must: [{ key: 'visibility', match: { value: PUBLIC_VECTOR_MARKER.visibility } }],
};

export type SourceDocument = Record<string, unknown> & { _id?: Types.ObjectId };

const TARGETS: Record<string, string[]> = {
    artworks: [ARTIST_VECTOR_COLLECTION],
    licenses: [ARTIST_VECTOR_COLLECTION],
    projects: [ARTIST_VECTOR_COLLECTION, BUYER_VECTOR_COLLECTION],
    users: [ARTIST_VECTOR_COLLECTION, BUYER_VECTOR_COLLECTION],
    [CATEGORY_OPTIONS]: [CATEGORY_VECTOR_COLLECTION],
};

const PUBLIC_FIELDS: Record<string, string[]> = {
    artworks: ['title', 'description', 'categories', 'tags', 'style', 'mood', 'orientation', 'subjectModel', 'toolsUsed', 'status', 'viewsCount', 'savesCount', 'artistId'],
    projects: ['title', 'description', 'categories', 'tags', 'status', 'artworkIds', 'viewsCount'],
    licenses: ['name', 'type', 'description', 'price', 'currency', 'terms', 'allowedUses'],
    users: ['username', 'fullName', 'bio', 'location', 'socialLinks', 'role', 'status', 'isVerified'],
    [CATEGORY_OPTIONS]: ['id', 'label'],
};

export const INDEXED_COLLECTIONS = Object.keys(TARGETS);

export const getVectorTargets = (collectionName: string): string[] => TARGETS[collectionName] ?? [];

export const getIndexedCollections = (role: 'artist' | 'buyer'): string[] => {
    const target = role === 'artist' ? ARTIST_VECTOR_COLLECTION : BUYER_VECTOR_COLLECTION;
    return INDEXED_COLLECTIONS.filter(name => TARGETS[name].includes(target));
};

function isPublic(collectionName: string, doc: SourceDocument): boolean {
    switch (collectionName) {
        case 'artworks':
        case 'projects':
            return doc.status === 'published';
        case 'users':
            return doc.role === 'artist' && !doc.isDeleted && doc.status !== 'suspended';
        default:
            return collectionName in TARGETS;
    }
}

/** Returns the indexable part of a document, or null when it must not be indexed. */
export function toPublicDocument(collectionName: string, doc: SourceDocument): SourceDocument | null {
    if (!isPublic(collectionName, doc)) return null;

    const publicDocument: SourceDocument = { _id: doc._id };
    for (const field of PUBLIC_FIELDS[collectionName]) {
        if (doc[field] !== undefined) publicDocument[field] = doc[field];
    }
    return publicDocument;
}
