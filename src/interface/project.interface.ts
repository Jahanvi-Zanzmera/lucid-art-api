import { Types } from 'mongoose';

export type ProjectStatus = 'draft' | 'published' | 'archived';

export interface IProject {
    id: string; // mirror of _id as string
    artistId: Types.ObjectId; // owner (User)
    title: string;
    description?: string;
    categories?: string[];
    tags?: string[];
    artworkIds: Types.ObjectId[]; // referenced artworks belonging to this project
    coverArtworkId?: Types.ObjectId; // optional cover artwork
    coverImage?: {
        key: string;
        url: string;
        mimeType: string;
        width?: number;
        height?: number;
        sizeBytes: number;
        originalFilename: string;
    };
    status: ProjectStatus;
    viewsCount: number;
    savesCount: number;
    createdAt: Date;
    updatedAt: Date;
}

