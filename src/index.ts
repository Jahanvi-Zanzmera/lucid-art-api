import 'dotenv/config'; // Must stay first: other modules read process.env when they load
import mongoose from 'mongoose';
import app from './app';
import { connectDatabase } from './config/database';
import { closeRedis, getRedisClient } from './config/redis';

const PORT = process.env.PORT || 5000;
const SHUTDOWN_TIMEOUT_MS = 30_000;

async function startServer(): Promise<void> {
    await connectDatabase();
    getRedisClient();

    const server = app.listen(PORT, () => console.info(`API listening on port ${PORT}`));

    const shutdown = (signal: string) => {
        console.info(`${signal} received, shutting down`);
        setTimeout(() => {
            console.error('Connections did not close in time, exiting');
            process.exit(1);
        }, SHUTDOWN_TIMEOUT_MS).unref();

        server.close(async () => {
            try {
                await mongoose.connection.close();
                await closeRedis();
                process.exit(0);
            } catch (error) {
                console.error('Error during shutdown:', error);
                process.exit(1);
            }
        });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch(error => {
    console.error('Failed to start the server:', error);
    process.exit(1);
});

// Vercel runs this module through api/index.ts and handles requests with the app itself
export default app;
