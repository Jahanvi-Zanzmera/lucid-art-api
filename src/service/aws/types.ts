import { ArtworkAsset } from '../../interface/artwork.interface';

export interface UploadFileParams {
    file: Express.Multer.File;
    artistId: string;
    artworkId?: string;
    folder?: string;
}

export interface UploadResult {
    key: string;
    url: string;
    asset: ArtworkAsset;
}

export interface S3Config {
    accessKeyId: string;
    secretAccessKey: string;
    region: string;
    bucketName: string;
}

export interface FileMetadata {
    size?: number;
    lastModified?: Date;
    contentType?: string;
    metadata?: { [key: string]: string };
}

export interface PresignedUrlOptions {
    key: string;
    expiresIn?: number;
}

export interface DeleteFileOptions {
    key: string;
}

export interface UploadOptions {
    bucket: string;
    key: string;
    body: Buffer;
    contentType: string;
    metadata?: { [key: string]: string };
}

export interface PresignedUploadUrlOptions {
    key: string;
    contentType: string;
    expiresIn?: number;
    metadata?: { [key: string]: string };
    folder?: string;
    artistId?: string;
}

export interface PresignedUploadUrlResult {
    url: string;
    key: string;
    fields?: { [key: string]: string };
}

export interface MultipartUploadInitOptions {
    key: string;
    contentType: string;
    metadata?: { [key: string]: string };
}

export interface MultipartUploadPart {
    partNumber: number;
    uploadId: string;
    presignedUrl: string;
}

export interface MultipartUploadInitResult {
    uploadId: string;
    key: string;
    parts: MultipartUploadPart[];
}

export interface CompleteMultipartUploadOptions {
    key: string;
    uploadId: string;
    parts: Array<{ ETag: string; PartNumber: number }>;
}