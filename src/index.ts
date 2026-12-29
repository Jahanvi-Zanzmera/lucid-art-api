// Load environment variables FIRST before any other imports
import dotenv from 'dotenv';
dotenv.config();


import express, { Request, Response } from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import swaggerUi from 'swagger-ui-express';
import path from 'path';
import swaggerJsdoc from 'swagger-jsdoc';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { data as authRoutes } from "./routes/auth.routes";
import { data as userRoutes } from "./routes/user.routes";
import { data as adminRoutes } from "./routes/admin.routes";
import { data as artistRoutes } from "./routes/artist.routes";
import { data as buyerRoutes } from "./routes/buyer.routes";
import { data as commonRoutes } from "./routes/common.routes";
import { data as publicRoutes } from "./routes/public.routes";
import { data as luciRoutes } from "./routes/luci.routes";
import { data as dbRoutes } from "./routes/db.routes";
import { data as webhookRoutes } from "./routes/webhook.routes";
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { getRedisClient, closeRedis } from './config/redis';
import AutoSyncEngine from './service/luci/auto-sync.engine';
import { qdrantService } from './service/qdrant/qdrant.service';

const PORT = process.env.PORT || 5000;
const HOST_URL = process.env.HOST_URL;

const mongoURI = process.env.MONGODB_URI || '';


const app = express();

// Request logging (before other middleware)
if (process.env.NODE_ENV === 'production') {
    app.use(morgan('combined'));
} else {
    app.use(morgan('dev'));
}

// Compression middleware
app.use(compression());

// Webhook route - needs raw body BEFORE body parser
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }), webhookRoutes);

// Body parsers with size limits
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
// Body parsers with size limits (increased for video upload support - 300MB videos)
// app.use(express.json({ limit: '400mb' }));
// app.use(express.urlencoded({ extended: true, limit: '400mb' }));
// >>>>>>> feat-ai

// Rate limiting configuration
// const generalLimiter = rateLimit({
//     windowMs: 15 * 60 * 1000, // 15 minutes
//     max: 100, // Limit each IP to 100 requests per windowMs
//     standardHeaders: true,
//     legacyHeaders: false,
//     message: { success: false, message: 'Too many requests, please try again later.', data: [] }
// });

// const authLimiter = rateLimit({
//     windowMs: 15 * 60 * 1000, // 15 minutes
//     max: 5, // Limit each IP to 5 requests per windowMs
//     skipSuccessfulRequests: true,
//     standardHeaders: true,
//     legacyHeaders: false,
//     message: { success: false, message: 'Too many authentication attempts, please try again later.', data: [] }
// });

const connectToMongoDB = async () => {
    try {
        await mongoose.connect(mongoURI, {
            maxPoolSize: 50,           // Maximum number of connections in the pool
            minPoolSize: 10,           // Minimum number of connections in the pool
            maxIdleTimeMS: 30000,      // Close connections after 30 seconds of inactivity
            serverSelectionTimeoutMS: 10000,  // Timeout for server selection
            socketTimeoutMS: 45000,    // Socket timeout
            family: 4,                 // Use IPv4, skip trying IPv6
            retryWrites: true,         // Retry writes on connection errors
            retryReads: true,          // Retry reads on connection errors
            compressors: ['snappy', 'zlib'], // Network compression
        });
        console.log('Connected to MongoDB');
    } catch (err) {
        console.error('Error connecting to MongoDB:', err);
        throw err;
    }
};

// Set global query timeout
mongoose.set('maxTimeMS', 10000); // 10 second timeout for all queries

// Handle MongoDB connection events
mongoose.connection.on('connected', async () => {
    console.log('Database Connection Established ✔');

    // Initialize Qdrant (Vector DB) - verify connection and sync status
    setTimeout(async () => {
        try {
            await qdrantService.initializeOnStartup();
        } catch (error) {
            console.error('❌ Qdrant initialization failed:', error);
        }
    }, 1000); // Wait 1 second for connection to stabilize

    // Start Auto-Sync Engine for real-time Vector DB updates
    setTimeout(() => {
        try {
            AutoSyncEngine.startMonitoring();
            // console.log('✨ Auto-Sync Engine Started - Real-time MongoDB → Qdrant sync active');
        } catch (error) {
            console.error('❌ Failed to start Auto-Sync Engine:', error);
        }
    }, 3000); // Wait 3 seconds (after Qdrant init) for connection to stabilize
});

mongoose.connection.on('error', (err) => {
    console.error('Mongoose connection error:', err);
});

mongoose.connection.on('disconnected', () => {
    console.log('MongoDB disconnected - stopping Auto-Sync Engine');
    AutoSyncEngine.stopMonitoring();
});

// CORS configuration - Allow all Vercel preview deployments
const isAllowedOrigin = (origin: string | undefined): boolean => {
    if (!origin) return true;
    
    // Static allowed origins
    const staticOrigins = [
        'http://localhost:3000',
        'http://localhost:3001',
        'http://127.0.0.1:3000',
        'https://lucid-ai-phi.vercel.app'
    ];
    if (staticOrigins.includes(origin)) return true;
    
    // Allow all Vercel deployments (production and preview)
    if (origin.endsWith('.vercel.app')) return true;
    
    // Add from environment variable
    const envOrigins = process.env.ALLOWED_ORIGINS?.split(',').map(o => o.trim()) || [];
    if (envOrigins.includes(origin)) return true;
    
    return false;
};

