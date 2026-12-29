import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { CustomError } from '../../middleware/errorHandler';

type LuciRequestHandler = (req: Request, res: Response) => Promise<unknown>;

/** Luci clients read `error` instead of `message`. Unexpected failures are logged and never described. */
export const luciHandler = (handler: LuciRequestHandler) =>
    async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
        try {
            await handler(req, res);
        } catch (error) {
            if (error instanceof CustomError) {
                res.status(error.statusCode).json({ success: false, error: error.message });
                return;
            }
            console.error('[Luci]', req.method, req.path, error);
            // A streamed answer has already sent its headers
            if (res.headersSent) {
                res.end();
                return;
            }
            res.status(500).json({ success: false, error: 'Something went wrong' });
        }
    };

export const requireDatabase = () => {
    const { db } = mongoose.connection;
    if (!db) throw new CustomError('Database not connected', 503);
    return db;
};
