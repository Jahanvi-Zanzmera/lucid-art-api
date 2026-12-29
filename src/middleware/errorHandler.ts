import { Request, Response, NextFunction } from 'express';
import { ValidationError } from 'express-validator';
import mongoose from 'mongoose';
import { MongoServerError } from 'mongodb';

export interface AppError extends Error {
    statusCode?: number;
    isOperational?: boolean;
}

export class CustomError extends Error implements AppError {
    public statusCode: number;
    public isOperational: boolean;

    constructor(message: string, statusCode: number = 500, isOperational: boolean = true) {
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
    next: NextFunction
): void => {
    let { statusCode = 500, message } = error;

    // Handle specific error types
    if (error instanceof mongoose.Error.ValidationError) {
        statusCode = 400;
        message = 'Validation Error';
    } else if (error instanceof mongoose.Error.CastError) {
        statusCode = 400;
        message = 'Invalid ID format';
    } else if (error instanceof MongoServerError && error.code === 11000) {
        statusCode = 409;
        message = 'Duplicate entry';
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
        ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
    });
};

export const notFoundHandler = (req: Request, res: Response, next: NextFunction): void => {
    const error = new CustomError(`Route ${req.originalUrl} not found`, 404);
    next(error);
};

export const asyncHandler = (fn: Function) => {
    return (req: Request, res: Response, next: NextFunction) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
};
