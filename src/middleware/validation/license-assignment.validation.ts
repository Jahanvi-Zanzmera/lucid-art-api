import { body, param, query } from 'express-validator';
import mongoose from 'mongoose';

// Validation for creating a license assignment
export const createLicenseAssignmentValidation = [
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
    body('territory')
        .optional()
        .isArray()
        .withMessage('Territory must be an array'),
    body('distributionChannels')
        .optional()
        .isArray()
        .withMessage('Distribution channels must be an array'),
    body('attributionRequired')
        .optional()
        .isBoolean()
        .withMessage('Attribution required must be a boolean'),
    body('attributionText')
        .optional()
        .isString()
        .isLength({ max: 200 })
        .withMessage('Attribution text must be a string with maximum 200 characters'),
    body('commercialUseAllowed')
        .optional()
        .isBoolean()
        .withMessage('Commercial use allowed must be a boolean'),
    body('resaleAllowed')
        .optional()
        .isBoolean()
        .withMessage('Resale allowed must be a boolean'),
    body('modificationAllowed')
        .optional()
        .isBoolean()
        .withMessage('Modification allowed must be a boolean'),
    body('notes')
        .optional()
        .isString()
        .isLength({ max: 500 })
        .withMessage('Notes must be a string with maximum 500 characters')
];

// Validation for updating a license assignment
export const updateLicenseAssignmentValidation = [
    param('id')
        .notEmpty()
        .withMessage('License assignment ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license assignment ID format');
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
        .isIn(['active', 'revoked', 'refunded'])
        .withMessage('Status must be active, revoked, or refunded'),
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
    body('territory')
        .optional()
        .isArray()
        .withMessage('Territory must be an array'),
    body('distributionChannels')
        .optional()
        .isArray()
        .withMessage('Distribution channels must be an array'),
    body('attributionRequired')
        .optional()
        .isBoolean()
        .withMessage('Attribution required must be a boolean'),
    body('attributionText')
        .optional()
        .isString()
        .isLength({ max: 200 })
        .withMessage('Attribution text must be a string with maximum 200 characters'),
    body('commercialUseAllowed')
        .optional()
        .isBoolean()
        .withMessage('Commercial use allowed must be a boolean'),
    body('resaleAllowed')
        .optional()
        .isBoolean()
        .withMessage('Resale allowed must be a boolean'),
    body('modificationAllowed')
        .optional()
        .isBoolean()
        .withMessage('Modification allowed must be a boolean'),
    body('notes')
        .optional()
        .isString()
        .isLength({ max: 500 })
        .withMessage('Notes must be a string with maximum 500 characters')
];

// Validation for getting license assignment by ID
export const getLicenseAssignmentByIdValidation = [
    param('id')
        .notEmpty()
        .withMessage('License assignment ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license assignment ID format');
            }
            return true;
        })
];

// Validation for deleting license assignment
export const deleteLicenseAssignmentValidation = [
    param('id')
        .notEmpty()
        .withMessage('License assignment ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license assignment ID format');
            }
            return true;
        })
];

// Validation for listing license assignments
export const listLicenseAssignmentsValidation = [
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
        .isIn(['active', 'revoked', 'refunded'])
        .withMessage('Status must be active, revoked, or refunded'),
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
        .isIn(['createdAt', 'updatedAt', 'price', 'licenseType', 'status', 'assignedAt'])
        .withMessage('Sort by must be createdAt, updatedAt, price, licenseType, status, or assignedAt'),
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

// Validation for getting license assignments by artwork
export const getLicenseAssignmentsByArtworkValidation = [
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

// Validation for getting license assignments by buyer
export const getLicenseAssignmentsByBuyerValidation = [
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
