/**
 * Gives an existing account the admin role. Admins cannot be created through the API.
 *
 * Usage: npm run admin:promote -- person@example.com
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { requireEnv } from '../config/env';
import { closeRedis } from '../config/redis';
import User from '../model/user.model';
import { invalidateUserCache } from '../service/auth/userCache.service';

async function promoteAdmin(email: string | undefined): Promise<void> {
    if (!email) throw new Error('Pass the email of an existing account');

    await mongoose.connect(requireEnv('MONGODB_URI'));
    const user = await User.findOneAndUpdate({ email: email.toLowerCase(), isDeleted: false }, { role: 'admin' });
    if (!user) throw new Error('No active account has this email');

    await invalidateUserCache(user.id);
    console.info(`${user.email} is now an admin`);
}

promoteAdmin(process.argv[2])
    .catch(error => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await closeRedis();
        await mongoose.disconnect();
    });
