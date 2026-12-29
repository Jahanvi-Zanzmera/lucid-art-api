import { body, param, query } from 'express-validator';
import mongoose from 'mongoose';

const licenseTypes = ['personal', 'commercial', 'exclusive'];
const requestStatuses = ['pending', 'in_review', 'approved', 'rejected', 'completed'];
const requestTypes = ['new_license', 'update_license', 'other'];
const priorities = ['low', 'medium', 'high'];
const usageRights = ['print', 'digital', 'web', 'social_media', 'advertising', 'merchandise', 'broadcast', 'unlimited'];
const restrictions = ['no_resale', 'attribution_required', 'no_modification', 'no_commercial', 'territory_restricted', 'time_limited'];

export const createLicenseCustomizationRequestValidation = [
    body('requestType')
        .optional()
        .isIn(requestTypes)
        .withMessage(`Request type must be one of: ${requestTypes.join(', ')}`),
    body('artworkId')
        .optional()
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid artwork ID format');
            }
            return true;
        }),
    body('licenseConfigId')
        .optional()
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license configuration ID format');
            }
            return true;
        }),
    body('currentLicenseId')
        .optional()
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid license ID format');
            }
            return true;
        }),
    body('priority')
        .optional()
        .isIn(priorities)
        .withMessage(`Priority must be one of: ${priorities.join(', ')}`),
    body('message')
        .isString()
        .isLength({ min: 10 })
        .withMessage('Please provide additional details (at least 10 characters).'),
    body('desiredLicenseType')
        .optional()
        .isString()
        .withMessage('License type must be a string')
        .trim()
        .isLength({ min: 1, max: 50 })
        .withMessage('License type must be between 1 and 50 characters'),
    body('desiredPrice')
        .optional()
        .isFloat({ min: 0 })
        .withMessage('Price must be a positive number'),
    body('desiredDurationDays')
        .optional()
        .custom((value) => {
            if (value === undefined || value === null || value === '') {
                return true; // Allow undefined/null/empty for perpetual licenses
            }
            const numValue = typeof value === 'string' ? parseInt(value, 10) : value;
            if (isNaN(numValue) || !Number.isInteger(numValue) || numValue < 1 || numValue > 1825) {
                throw new Error('Duration must be between 1 and 1825 days');
            }
            return true;
        }),
    body('usageRights')
        .optional()
        .isArray()
        .withMessage('Usage rights must be an array')
        .custom((arr: string[]) => {
            const invalid = arr.filter(item => !usageRights.includes(item));
            if (invalid.length) {
                throw new Error(`Invalid usage rights: ${invalid.join(', ')}`);
            }
            return true;
        }),
    body('restrictions')
        .optional()
        .isArray()
        .withMessage('Restrictions must be an array')
        .custom((arr: string[]) => {
            const invalid = arr.filter(item => !restrictions.includes(item));
            if (invalid.length) {
                throw new Error(`Invalid restrictions: ${invalid.join(', ')}`);
            }
            return true;
        }),
];

export const listOwnLicenseCustomizationRequestsValidation = [
    query('status')
        .optional()
        .isIn(requestStatuses)
        .withMessage(`Status must be one of: ${requestStatuses.join(', ')}`),
    query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be at least 1'),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100'),
];

export const adminListLicenseCustomizationRequestsValidation = [
    query('status')
        .optional()
        .isIn(requestStatuses)
        .withMessage(`Status must be one of: ${requestStatuses.join(', ')}`),
    query('requestType')
        .optional()
        .isIn(requestTypes)
        .withMessage(`Request type must be one of: ${requestTypes.join(', ')}`),
    query('requesterRole')
        .optional()
        .isIn(['artist', 'buyer'])
        .withMessage('Requester role must be artist or buyer'),
    query('priority')
        .optional()
        .isIn(priorities)
        .withMessage(`Priority must be one of: ${priorities.join(', ')}`),
    query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be at least 1'),
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100'),
    query('q')
        .optional()
        .isString()
        .isLength({ max: 200 })
        .withMessage('Search query must be under 200 characters'),
];

export const getLicenseCustomizationRequestByIdValidation = [
    param('id')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid request ID');
            }
            return true;
        })
];

export const adminUpdateLicenseCustomizationStatusValidation = [
    param('id')
        .custom((value) => {
            if (!mongoose.Types.ObjectId.isValid(value)) {
                throw new Error('Invalid request ID');
            }
            return true;
        }),
    body('status')
        .isIn(requestStatuses)
        .withMessage(`Status must be one of: ${requestStatuses.join(', ')}`),
    body('adminNotes')
        .optional()
        .isString()
        .isLength({ max: 2000 })
        .withMessage('Admin notes must be under 2000 characters')
];


