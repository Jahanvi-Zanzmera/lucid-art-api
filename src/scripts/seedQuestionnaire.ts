import mongoose from 'mongoose';
import { seedQuestionnaireData } from '../controller/artist/seedQuestionnaireData';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/lucid-art';

async function runSeeder() {
    try {
        console.log('Connecting to MongoDB...');
        await mongoose.connect(MONGODB_URI);
        console.log('Connected to MongoDB');

        console.log('Seeding questionnaire data...');
        await seedQuestionnaireData();
        console.log('Questionnaire data seeded successfully');

    } catch (error) {
        console.error('Error seeding data:', error);
        process.exit(1);
    } finally {
        await mongoose.disconnect();
        console.log('Disconnected from MongoDB');
    }
}

// Run the seeder if this file is executed directly
if (require.main === module) {
    runSeeder();
}

export { runSeeder };
