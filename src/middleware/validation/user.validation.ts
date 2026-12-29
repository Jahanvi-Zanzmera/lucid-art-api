import { check, body, query } from "express-validator";


export const validateUpdateProfile = [
    body('username')
        .optional()
        .isString().withMessage('username must be a string')
        .isLength({ min: 3, max: 32 }).withMessage('username must be 3-32 chars')
        .matches(/^[a-zA-Z0-9_\.\-]+$/).withMessage('username has invalid characters'),

    body('bio')
        .optional()
        .isString().withMessage('bio must be a string')
        .isLength({ max: 500 }).withMessage('bio must be less than 500 characters'),

    body('socialLinks')
        .optional()
        .isObject().withMessage('socialLinks must be an object'),

    body('socialLinks.website')
        .optional()
        .isURL().withMessage('website must be a valid URL'),

    body('socialLinks.twitter')
        .optional()
        .isString().withMessage('twitter must be a string')
        .matches(/^@?[a-zA-Z0-9_]+$/).withMessage('twitter handle has invalid format'),

    body('socialLinks.instagram')
        .optional()
        .isString().withMessage('instagram must be a string')
        .matches(/^@?[a-zA-Z0-9_.]+$/).withMessage('instagram handle has invalid format'),

    body('socialLinks.facebook')
        .optional()
        .isString().withMessage('facebook must be a string'),

    body('socialLinks.youtube')
        .optional()
        .isString().withMessage('youtube must be a string'),

    body('socialLinks.tiktok')
        .optional()
        .isString().withMessage('tiktok must be a string')
        .matches(/^@?[a-zA-Z0-9_.]+$/).withMessage('tiktok handle has invalid format'),
];

export const validateChangePassword = [
    body('oldPassword')
        .exists({ checkFalsy: true }).withMessage('Old password is required')
        .isLength({ min: 8 }).withMessage('Old password must be at least 8 characters long'),
    body('newPassword')
        .exists({ checkFalsy: true }).withMessage('New password is required')
        .isLength({ min: 8 }).withMessage('New password must be at least 8 characters long'),
];

export const validateListUsers = [
    query('q').optional().isString().trim().isLength({ max: 200 }).withMessage('q must be max 200 chars'),
    query('role').optional().isIn(['buyer', 'artist', 'admin']).withMessage('invalid role'),
    query('status').optional().isIn(['active', 'suspended', 'pending']).withMessage('invalid status'),
    query('isVerified').optional().isBoolean().withMessage('isVerified must be boolean'),
    query('isDeleted').optional().isBoolean().withMessage('isDeleted must be boolean'),
    query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('limit must be 1-100'),
    query('sortBy').optional().isIn(['createdAt', 'updatedAt', 'username', 'email']).withMessage('invalid sortBy'),
    query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('invalid sortOrder'),
];