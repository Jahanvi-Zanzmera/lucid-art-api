import { body } from "express-validator";

export const validateAddToLightbox = [
    body('artworkId').exists({ checkFalsy: true }).isString().withMessage('artworkId is required'),
];

export const validateRemoveFromLightbox = [
    body('artworkId').exists({ checkFalsy: true }).isString().withMessage('artworkId is required'),
];

export const validateReportArtwork = [
    body('artworkId').exists({ checkFalsy: true }).isString().withMessage('artworkId is required'),
    body('reason').exists({ checkFalsy: true }).isIn(['inappropriate', 'copyright', 'spam', 'violence', 'nudity', 'hate_speech', 'other']).withMessage('invalid reason'),
    body('description').optional().isString().isLength({ max: 1000 }).withMessage('description max 1000 chars'),
];

export const validateAddCartItem = [
    body('artworkId').exists({ checkFalsy: true }).isMongoId().withMessage('artworkId is required'),
    body('licenseId').optional({ nullable: true }).isMongoId().withMessage('licenseId must be a valid id'),
    body('quantity').optional().isInt({ min: 1, max: 20 }).withMessage('quantity must be between 1 and 20'),
    body('selectedAssetIndex').optional().isInt({ min: 0 }).withMessage('selectedAssetIndex must be a non-negative integer'),
];

export const validateUpdateCartItem = [
    body('quantity').exists({ checkFalsy: true }).isInt({ min: 1, max: 20 }).withMessage('quantity must be between 1 and 20'),
];

