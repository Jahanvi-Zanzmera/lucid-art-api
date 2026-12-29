import 'dotenv/config';
import mongoose from 'mongoose';
import { requireEnv } from '../config/env';
import { createArtworkWorker } from '../service/queue/artworkQueue';

/** Runs the queue worker that creates artwork assets in the background. */
async function startWorker(): Promise<void> {
    await mongoose.connect(requireEnv('MONGODB_URI'));
    const worker = createArtworkWorker();
    console.info('Artwork worker started');

    const shutdown = async (signal: string) => {
        console.info(`${signal} received, closing worker`);
        await worker.close();
        await mongoose.disconnect();
        process.exit(0);
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

startWorker().catch(error => {
    console.error('Failed to start the artwork worker:', error);
    process.exit(1);
});
