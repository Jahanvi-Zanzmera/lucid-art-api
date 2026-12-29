import { Request, Response, NextFunction } from 'express';
import DOMPurify from 'isomorphic-dompurify';

export const sanitizeInput = (req: Request, res: Response, next: NextFunction): void => {
    // Sanitize string inputs
    const sanitizeObject = (obj: any): any => {
        if (typeof obj === 'string') {
            return DOMPurify.sanitize(obj.trim());
        }
        if (Array.isArray(obj)) {
            return obj.map(sanitizeObject);
        }
        if (obj && typeof obj === 'object') {
            const sanitized: any = {};
            for (const key in obj) {
                if (obj.hasOwnProperty(key)) {
                    sanitized[key] = sanitizeObject(obj[key]);
                }
            }
            return sanitized;
        }
        return obj;
    };

    // Sanitize request body
    if (req.body) {
        req.body = sanitizeObject(req.body);
    }

    // Sanitize query parameters
    if (req.query) {
        req.query = sanitizeObject(req.query);
    }

    // Sanitize route parameters
    if (req.params) {
        req.params = sanitizeObject(req.params);
    }

    next();
};

export const sanitizeString = (input: string): string => {
    return DOMPurify.sanitize(input.trim());
};

export const sanitizeArray = (input: string[]): string[] => {
    return input.map(item => sanitizeString(item));
};
