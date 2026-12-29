import { body, query } from "express-validator";

export const validateListMyArtworks = [
    query('q').optional().isString().isLength({ max: 200 }).withMessage('q max 200 chars'),
    query('status').optional().isIn(['draft', 'published', 'flagged', 'removed']).withMessage('invalid status'),
    // query('orientation').optional().isIn(['landscape', 'portrait', 'square', 'panorama']).withMessage('invalid orientation'),
    query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
    query('limit').optional().isInt({ min: 0, max: 100 }).withMessage('limit must be 0-100 (0 = fetch all)'),
    query('all').optional().isBoolean().withMessage('all must be a boolean'),
    query('artistId').optional().isMongoId().withMessage('artistId must be a valid MongoDB ObjectId'),
];

export const validateUpdateArtworkStatus = [
    body('status')
        .exists({ checkFalsy: true }).withMessage('status is required')
        .isIn(['draft', 'published', 'archived', 'flagged', 'removed'])
        .withMessage('status must be one of: draft, published, archived, flagged, removed'),
];

