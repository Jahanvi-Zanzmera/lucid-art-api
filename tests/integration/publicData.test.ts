import '../helpers/env';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { connectTestDatabase, createAccount, createArtwork, disconnectTestDatabase, skipWithoutDatabase } from '../helpers/database';
import { startApi, TestApi } from '../helpers/server';

describe('public data', { skip: skipWithoutDatabase }, () => {
    let api: TestApi;
    let admin: Awaited<ReturnType<typeof createAccount>>;
    let artist: typeof admin;
    let buyer: typeof admin;

    before(async () => {
        await connectTestDatabase('public');
        api = await startApi();
        [admin, artist, buyer] = [await createAccount('admin'), await createAccount('artist'), await createAccount('buyer')];
    });
    after(async () => {
        await api.close();
        await disconnectTestDatabase();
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

    test('admins can list chat users', async () => {
        const result = await api.request('GET', '/api/luci/admin/chat-users', { token: admin.token });
        assert.equal(result.status, 200);
        assert.equal(result.body.totalUsers, 0);
    });

    test('accounts and guests can read their own Luci session', async () => {
        assert.equal((await api.request('GET', `/api/luci/session/${artist.id}`, { token: artist.token })).status, 200);
        assert.equal((await api.request('GET', `/api/luci/session/${artist.id}/history`, { token: admin.token })).status, 200);
        assert.equal((await api.request('GET', '/api/luci/session/guest_123')).status, 200);
        assert.equal((await api.request('DELETE', '/api/luci/session/guest_123')).status, 200);
    });
});
