import { check, body, query } from "express-validator";


export const validateSignUp = [
    body('username')
        .optional() // Username is optional - only required for artists
        .isString().withMessage('username must be a string')
        .isLength({ min: 3, max: 32 }).withMessage('username must be 3-32 chars'),
    // .matches(/^[a-zA-Z0-9_\.\\-]+$/).withMessage('username has invalid characters'),

    body('email')
        .exists({ checkFalsy: true }).withMessage('email is required')
        .isEmail().withMessage('email must be valid')
        .normalizeEmail(),

    body('password')
        .exists({ checkFalsy: true }).withMessage('password is required')
        .isString().withMessage('password must be a string')
        .isLength({ min: 8 }).withMessage('password must be at least 8 chars'),

    body('fullName')
        .optional()
        .isString().withMessage('fullName must be a string')
        .trim(),

    body('role')
        .optional()
        .isIn(['buyer', 'artist', 'admin']).withMessage('role must be buyer|artist|admin'),
];

export const validateUserCredentials = [
    body('emailOrUsername')
        .exists({ checkFalsy: true }).withMessage('emailOrUsername is required')
        .isString().withMessage('emailOrUsername must be a string')
        .isLength({ min: 3 }).withMessage('emailOrUsername must be at least 3 characters'),

    body('password')
        .exists({ checkFalsy: true }).withMessage('password is required')
        .isString().withMessage('password must be a string')
        .isLength({ min: 1 }).withMessage('password is required'),
];

export const validateRefreshToken = [
    body('refreshToken')
        .exists({ checkFalsy: true }).withMessage('refreshToken is required')
        .isString().withMessage('refreshToken must be a string'),
];

export const validateForgotPassword = [
    body('email')
        .exists({ checkFalsy: true }).withMessage('email is required')
        .isEmail().withMessage('email must be valid')
        .normalizeEmail(),
];

export const validateResetPassword = [
    body('uid')
        .exists({ checkFalsy: true }).withMessage('uid is required')
        .isString().withMessage('uid must be a string'),
    body('token')
        .exists({ checkFalsy: true }).withMessage('token is required')
        .isString().withMessage('token must be a string'),
    body('newPassword')
        .exists({ checkFalsy: true }).withMessage('newPassword is required')
        .isString().withMessage('newPassword must be a string')
        .isLength({ min: 8 }).withMessage('newPassword must be at least 8 chars'),
];

export const validateSendOTP = [
    body('email')
        .exists({ checkFalsy: true }).withMessage('email is required')
        .isEmail().withMessage('email must be valid')
        .normalizeEmail(),
];

export const validateResendOTP = [
    body('email')
        .exists({ checkFalsy: true }).withMessage('email is required')
        .isEmail().withMessage('email must be valid')
        .normalizeEmail(),
];

export const validateVerifyOTP = [
    body('email')
        .exists({ checkFalsy: true }).withMessage('email is required')
        .isEmail().withMessage('email must be valid')
        .normalizeEmail(),
    body('otp')
        .exists({ checkFalsy: true }).withMessage('otp is required')
        .isString().withMessage('otp must be a string')
        .isLength({ min: 6, max: 6 }).withMessage('otp must be exactly 6 digits')
        .matches(/^\d{6}$/).withMessage('otp must contain only digits'),
];

export const validateAcceptTerms = [
    body('email')
        .exists({ checkFalsy: true }).withMessage('email is required')
        .isEmail().withMessage('email must be valid')
        .normalizeEmail(),
];




