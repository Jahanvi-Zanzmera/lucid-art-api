import { body, query, param } from "express-validator";

export const validateListProjects = [
    query('q').optional().isString().isLength({ max: 200 }).withMessage('q max 200 chars'),
    query('status').optional().isIn(['draft', 'published', 'archived']).withMessage('invalid status'),
    query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100'),
];

export const validateCreateProject = [
    body('title')
        .exists({ checkFalsy: true }).withMessage('title is required')
        .isLength({ min: 1, max: 140 }).withMessage('title must be 1-140 chars'),

    // body('description').optional().isString().isLength({ max: 2000 }).withMessage('description max 2000 chars'),
    // body('categories').optional().isArray({ min: 0, max: 20 }).withMessage('categories must be array'),
    // body('categories.*').optional().isString().isLength({ min: 1, max: 40 }),
    // body('tags').optional().isArray({ min: 0, max: 30 }).withMessage('tags must be array'),
    // body('tags.*').optional().isString().isLength({ min: 1, max: 40 }),
    body('artworkIds').optional().isArray({ min: 0, max: 200 }).withMessage('artworkIds must be array'),
    body('artworkIds.*').optional().isString().withMessage('artworkIds must be strings'),
    body('coverArtworkId').optional().isString(),
    body('status').optional().isIn(['draft', 'published', 'archived']).withMessage('invalid status'),
];

export const validateUpdateProject = [
    param('projectId').exists({ checkFalsy: true }).isString().withMessage('projectId is required'),
    body('title').optional().isString().isLength({ min: 1, max: 140 }),
    body('description').optional().isString().isLength({ max: 2000 }),
    body('categories').optional().isArray({ min: 0, max: 20 }),
    body('categories.*').optional().isString().isLength({ min: 1, max: 40 }),
    body('tags').optional().isArray({ min: 0, max: 30 }),
    body('tags.*').optional().isString().isLength({ min: 1, max: 40 }),
    body('artworkIds').optional().isArray({ min: 0, max: 200 }),
    body('artworkIds.*').optional().isString(),
    body('addArtworkIds').optional().isArray({ min: 0, max: 200 }).withMessage('addArtworkIds must be array'),
    body('addArtworkIds.*').optional().isString().withMessage('addArtworkIds must be strings'),
    body('coverArtworkId').optional().isString(),
    body('status').optional().isIn(['draft', 'published', 'archived']),
];

export const validateDeleteProject = [
    param('projectId').exists({ checkFalsy: true }).isString().withMessage('projectId is required'),
];

export const validateArchiveProject = [
    param('projectId').exists({ checkFalsy: true }).isString().withMessage('projectId is required'),
];

export const validateUnarchiveProject = [
    param('projectId').exists({ checkFalsy: true }).isString().withMessage('projectId is required'),
];

