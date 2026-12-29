import { query } from "express-validator";

export const validateListReports = [
    query('status').optional().isIn(['pending', 'reviewed', 'resolved', 'dismissed']).withMessage('invalid status'),
    query('reason').optional().isIn(['inappropriate', 'copyright', 'spam', 'violence', 'nudity', 'hate_speech', 'other']).withMessage('invalid reason'),
    query('reporterId').optional().isString(),
    query('artworkId').optional().isString(),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
];

