import express from "express";
import { param } from 'express-validator';
import { asyncHandler } from "../middleware/errorHandler";
import { authenticateToken, optionalAuth } from '../middleware/utils/authMiddleware';
import getArtworkDetailsController from '../controller/common/getArtworkDetails';
import { getStatisticsController } from '../controller/admin/getStatistics';
import {
    generatePresignedUploadUrlController,
    initializeMultipartUploadController,
    generateMultipartPartUrlController,
    generateMultipartPartUrlsBatchController,
    completeMultipartUploadController,
    abortMultipartUploadController
} from '../controller/common/s3Upload';
import { GET_ARTWORK_DETAILS, GET_STATISTICS } from "./endpoints";

const router = express.Router();


router.get(
    GET_ARTWORK_DETAILS,
    optionalAuth,
    [
        param('artworkId').isMongoId().withMessage('Invalid artwork ID format')
    ],
    asyncHandler(getArtworkDetailsController)
);

// Statistics endpoint - accessible to all authenticated users, returns role-based statistics
router.get(
    GET_STATISTICS,
    authenticateToken,
    asyncHandler(getStatisticsController)
);

// S3 Upload endpoints - for direct-to-S3 uploads
router.post(
    '/upload/presigned-url',
    authenticateToken,
    asyncHandler(generatePresignedUploadUrlController)
);

router.post(
    '/upload/multipart/init',
    authenticateToken,
    asyncHandler(initializeMultipartUploadController)
);

router.post(
    '/upload/multipart/part-url',
    authenticateToken,
    asyncHandler(generateMultipartPartUrlController)
);

router.post(
    '/upload/multipart/part-urls-batch',
    authenticateToken,
    asyncHandler(generateMultipartPartUrlsBatchController)
);

router.post(
    '/upload/multipart/complete',
    authenticateToken,
    asyncHandler(completeMultipartUploadController)
);

router.post(
    '/upload/multipart/abort',
    authenticateToken,
    asyncHandler(abortMultipartUploadController)
);

export const data = router;