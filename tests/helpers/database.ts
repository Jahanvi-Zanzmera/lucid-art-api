import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import ArtworkModel from '../../src/model/artwork.model';
import LicenseModel from '../../src/model/license.model';
import UserModel from '../../src/model/user.model';
import UserSecretModel from '../../src/model/userSecret.model';
import { issueTokens } from '../../src/service/auth/token.service';

/** Integration tests need a MongoDB replica set and are skipped without this variable. */
export const TEST_DATABASE_URI = process.env.MONGODB_TEST_URI;
export const skipWithoutDatabase = TEST_DATABASE_URI ? false : 'MONGODB_TEST_URI is not set';
export const PASSWORD = 'Correct-Horse-9';

let counter = 0;

/** Each test file gets its own database, so files can run at the same time. */
export async function connectTestDatabase(name: string): Promise<void> {
    await mongoose.connect(TEST_DATABASE_URI!, { dbName: `lucid_test_${name}` });
    await mongoose.connection.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map(model => model.syncIndexes()));
}

export async function disconnectTestDatabase(): Promise<void> {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
}

export async function createAccount(role: 'buyer' | 'artist' | 'admin', overrides: Record<string, unknown> = {}) {
    counter += 1;
    const userId = new mongoose.Types.ObjectId();
    const secretId = new mongoose.Types.ObjectId();
    const user = await UserModel.create({
        _id: userId, secretId, role, status: 'active', isVerified: true, termsAccepted: true,
        email: `${role}${counter}@example.test`, username: `${role}${counter}`, ...overrides,
    });
    await UserSecretModel.create({ _id: secretId, userId, passwordHash: await bcrypt.hash(PASSWORD, 4) });
    const { accessToken, refreshToken } = issueTokens(userId.toString(), role);
    return { id: userId.toString(), user, token: accessToken, refreshToken };
}

export const createLicense = (createdBy: string, overrides: Record<string, unknown> = {}) =>
    LicenseModel.create({ licenseType: 'personal', name: 'Personal', price: 50, currency: 'USD', status: 'active', createdBy, ...overrides });

export const createArtwork = (artistId: string, overrides: Record<string, unknown> = {}) =>
    ArtworkModel.create({
        artistId, title: 'Sunrise', status: 'published', categories: ['nature'], tags: ['sun'],
        assets: [{
            type: 'image', key: `artworks/${artistId}/original.jpg`, url: 'http://127.0.0.1:9/original.jpg',
            watermarkedKey: 'watermarked/original.jpg', watermarkedUrl: 'http://127.0.0.1:9/watermarked.jpg',
        }],
        ...overrides,
    });
