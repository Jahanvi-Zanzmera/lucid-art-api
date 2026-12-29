import { body, query } from "express-validator";

export const validateCreateArtwork = [
    body('title')
        .exists({ checkFalsy: true }).withMessage('title is required')
        .isString().withMessage('title must be a string')
        .isLength({ min: 1, max: 140 }).withMessage('title must be 1-140 chars'),

    body('description')
        .optional()
        .isString().withMessage('description must be a string')
        .isLength({ max: 2000 }).withMessage('description max 2000 chars'),

    body('categories')
        .optional()
        .isArray({ min: 0, max: 20 }).withMessage('categories must be an array up to 20 items'),
    body('categories.*')
        .optional()
        .isString().withMessage('each category must be a string')
        .isLength({ min: 1, max: 40 }).withMessage('category must be 1-40 chars'),

    body('tags')
        .optional()
        .isArray({ min: 0, max: 30 }).withMessage('tags must be an array up to 30 items'),
    body('tags.*')
        .optional()
        .isString().withMessage('each tag must be a string')
        .isLength({ min: 1, max: 40 }).withMessage('tag must be 1-40 chars')
        .matches(/^[a-zA-Z0-9\-_.\s]+$/).withMessage('tag contains invalid characters'),

    // New fields from frontend form
    // body('orientation')
    //     .optional()
    //     .isIn(['landscape', 'portrait', 'square', 'panorama'])
    //     .withMessage('orientation must be one of: landscape, portrait, square, panorama'),

    body('license')
        .optional()
        .isIn(['Commercial', 'Personal'])
        .withMessage('license must be Commercial or Personal'),

    body('style')
        .optional()
        .isArray({ min: 0, max: 10 }).withMessage('style must be an array up to 10 items'),
    body('style.*')
        .optional()
        .isString().withMessage('each style must be a string')
        .isLength({ min: 1, max: 50 }).withMessage('style must be 1-50 chars'),

    body('mood')
        .optional()
        .isArray({ min: 0, max: 10 }).withMessage('mood must be an array up to 10 items'),
    body('mood.*')
        .optional()
        .isString().withMessage('each mood must be a string')
        .isLength({ min: 1, max: 50 }).withMessage('mood must be 1-50 chars'),

    body('projectId')
        .optional()
        .isMongoId().withMessage('projectId must be a valid MongoDB ObjectId'),

    body('assets')
        .optional({ nullable: true }) // skip actual file upload for now
        .isArray({ min: 0, max: 20 }).withMessage('assets must be an array up to 20 items'),
    body('assets.*.type')
        .optional()
        .isIn(['image', 'video']).withMessage('asset.type must be image|video'),
    body('assets.*.key').optional().isString().withMessage('asset.key must be a string'),
    body('assets.*.mimeType').optional().isString().withMessage('asset.mimeType must be a string'),
    body('assets.*.url').optional().isURL().withMessage('asset.url must be a valid URL'),
    body('assets.*.thumbnailUrl').optional().isURL().withMessage('asset.thumbnailUrl must be a valid URL'),
    body('assets.*.width').optional().isInt({ min: 0 }).withMessage('asset.width must be >= 0'),
    body('assets.*.height').optional().isInt({ min: 0 }).withMessage('asset.height must be >= 0'),
    body('assets.*.durationSeconds').optional().isFloat({ min: 0 }).withMessage('asset.durationSeconds must be >= 0'),
    body('primaryAssetIndex')
        .optional()
        .isInt({ min: 0 }).withMessage('primaryAssetIndex must be >= 0'),

    body('orientation')
        .optional()
        .isIn(['landscape', 'portrait', 'square', 'panorama']).withMessage('orientation invalid'),

    body('licenseOptions')
        .optional()
        .isObject().withMessage('licenseOptions must be an object'),
    body('licenseOptions.type').optional().isString().withMessage('licenseOptions.type must be a string'),
    body('licenseOptions.price').optional().isFloat({ min: 0 }).withMessage('licenseOptions.price must be >= 0'),
    body('licenseOptions.currency').optional().isString().isLength({ min: 3, max: 3 }).withMessage('licenseOptions.currency must be ISO 4217'),

    body('allowPrint').optional().isBoolean().withMessage('allowPrint must be boolean'),
    body('minPrintPrice').optional().isFloat({ min: 0 }).withMessage('minPrintPrice must be >= 0'),
];

export const validateListMyArtworks = [
    query('q').optional().isString().isLength({ max: 200 }).withMessage('q max 200 chars'),
    query('status').optional().isIn(['draft', 'published', 'flagged', 'removed']).withMessage('invalid status'),
    // query('orientation').optional().isIn(['landscape', 'portrait', 'square', 'panorama']).withMessage('invalid orientation'),
    query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
    query('limit').optional().isInt({ min: 0, max: 100 }).withMessage('limit must be 0-100 (0 = fetch all)'),
    query('all').optional().isBoolean().withMessage('all must be a boolean'),
    query('artistId').optional().isMongoId().withMessage('artistId must be a valid MongoDB ObjectId'),
];

export const validateUpdateArtwork = [
    body('title').optional().isString().isLength({ min: 1, max: 140 }),
    body('description').optional().isString().isLength({ max: 2000 }),
    body('categories').optional().isArray({ min: 0, max: 20 }),
    body('categories.*').optional().isString().isLength({ min: 1, max: 40 }),
    body('tags').optional().isArray({ min: 0, max: 30 }),
    body('tags.*').optional().isString().isLength({ min: 1, max: 40 }),
    body('assets').optional().isArray({ min: 0, max: 20 }),
    body('assets.*.type').optional().isIn(['image', 'video']),
    body('assets.*.key').optional().isString(),
    body('assets.*.mimeType').optional().isString(),
    body('assets.*.url').optional().isURL(),
    body('assets.*.thumbnailUrl').optional().isURL(),
    body('assets.*.width').optional().isInt({ min: 0 }),
    body('assets.*.height').optional().isInt({ min: 0 }),
    body('assets.*.durationSeconds').optional().isFloat({ min: 0 }),
    body('primaryAssetIndex').optional().isInt({ min: 0 }),
    body('orientation').optional().isIn(['landscape', 'portrait', 'square', 'panorama']),
    body('licenseOptions').optional().isObject(),
    body('licenseOptions.type').optional().isString(),
    body('licenseOptions.price').optional().isFloat({ min: 0 }),
    body('licenseOptions.currency').optional().isString().isLength({ min: 3, max: 3 }),
    body('allowPrint').optional().isBoolean(),
    body('minPrintPrice').optional().isFloat({ min: 0 }),
    body('status').optional().isIn(['draft', 'published', 'flagged', 'removed']),
];

export const validateUpdateArtworkStatus = [
    body('status')
        .exists({ checkFalsy: true }).withMessage('status is required')
        .isIn(['draft', 'published', 'archived', 'flagged', 'removed'])
        .withMessage('status must be one of: draft, published, archived, flagged, removed'),
];

