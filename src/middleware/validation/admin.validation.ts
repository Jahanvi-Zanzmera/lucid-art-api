import { query } from "express-validator";

export const validateListAllArtworks = [
    query('q').optional().isString().isLength({ max: 200 }),
    query('status').optional().isIn(['draft', 'published', 'flagged', 'removed']).withMessage('invalid status'),
    query('artistId').optional().isString(),
    // query('orientation').optional().isIn(['landscape', 'portrait', 'square', 'panorama']).withMessage('invalid orientation'),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
];

export const validateListReports = [
    query('status').optional().isIn(['pending', 'reviewed', 'resolved', 'dismissed']).withMessage('invalid status'),
    query('reason').optional().isIn(['inappropriate', 'copyright', 'spam', 'violence', 'nudity', 'hate_speech', 'other']).withMessage('invalid reason'),
    query('reporterId').optional().isString(),
    query('artworkId').optional().isString(),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
];

