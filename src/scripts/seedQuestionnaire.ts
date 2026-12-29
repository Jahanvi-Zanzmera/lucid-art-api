import mongoose from 'mongoose';
import { seedQuestionnaireData } from '../service/questionnaire/questionnaireSeed.service';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/lucid-art';

async function runSeeder() {
    try {
        console.info('Connecting to MongoDB...');
        await mongoose.connect(MONGODB_URI);
        console.info('Connected to MongoDB');

        console.info('Seeding questionnaire data...');
        await seedQuestionnaireData();
        console.info('Questionnaire data seeded successfully');

    } catch (error) {
        console.error('Error seeding data:', error);
        process.exit(1);
    } finally {
        await mongoose.disconnect();
        console.info('Disconnected from MongoDB');
    }
}

// Run the seeder if this file is executed directly
if (require.main === module) {
    runSeeder();
}

export { runSeeder };
