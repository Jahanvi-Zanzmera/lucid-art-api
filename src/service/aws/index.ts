// Export all types
export * from './types';

// Export all functions
export {
    uploadFileToS3,
    uploadMultipleFilesToS3,
    deleteFileFromS3,
    generatePresignedUrl,
    getFileMetadata
} from './s3Service';

// Export AWS configuration
export { default as AWS } from 'aws-sdk';
