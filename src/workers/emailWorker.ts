
import 'dotenv/config';
import { createEmailWorker } from '../service/queue/emailQueue';
import mongoose from 'mongoose';

// Connect to MongoDB (needed for fetching payment details)
const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI;

if (MONGO_URI) {
    mongoose.connect(MONGO_URI)
        .then(() => console.log('✅ Connected to MongoDB for Email Worker'))
        .catch(err => console.error('❌ MongoDB connection error:', err));
} else {
    console.error('❌ MONGO_URI not found in environment');
}

// Start worker
const worker = createEmailWorker();

// Graceful shutdown
const shutdown = async () => {
    console.log('Shutting down email worker...');
    await worker.close();
    await mongoose.disconnect();
    process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
