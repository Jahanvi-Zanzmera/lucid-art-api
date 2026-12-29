import multer from 'multer';
import { Request } from 'express';
import { CustomError } from '../errorHandler';

// Configure multer for memory storage (files will be stored in memory as buffers)
const storage = multer.memoryStorage();

// File filter to only allow images and videos
const fileFilter = (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    // Check if file is an image
    if (file.mimetype.startsWith('image/')) {
        cb(null, true);
    }
    // Check if file is a video
    else if (file.mimetype.startsWith('video/')) {
        cb(null, true);
    }
    // Reject other file types
    else {
        cb(new CustomError('Only image and video files are allowed', 400));
    }
};

// Multer configuration
const upload = multer({
    storage: storage,
    fileFilter: fileFilter,
    limits: {
        fileSize: 100 * 1024 * 1024, // 100MB limit per file
        files: 20, // Maximum 20 files
    }
});

// Middleware for single file upload
export const uploadSingle = upload.single('file');

// Middleware for multiple files upload
export const uploadMultiple = upload.array('files', 20);

// Middleware for mixed file uploads (images and videos)
export const uploadMixed = upload.fields([
    { name: 'images', maxCount: 10 },
    { name: 'videos', maxCount: 10 }
]);

// Middleware for sample work files (dynamic field names)
export const uploadSampleWorks = upload.any();

export default upload;
