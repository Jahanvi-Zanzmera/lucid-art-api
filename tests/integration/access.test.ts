import '../helpers/env';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import mongoose from 'mongoose';
import UserModel from '../../src/model/user.model';
import { connectTestDatabase, createAccount, createArtwork, disconnectTestDatabase, PASSWORD, skipWithoutDatabase } from '../helpers/database';
import { startApi, TestApi } from '../helpers/server';

describe('access control', { skip: skipWithoutDatabase }, () => {
    let api: TestApi;
    let admin: Awaited<ReturnType<typeof createAccount>>;
    let artist: typeof admin;
    let buyer: typeof admin;

    before(async () => {
        await connectTestDatabase('access');
        api = await startApi();
        [admin, artist, buyer] = [await createAccount('admin'), await createAccount('artist'), await createAccount('buyer')];
    });
    after(async () => {
        await api.close();
        await disconnectTestDatabase();
    });

    test('raw database routes are for admins and hide account secrets', async () => {
        for (const prefix of ['/api/db', '/api/luci/db']) {
            assert.equal((await api.request('GET', `${prefix}/collections/users`)).status, 401);
            assert.equal((await api.request('GET', `${prefix}/collections/users`, { token: buyer.token })).status, 403);
            assert.equal((await api.request('GET', `${prefix}/collections/usersecrets`, { token: admin.token })).status, 403);
            const users = await api.request('GET', `${prefix}/collections/users`, { token: admin.token });
            assert.equal(users.status, 200);
            assert.equal(users.body.count, 3);
            assert.ok(!JSON.stringify(users.body).includes('secretId'));
            const names = await api.request('GET', `${prefix}/collections`, { token: admin.token });
            assert.ok(!names.body.collections.includes('usersecrets'));
        }
    });

    test('vector database changes are for admins', async () => {
        for (const path of ['/qdrant/init', '/qdrant/recreate', '/qdrant/sync', '/categories/sync', '/categories/recreate']) {
            assert.equal((await api.request('POST', `/api/luci${path}`)).status, 401, path);
            assert.equal((await api.request('POST', `/api/luci${path}`, { token: buyer.token })).status, 403, path);
        }
    });

    test('Luci history belongs to its account, guests keep their own', async () => {
        for (const path of [`/session/${artist.id}`, `/session/${artist.id}/history`, `/threads/${artist.id}`,
            `/history/${artist.id}`, `/behavior/${artist.id}`, `/recommendations/${artist.id}`]) {
            assert.equal((await api.request('GET', `/api/luci${path}`)).status, 401, path);
            assert.equal((await api.request('GET', `/api/luci${path}`, { token: buyer.token })).status, 403, path);
        }
        assert.equal((await api.request('GET', `/api/luci/session/${artist.id}`, { token: artist.token })).status, 200);
        assert.equal((await api.request('GET', `/api/luci/session/${artist.id}/history`, { token: admin.token })).status, 200);
        assert.equal((await api.request('GET', '/api/luci/session/guest_123')).status, 200);
        assert.equal((await api.request('DELETE', '/api/luci/session/guest_123')).status, 200);
    });

    test('nobody can chat or track as another account, or claim the admin role', async () => {
        const asArtist = { userId: artist.id, message: 'hi', type: 'search' };
        assert.equal((await api.request('POST', '/api/luci/chat', { body: asArtist })).status, 401);
        assert.equal((await api.request('POST', '/api/luci/track', { body: asArtist, token: buyer.token })).status, 403);
        assert.equal((await api.request('POST', '/api/luci/chat', { body: { userId: { $ne: null }, message: 'hi' } })).status, 400);
        assert.equal((await api.request('POST', '/api/luci/chat', { body: { userId: 'guest', message: 'hi', role: 'admin' } })).status, 400);
        assert.equal((await api.request('POST', '/api/luci/admin/chat', { body: { message: 'hi' }, token: artist.token })).status, 403);
        assert.equal((await api.request('GET', '/api/luci/admin/chat-users', { token: artist.token })).status, 403);
    });

    test('admins can list chat users', async () => {
        const result = await api.request('GET', '/api/luci/admin/chat-users', { token: admin.token });
        assert.equal(result.status, 200);
        assert.equal(result.body.totalUsers, 0);
    });

    test('visitors cannot create an admin account', async () => {
        const body = { email: 'evil@example.test', username: 'evil', password: PASSWORD, role: 'admin', fullName: 'Evil' };
        assert.equal((await api.request('POST', '/api/auth/sign-up', { body })).status, 400);
        assert.equal(await UserModel.countDocuments({ email: body.email }), 0);
    });

    test('sign-up creates a buyer and never returns secrets', async () => {
        const body = { email: 'new@example.test', username: 'newbuyer', password: PASSWORD, role: 'buyer', fullName: 'New Buyer' };
        const result = await api.request('POST', '/api/auth/sign-up', { body });
        assert.equal(result.status, 201, JSON.stringify(result.body));
        assert.equal(result.body.data.role, 'buyer');
        assert.ok(!('secretId' in result.body.data));
    });

    test('sign-in rejects wrong passwords, operators and suspended accounts', async () => {
        const signIn = (emailOrUsername: unknown, password: unknown) =>
            api.request('POST', '/api/auth/sign-in', { body: { emailOrUsername, password } });
        assert.equal((await signIn(buyer.user.email, PASSWORD)).status, 200);
        assert.equal((await signIn(buyer.user.email, 'nope-nope-1')).status, 401);
        assert.ok([400, 401].includes((await signIn({ $ne: null }, PASSWORD)).status));
        const suspended = await createAccount('buyer', { status: 'suspended' });
        assert.equal((await signIn(suspended.user.email, PASSWORD)).status, 403);
        assert.equal((await api.request('GET', '/api/user/me', { token: suspended.token })).status, 403);
    });

    test('a refresh token is not an access token', async () => {
        assert.equal((await api.request('GET', '/api/user/me', { token: buyer.token })).status, 200);
        assert.equal((await api.request('GET', '/api/user/me', { token: buyer.refreshToken })).status, 403);
    });

    test('changing the password ends existing sessions', async () => {
        const account = await createAccount('buyer');
        // Tokens carry whole seconds, so the change must fall in a later second than the token
        await new Promise(resolve => setTimeout(resolve, 1100));
        const changed = await api.request('POST', '/api/user/change-password', {
            token: account.token,
            body: { oldPassword: PASSWORD, newPassword: 'Another-Horse-7' },
        });
        assert.equal(changed.status, 200, JSON.stringify(changed.body));
        assert.equal((await api.request('GET', '/api/user/me', { token: account.token })).status, 401);
    });

    test('an artist profile can only be changed by its owner', async () => {
        const patch = { bio: 'hacked', userId: artist.id };
        assert.equal((await api.request('PUT', '/api/artist/profile', { body: patch })).status, 401);
        assert.equal((await api.request('PUT', '/api/artist/profile', { body: patch, token: buyer.token })).status, 403);
        assert.notEqual((await UserModel.findById(artist.id))!.bio, 'hacked');
    });

    test('public listings hide drafts, original files, storage keys and emails', async () => {
        const published = await createArtwork(artist.id);
        const draft = await createArtwork(artist.id, { title: 'Secret draft', status: 'draft' });
        for (const path of ['/api/public/artworks', '/api/admin/artworks', `/api/artist/artworks?artistId=${artist.id}`,
            `/api/common/artworks/${published.id}`, '/api/public/artists', `/api/luci/recommendations/guest_1`]) {
            const result = await api.request('GET', path);
            const text = JSON.stringify(result.body);
            assert.equal(result.status, 200, `${path} ${text}`);
            for (const secret of ['Secret draft', 'original.jpg"', artist.user.email]) {
                assert.ok(!text.replaceAll('watermarked/original.jpg', '').includes(secret), `${path} leaks ${secret}`);
            }
        }
        assert.equal((await api.request('GET', `/api/common/artworks/${draft.id}`)).status, 404);
        assert.equal((await api.request('GET', `/api/common/artworks/${draft.id}`, { token: buyer.token })).status, 404);
        assert.equal((await api.request('GET', `/api/common/artworks/${draft.id}`, { token: artist.token })).status, 200);
    });

    test('unexpected errors do not describe the failure', async () => {
        const failing = await api.request('GET', `/api/user/${new mongoose.Types.ObjectId()}`);
        assert.equal(failing.status, 404);
        assert.ok(!JSON.stringify(failing.body).includes('stack'));
    });
});
