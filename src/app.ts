import compression from 'compression';
import express, { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import morgan from 'morgan';
import { isProduction } from './config/env';
import { getRedisClient } from './config/redis';
import { mountApiDocs } from './config/swagger';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiLimiter, corsMiddleware, securityHeaders } from './middleware/security';
import { data as adminRoutes } from './routes/admin.routes';
import { data as artistRoutes } from './routes/artist.routes';
import { data as authRoutes } from './routes/auth.routes';
import { data as buyerRoutes } from './routes/buyer.routes';
import { data as commonRoutes } from './routes/common.routes';
import { data as dbRoutes } from './routes/db.routes';
import { data as luciRoutes } from './routes/luci.routes';
import { data as publicRoutes } from './routes/public.routes';
import { data as userRoutes } from './routes/user.routes';
import { data as webhookRoutes } from './routes/webhook.routes';

const BODY_LIMIT = '10mb';

const app = express();

app.disable('x-powered-by');
// One proxy (Vercel or a load balancer) sits in front, so rate limits see the real client address
app.set('trust proxy', 1);

if (process.env.NODE_ENV !== 'test') app.use(morgan(isProduction() ? 'combined' : 'dev'));
app.use(securityHeaders);
app.use(corsMiddleware);
app.use(compression());

// Stripe signs the raw body, so this must come before the JSON parser
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }), webhookRoutes);

app.use('/api', apiLimiter);
app.use(express.json({ limit: BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));

app.use('/api/public', (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'GET') res.set('Cache-Control', 'public, max-age=300');
    next();
});

app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/artist', artistRoutes);
app.use('/api/buyer', buyerRoutes);
app.use('/api/common', commonRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/luci', luciRoutes);
app.use('/api/db', dbRoutes);

/**
 * @openapi
 * /api/health:
 *   get:
 *     summary: Health check
 *     description: Returns API status
 *     security: []
 *     responses:
 *       200:
 *         description: The API and its database are available
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok
 *       503:
 *         description: The database is not connected
 */
app.get('/api/health', (_req: Request, res: Response) => {
    const isConnected = mongoose.connection.readyState === mongoose.ConnectionStates.connected;
    res.status(isConnected ? 200 : 503).json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development',
        database: isConnected ? 'connected' : 'disconnected',
        redis: getRedisClient() ? 'configured' : 'not configured',
    });
});

app.get('/', (_req: Request, res: Response) => {
    res.json({ status: 'lucid-AI API 🚀' });
});

mountApiDocs(app);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
