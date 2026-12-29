import 'dotenv/config';
import mongoose from 'mongoose';
import { requireEnv } from '../config/env';
import { seedQuestionnaireData } from '../service/questionnaire/questionnaireSeed.service';

/** Adds the default questions to an empty questionnaire. Usage: npm run seed:questionnaire */
async function run(): Promise<void> {
    await mongoose.connect(requireEnv('MONGODB_URI'));
    await seedQuestionnaireData();
    console.info('Questionnaire is ready');
}

run()
    .catch(error => {
        console.error('Seeding failed:', error);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
