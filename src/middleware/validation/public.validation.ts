import { query } from 'express-validator';

const orientations = ['landscape', 'portrait', 'square', 'panorama'];
const sortOptions = ['newest', 'popular', 'trending', 'relevance'];

export const validatePublicArtworks = [
    query('q').optional().isString().isLength({ max: 200 }),
    query('categories').optional().isString(),
    query('style').optional().isString(),
    query('mood').optional().isString(),
    query('license').optional().isString(),
    query('artistId').optional().isString(),
    query('ignoreArtistId').optional().isString(),
    // query('orientation').optional().isIn(orientations).withMessage('invalid orientation'),
    query('sortBy').optional().isIn(sortOptions).withMessage('invalid sort option'),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 50 }),
];

export const validatePublicArtists = [
    query('q').optional().isString().isLength({ max: 200 }),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('sortBy').optional().isIn(['createdAt', 'updatedAt', 'username']).withMessage('invalid sortBy'),
    query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('invalid sortOrder'),
    query('popular').optional().isBoolean().withMessage('popular must be a boolean'),
    query('location').optional().isString().isLength({ max: 200 }),
];


