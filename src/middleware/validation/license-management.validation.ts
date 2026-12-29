import { body, param, query } from 'express-validator';
import mongoose from 'mongoose';

// Validation for creating a license configuration
export const createLicenseConfigValidation = [
    body('licenseType')
        .notEmpty()
        .withMessage('License type is required')
        .isString()
        .withMessage('License type must be a string')
        .trim()
        .isLength({ min: 1, max: 50 })
        .withMessage('License type must be between 1 and 50 characters'),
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
    body('name')
        .notEmpty()
        .withMessage('Name is required')
        .isString()
        .isLength({ min: 1, max: 100 })
        .withMessage('Name must be between 1 and 100 characters'),
    body('description')
        .optional()
        .isString()
        .isLength({ max: 500 })
        .withMessage('Description must be a string with maximum 500 characters'),
    body('durationYears')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Duration in years must be between 1 and 100'),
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
        .withMessage('Modification allowed must be a boolean')
];

// Validation for updating a license configuration
export const updateLicenseConfigValidation = [
    param('id')
        .notEmpty()
        .withMessage('License configuration ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license configuration ID format');
            }
            return true;
        }),
    body('licenseType')
        .optional()
        .isString()
        .withMessage('License type must be a string')
        .trim()
        .isLength({ min: 1, max: 50 })
        .withMessage('License type must be between 1 and 50 characters'),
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
    body('name')
        .optional()
        .isString()
        .isLength({ min: 1, max: 100 })
        .withMessage('Name must be between 1 and 100 characters'),
    body('description')
        .optional()
        .isString()
        .isLength({ max: 500 })
        .withMessage('Description must be a string with maximum 500 characters'),
    body('status')
        .optional()
        .isIn(['active', 'revoked', 'refunded', 'expired'])
        .withMessage('Status must be active, revoked, refunded, or expired'),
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
        .withMessage('Modification allowed must be a boolean')
];

// Validation for getting license configuration by ID
export const getLicenseConfigByIdValidation = [
    param('id')
        .notEmpty()
        .withMessage('License configuration ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license configuration ID format');
            }
            return true;
        })
];

// Validation for deleting license configuration
export const deleteLicenseConfigValidation = [
    param('id')
        .notEmpty()
        .withMessage('License configuration ID is required')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license configuration ID format');
            }
            return true;
        })
];

// Validation for listing license configurations
export const listLicenseConfigsValidation = [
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
        .isString()
        .withMessage('License type must be a string')
        .trim()
        .isLength({ min: 1, max: 50 })
        .withMessage('License type must be between 1 and 50 characters'),
    query('isReusable')
        .optional()
        .isBoolean()
        .withMessage('Is reusable must be a boolean'),
    query('sortBy')
        .optional()
        .isIn(['createdAt', 'updatedAt', 'price', 'licenseType', 'status', 'name'])
        .withMessage('Sort by must be createdAt, updatedAt, price, licenseType, status, or name'),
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
