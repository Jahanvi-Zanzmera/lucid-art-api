import mongoose from 'mongoose';
import AutoSyncEngine from '../service/luci/auto-sync.engine';
import { qdrantService } from '../service/qdrant/qdrant.service';
import { requireEnv } from './env';

const QUERY_TIMEOUT_MS = 10_000;
const VECTOR_SETUP_DELAY_MS = 1_000;

mongoose.set('maxTimeMS', QUERY_TIMEOUT_MS);

async function stopVectorSync(): Promise<void> {
    try {
        await AutoSyncEngine.stopMonitoring();
    } catch (error) {
        console.error('Could not stop vector sync:', error instanceof Error ? error.message : error);
    }
}

mongoose.connection.on('connected', () => {
    // Not awaited: the API works without the vector database
    setTimeout(async () => {
        try {
            await qdrantService.initializeOnStartup();
            AutoSyncEngine.startMonitoring();
        } catch (error) {
            console.error('Vector database setup failed:', error instanceof Error ? error.message : error);
        }
    }, VECTOR_SETUP_DELAY_MS);
});

mongoose.connection.on('error', error => {
    console.error('Mongoose connection error:', error);
});

mongoose.connection.on('disconnected', () => {
    void stopVectorSync();
});

export async function connectDatabase(): Promise<void> {
    await mongoose.connect(requireEnv('MONGODB_URI'), {
        maxPoolSize: 50,
        minPoolSize: 10,
        maxIdleTimeMS: 30_000,
        serverSelectionTimeoutMS: 10_000,
        socketTimeoutMS: 45_000,
        family: 4, // IPv4 only, skips a slow IPv6 attempt
        retryWrites: true,
        retryReads: true,
        compressors: ['zlib'],
    });
}

export async function disconnectDatabase(): Promise<void> {
    await stopVectorSync();
    await mongoose.connection.close();
}
