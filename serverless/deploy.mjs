// Helper script to deploy with environment variables
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from .env file
try {
    const envPath = path.resolve(__dirname, '.env');
    if (fs.existsSync(envPath)) {
        console.log('Loading environment variables from .env file...');
        const envConfig = dotenv.parse(fs.readFileSync(envPath));

        // Set environment variables
        for (const key in envConfig) {
            process.env[key] = envConfig[key];
        }

        console.log('Environment variables loaded successfully.');
        console.log(`BUCKET_NAME: ${process.env.BUCKET_NAME}`);
    } else {
        console.log('No .env file found. Using default values.');
    }
} catch (error) {
    console.error('Error loading environment variables:', error);
}

// Build TypeScript files first (needs devDependencies for types)
try {
    console.log('Building TypeScript files...');
    execSync('npx tsc', { stdio: 'inherit' });
    console.log('TypeScript build completed successfully.');
} catch (error) {
    console.error('TypeScript build failed:', error);
    process.exit(1);
}

// Switch to production dependencies only (sharp comes from Lambda layer)
try {
    console.log('Installing production dependencies (omit dev)...');
    execSync('npm ci --omit=dev', { stdio: 'inherit' });
    console.log('Production dependencies installed successfully.');
    console.log('Note: Sharp is provided via Lambda layer, not bundled in deployment package.');
} catch (error) {
    console.error('Dependency installation failed:', error);
    process.exit(1);
}

// Run serverless deploy
try {
    console.log('Running serverless deploy...');
    execSync('npx serverless deploy --verbose', {
        stdio: 'inherit',
        env: { ...process.env }
    });
} catch (error) {
    console.error('Deployment failed:', error);
    process.exit(1);
}
