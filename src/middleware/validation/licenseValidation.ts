import { body, param, query } from 'express-validator';
import mongoose from 'mongoose';

// Validation for creating a license
export const createLicenseValidation = [
    body('artworkId')
        .notEmpty()
        .withMessage('Artwork ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid artwork ID format');
            }
            return true;
        }),
    body('buyerId')
        .notEmpty()
        .withMessage('Buyer ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid buyer ID format');
            }
            return true;
        }),
    body('artistId')
        .notEmpty()
        .withMessage('Artist ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid artist ID format');
            }
            return true;
        }),
    body('licenseType')
        .notEmpty()
        .withMessage('License type is required')
        .isIn(['personal', 'commercial', 'exclusive'])
        .withMessage('License type must be personal, commercial, or exclusive'),
    body('price')
        .notEmpty()
        .withMessage('Price is required')
        .isNumeric()
        .withMessage('Price must be a number')
        .isFloat({ min: 0 })
        .withMessage('Price must be greater than or equal to 0'),
    body('currency')
        .notEmpty()
        .withMessage('Currency is required')
        .isLength({ min: 3, max: 3 })
        .withMessage('Currency must be a 3-letter code')
        .isUppercase()
        .withMessage('Currency must be uppercase'),
    body('receiptUrl')
        .optional()
        .isURL()
        .withMessage('Receipt URL must be a valid URL'),
    body('validUntil')
        .optional()
        .isISO8601()
        .withMessage('Valid until must be a valid date'),
    body('usageRights')
        .optional()
        .isArray()
        .withMessage('Usage rights must be an array'),
    body('restrictions')
        .optional()
        .isArray()
        .withMessage('Restrictions must be an array'),
    body('maxCopies')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Max copies must be a positive integer'),
    body('maxPrintSize')
        .optional()
        .isString()
        .withMessage('Max print size must be a string'),
    body('notes')
        .optional()
        .isString()
        .isLength({ max: 500 })
        .withMessage('Notes must be a string with maximum 500 characters')
];

// Validation for updating a license
export const updateLicenseValidation = [
    param('id')
        .notEmpty()
        .withMessage('License ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license ID format');
            }
            return true;
        }),
    body('licenseType')
        .optional()
        .isIn(['personal', 'commercial', 'exclusive'])
        .withMessage('License type must be personal, commercial, or exclusive'),
    body('price')
        .optional()
        .isNumeric()
        .withMessage('Price must be a number')
        .isFloat({ min: 0 })
        .withMessage('Price must be greater than or equal to 0'),
    body('currency')
        .optional()
        .isLength({ min: 3, max: 3 })
        .withMessage('Currency must be a 3-letter code')
        .isUppercase()
        .withMessage('Currency must be uppercase'),
    body('status')
        .optional()
        .isIn(['active', 'revoked', 'refunded', 'expired'])
        .withMessage('Status must be active, revoked, refunded, or expired'),
    body('receiptUrl')
        .optional()
        .isURL()
        .withMessage('Receipt URL must be a valid URL'),
    body('validUntil')
        .optional()
        .isISO8601()
        .withMessage('Valid until must be a valid date'),
    body('isPerpetual')
        .optional()
        .isBoolean()
        .withMessage('Is perpetual must be a boolean'),
    body('autoRenew')
        .optional()
        .isBoolean()
        .withMessage('Auto renew must be a boolean'),
    body('usageRights')
        .optional()
        .isArray()
        .withMessage('Usage rights must be an array'),
    body('restrictions')
        .optional()
        .isArray()
        .withMessage('Restrictions must be an array'),
    body('maxCopies')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Max copies must be a positive integer'),
    body('maxPrintSize')
        .optional()
        .isString()
        .withMessage('Max print size must be a string'),
    body('notes')
        .optional()
        .isString()
        .isLength({ max: 500 })
        .withMessage('Notes must be a string with maximum 500 characters')
];

// Validation for getting license by ID
export const getLicenseByIdValidation = [
    param('id')
        .notEmpty()
        .withMessage('License ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license ID format');
            }
            return true;
        })
];

// Validation for deleting license
export const deleteLicenseValidation = [
    param('id')
        .notEmpty()
        .withMessage('License ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license ID format');
            }
            return true;
        })
];

// Validation for listing licenses
export const listLicensesValidation = [
    query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be a positive integer'),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100'),
    query('status')
        .optional()
        .isIn(['active', 'revoked', 'refunded', 'expired'])
        .withMessage('Status must be active, revoked, refunded, or expired'),
    query('licenseType')
        .optional()
        .isIn(['personal', 'commercial', 'exclusive'])
        .withMessage('License type must be personal, commercial, or exclusive'),
    query('buyerId')
        .optional()
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid buyer ID format');
            }
            return true;
        }),
    query('artistId')
        .optional()
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid artist ID format');
            }
            return true;
        }),
    query('artworkId')
        .optional()
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid artwork ID format');
            }
            return true;
        }),
    query('sortBy')
        .optional()
        .isIn(['createdAt', 'updatedAt', 'price', 'licenseType', 'status'])
        .withMessage('Sort by must be createdAt, updatedAt, price, licenseType, or status'),
    query('sortOrder')
        .optional()
        .isIn(['asc', 'desc'])
        .withMessage('Sort order must be asc or desc'),
    query('q')
        .optional()
        .isString()
        .isLength({ max: 100 })
        .withMessage('Search query must be a string with maximum 100 characters')
];

// Validation for getting licenses by artwork
export const getLicensesByArtworkValidation = [
    param('artworkId')
        .notEmpty()
        .withMessage('Artwork ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid artwork ID format');
            }
            return true;
        }),
    query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be a positive integer'),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100')
];

// Validation for getting licenses by buyer
export const getLicensesByBuyerValidation = [
    param('buyerId')
        .notEmpty()
        .withMessage('Buyer ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid buyer ID format');
            }
            return true;
        }),
    query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be a positive integer'),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100')
];
