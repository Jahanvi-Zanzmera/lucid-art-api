import cors, { CorsOptions } from 'cors';
import { NextFunction, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { isProduction } from '../config/env';

const DEFAULT_ORIGINS = ['https://lucid-ai-phi.vercel.app'];
const DEVELOPMENT_ORIGINS = ['http://localhost:3000', 'http://localhost:3001', 'http://127.0.0.1:3000'];

/**
 * Allows listed origins only. Vercel preview deployments are allowed when their host ends with
 * VERCEL_PREVIEW_SUFFIX (e.g. "-my-team.vercel.app"), because anyone can deploy to *.vercel.app.
 */
export function isAllowedOrigin(origin: string | undefined): boolean {
    if (!origin) return true;

    const configured = process.env.ALLOWED_ORIGINS?.split(',').map(value => value.trim()).filter(Boolean) ?? [];
    const allowed = [...DEFAULT_ORIGINS, ...configured, ...(isProduction() ? [] : DEVELOPMENT_ORIGINS)];
    if (allowed.includes(origin)) return true;

    const previewSuffix = process.env.VERCEL_PREVIEW_SUFFIX?.trim();
    return !!previewSuffix
        && previewSuffix.startsWith('-')
        && previewSuffix.endsWith('.vercel.app')
        && origin.startsWith('https://')
        && origin.endsWith(previewSuffix);
}

const corsOptions: CorsOptions = {
    origin: (origin, callback) => callback(null, isAllowedOrigin(origin)),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 200,
};

export const corsMiddleware = cors(corsOptions);

export const securityHeaders = (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    if (isProduction()) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
};

const limiter = (windowMinutes: number, limit: number, message: string, skipSuccessfulRequests = false) =>
    rateLimit({
        windowMs: windowMinutes * 60 * 1000,
        limit,
        skipSuccessfulRequests,
        standardHeaders: true,
        legacyHeaders: false,
        message: { success: false, message, data: [] },
    });

// Counters live in memory, so each server instance keeps its own.
export const apiLimiter = limiter(15, 1000, 'Too many requests, please try again later.');
export const authLimiter = limiter(15, 20, 'Too many authentication attempts, please try again later.', true);
export const emailLimiter = limiter(60, 10, 'Too many requests, please try again later.');
export const chatLimiter = limiter(5, 60, 'Too many messages, please slow down.');
