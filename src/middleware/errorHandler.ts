import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { MulterError } from 'multer';

export interface AppError extends Error {
    statusCode?: number;
    isOperational?: boolean;
}

export class CustomError extends Error implements AppError {
    public statusCode: number;
    public isOperational: boolean;

    /** `code` is an optional machine-readable reason included in the response. */
    constructor(message: string, statusCode: number = 500, isOperational: boolean = true, public code?: string) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;

        Error.captureStackTrace(this, this.constructor);
    }
}

export const errorHandler = (
    error: AppError,
    req: Request,
    res: Response,
    _next: NextFunction
): void => {
    let { statusCode = 500, message } = error;

    // Handle specific error types
    if (error instanceof mongoose.Error.ValidationError) {
        statusCode = 400;
        message = 'Validation Error';
    } else if (error instanceof mongoose.Error.CastError) {
        statusCode = 400;
        message = 'Invalid ID format';
    } else if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
        statusCode = 409;
        message = 'Duplicate entry';
    } else if (error instanceof MulterError) {
        statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    }

    // Unexpected failures can carry queries, hosts or keys in their message, so clients never see it
    if (statusCode >= 500 && !error.isOperational) {
        message = 'Internal Server Error';
    }

    // Log error for debugging
    console.error('Error:', {
        message: error.message,
        stack: error.stack,
        statusCode,
        url: req.url,
        method: req.method,
        timestamp: new Date().toISOString()
    });

    // Send error response
    res.status(statusCode).json({
        success: false,
        message: message || 'Internal Server Error',
        ...(error instanceof CustomError && error.code && { code: error.code }),
        data: null,
        ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
    });
};

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction): void => {
    const error = new CustomError(`Route ${req.originalUrl} not found`, 404);
    next(error);
};

type AsyncRequestHandler = (req: Request, res: Response, next: NextFunction) => unknown;

export const asyncHandler = (fn: AsyncRequestHandler) => {
    return (req: Request, res: Response, next: NextFunction) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
};