// Manual CORS headers for all requests (more reliable on Vercel)
app.use((req, res, next) => {
    const origin = req.headers.origin;
    
    if (isAllowedOrigin(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin || '*');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    
    // Handle preflight requests
    if (req.method === 'OPTIONS') {
        res.status(200).end();
        return;
    }
    
    next();
});

// Also use cors middleware as backup
app.use(cors({
    origin: true, // Reflect the request origin
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

// app.options('*', (req, res) => {
//     const origin = req.headers.origin || '';

//     if (allowedOrigins.includes(origin)) {
//         res.setHeader('Access-Control-Allow-Origin', origin);
//     }

//     res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
//     res.setHeader('Access-Control-Allow-Headers', '*');
//     res.setHeader('Access-Control-Allow-Credentials', 'true');
//     res.setHeader('Access-Control-Max-Age', '86400');

//     return res.sendStatus(200);
// });

// Cache control headers for GET requests
app.use((req, res, next) => {
    if (req.method === 'GET' && req.path.startsWith('/api/public/')) {
        res.set('Cache-Control', 'public, max-age=300'); // Cache for 5 minutes
    }
    next();
});

// Apply rate limiting to all API routes
// app.use('/api/');
// app.use('/api/', generalLimiter);

// Apply stricter rate limiting to auth routes
// app.use('/api/auth/sig3
// app.use('/api/auth/signin', authLimiter);
// app.use('/api/auth/signup', authLimiter);
// app.use('/api/auth/forgot-password', authLimiter);
// app.use('/api/auth/reset-password', authLimiter);

// routes
app.use('/api/auth', authRoutes);
app.use('/api/user', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/artist', artistRoutes);
app.use('/api/buyer', buyerRoutes);
app.use('/api/common', commonRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/luci', luciRoutes);
app.use('/api/db', dbRoutes);

// Health check
/**
 * @openapi
 * /api/health:
 *   get:
 *     summary: Health check
 *     description: Returns API status
 *     responses:
 *       200:
 *         description: Successful health check
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ok 🚀
 */
app.get('/api/health', (_req: Request, res: Response) => {
    const health = {
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development',
        database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
        redis: getRedisClient() ? 'configured' : 'not configured'
    };

    const statusCode = health.database === 'connected' ? 200 : 503;
    res.status(statusCode).json(health);
});

// Root route
app.get('/', (_req: Request, res: Response) => {
    res.json({ status: 'lucid-AI API 🚀' });
});

// Swagger setup
const swaggerDefinition = {
    openapi: '3.0.3',
    info: {
        title: 'Lucid-AI API',
        version: '1.0.0',
        description: 'API documentation for Lucid-AI',
    },
    servers: [
        { url: `http://localhost:5000`, description: 'Development server' },
        // { url: `${HOST_URL}`, description: 'Production server' },
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT',
            },
        },
    },
    security: [
        { bearerAuth: [] }
    ],
};

const swaggerOptions = {
    definition: swaggerDefinition,
    // Use absolute paths so serverless runtimes can resolve files correctly
    apis: [
        path.join(process.cwd(), 'src/**/*.ts'),
        path.join(process.cwd(), 'src/docs/*.ts'),
        // compiled output (when built)
        path.join(__dirname, '**/*.js'),
        path.join(__dirname, 'docs/*.js'),
    ],
};

// Ensure swagger doc modules are bundled by dynamically importing them
// import("../api-docs").catch(() => { });
let swaggerSpec: any = swaggerJsdoc(swaggerOptions) as any;


// Raw OpenAPI JSON
app.get('/swagger.json', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(swaggerSpec);
});

// Swagger UI (CDN-backed for serverless environments)
app.get('/api-docs', (_req: Request, res: Response) => {
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Lucid-AI API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>html,body,#swagger-ui{height:100%}body{margin:0}</style>
  <link rel="icon" href="data:,">
  </head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = () => {
      window.ui = SwaggerUIBundle({
        url: '/swagger.json',
        dom_id: '#swagger-ui',
        presets: [SwaggerUIBundle.presets.apis],
        layout: 'BaseLayout'
      });
    };
  </script>
</body>
</html>`;
    res.setHeader('Content-Type', 'text/html');
    res.send(html);
});

// 404 handler (must be after all routes)
app.use(notFoundHandler);

// Global error handler (must be last)
app.use(errorHandler);

const startServer = async () => {
    try {
        await connectToMongoDB();

        // Initialize Redis if configured
        getRedisClient();

        const server = app.listen(PORT, () => {
            // console.log(`Server running at ${HOST_URL}:${PORT}`);
            // console.log(`Health check available at ${HOST_URL}:${PORT}/api/health`);
            // console.log(`API Documentation at ${HOST_URL}:${PORT}/api-docs`);
        });

        // Graceful shutdown handler
        const shutdown = async (signal: string) => {
            console.log(`\n${signal} received. Starting graceful shutdown...`);

            // Stop accepting new connections
            server.close(async () => {
                console.log('HTTP server closed');

                try {
                    // Close database connection
                    await mongoose.connection.close();
                    console.log('MongoDB connection closed');

                    // Close Redis connection
                    await closeRedis();
                    console.log('Redis connection closed');

                    console.log('Graceful shutdown completed');
                    process.exit(0);
                } catch (err) {
                    console.error('Error during shutdown:', err);
                    process.exit(1);
                }
            });

            // Force shutdown after 30 seconds
            setTimeout(() => {
                console.error('Could not close connections in time, forcefully shutting down');
                process.exit(1);
            }, 30000);
        };

        // Listen for termination signals
        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGINT', () => shutdown('SIGINT'));

    } catch (err) {
        console.error('Failed to start the server:', err);
        process.exit(1);
    }
};

startServer();


export default app;
