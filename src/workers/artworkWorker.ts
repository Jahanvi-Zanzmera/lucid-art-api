/**
 * Artwork worker entrypoint
 * Runs BullMQ worker to process artwork creation asynchronously.
 */

import 'dotenv/config';
import { createArtworkWorker } from '../service/queue/artworkQueue';

// Start worker
const worker = createArtworkWorker();

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('SIGTERM received, closing worker...');
    await worker.close();
    process.exit(0);
});

process.on('SIGINT', async () => {
    console.log('SIGINT received, closing worker...');
    await worker.close();
    process.exit(0);
});

