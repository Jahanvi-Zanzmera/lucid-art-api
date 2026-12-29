import '../helpers/env';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import mongoose from 'mongoose';
import ArtworkModel from '../../src/model/artwork.model';
import LicenseAssignmentModel from '../../src/model/license-assignment.model';
import ReportModel from '../../src/model/report.model';
import { MongoDBQueryEngine } from '../../src/service/luci/chat/query.engine';
import { SessionManager } from '../../src/service/luci/chat/session.manager';
import type { IntentResult } from '../../src/service/luci/chat/types';
import { connectTestDatabase, createAccount, createArtwork, createLicense, disconnectTestDatabase, skipWithoutDatabase } from '../helpers/database';
import { startApi, TestApi } from '../helpers/server';

describe('business rules', { skip: skipWithoutDatabase }, () => {
    let api: TestApi;
    let admin: Awaited<ReturnType<typeof createAccount>>;
    let quietArtist: typeof admin;
    let popularArtist: typeof admin;
    let buyer: typeof admin;

    before(async () => {
        await connectTestDatabase('business');
        api = await startApi();
        admin = await createAccount('admin');
        quietArtist = await createAccount('artist', { username: 'aaron' });
        popularArtist = await createAccount('artist', { username: 'zoe' });
        buyer = await createAccount('buyer');
        await createArtwork(quietArtist.id, { title: 'Quiet', viewsCount: 100, savesCount: 0 });
        await createArtwork(popularArtist.id, { title: 'Loud', viewsCount: 10, savesCount: 4 });
    });
    after(async () => {
        await api.close();
        await disconnectTestDatabase();
    });

    test('popular artists are ordered by engagement', async () => {
        await createAccount('artist', { username: 'unseen' });
        const result = await api.request('GET', '/api/public/artists?popular=true&sortBy=popularity');
        assert.equal(result.status, 200, JSON.stringify(result.body));
        assert.deepEqual(result.body.data.items.map((artist: any) => artist.username), ['zoe', 'aaron']);
        assert.equal(result.body.data.total, 2);
        assert.equal(result.body.data.items[0].featuredImageUrl, 'http://127.0.0.1:9/watermarked.jpg');
        const byName = await api.request('GET', '/api/public/artists?sortBy=username&sortOrder=asc&limit=2');
        assert.deepEqual(byName.body.data.items.map((artist: any) => artist.username), ['aaron', 'unseen']);
    });

    test('artwork details include similar and same-artist artworks, and count the view', async () => {
        const main = await createArtwork(quietArtist.id, { title: 'Main', categories: ['nature'], tags: [] });
        await createArtwork(popularArtist.id, { title: 'Unrelated', categories: ['cars'], tags: ['fast'] });
        const result = await api.request('GET', `/api/common/artworks/${main.id}`);
        const { artwork, similarArtworks, artistArtworks } = result.body.data;
        assert.equal(artwork.id, main.id);
        assert.equal(artwork.artist.username, 'aaron');
        assert.deepEqual(similarArtworks.map((item: any) => item.title), ['Quiet', 'Loud']);
        assert.deepEqual(artistArtworks.map((item: any) => item.title), ['Quiet']);
        await new Promise(resolve => setTimeout(resolve, 200)); // The view is counted in the background
        assert.equal((await ArtworkModel.findById(main.id))!.viewsCount, 1);
    });

    test('dashboards answer for every role', async () => {
        for (const [token, section] of [[admin.token, 'users'], [quietArtist.token, 'sales'], [buyer.token, 'purchases']]) {
            const result = await api.request('GET', '/api/common/statistics', { token });
            assert.equal(result.status, 200);
            assert.ok(section in result.body.data, section);
        }
        const analytics = await api.request('GET', '/api/admin/analytics?period=7d&limit=5', { token: admin.token });
        assert.equal(analytics.status, 200, JSON.stringify(analytics.body));
        assert.equal(analytics.body.data.topArtworks[0].title, 'Quiet');
        assert.ok(analytics.body.data.overview.totalUsers >= 4);
        const activity = await api.request('GET', '/api/admin/activity/recent?limit=3', { token: admin.token });
        assert.equal(activity.status, 200);
        assert.equal(activity.body.data.length, 3);
    });

    test('a manual license inherits its configuration and cannot be issued twice', async () => {
        const config = await createLicense(admin.id, {
            licenseType: 'commercial', isReusable: true, durationYears: 2, usageRights: ['web'], commercialUseAllowed: true,
        });
        const artwork = await ArtworkModel.findOne({ title: 'Quiet' });
        const body = {
            artworkId: String(artwork!._id), buyerId: buyer.id, artistId: quietArtist.id,
            licenseType: 'commercial', price: 50, currency: 'USD', licenseConfigId: config.id,
        };
        const created = await api.request('POST', '/api/admin/license-assignments', { token: admin.token, body });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        const assignment = await LicenseAssignmentModel.findOne({ buyerId: buyer.id }).populate<{ licenseId: any }>('licenseId');
        assert.deepEqual([...assignment!.licenseId.usageRights], ['web']);
        assert.equal(assignment!.licenseId.commercialUseAllowed, true);
        assert.equal(assignment!.licenseId.isPerpetual, false);
        assert.equal((await api.request('POST', '/api/admin/license-assignments', { token: admin.token, body })).status, 409);

        const statistics = await api.request('GET', '/api/admin/license-assignments/stats', { token: admin.token });
        assert.equal(statistics.body.data.activeAssignments, 1);
        const configurations = await api.request('GET', '/api/admin/license-configs/stats', { token: admin.token });
        assert.equal(configurations.body.data.commercialConfigurations, 1);
    });

    test('a bulk status change without its required reason changes nothing', async () => {
        const artwork = await ArtworkModel.findOne({ title: 'Loud' });
        const body = { artworkIds: [String(artwork!._id)], action: 'remove' };
        const result = await api.request('POST', '/api/admin/artworks/bulk-update', { token: admin.token, body });
        assert.equal(result.status, 400, JSON.stringify(result.body));
        assert.equal((await ArtworkModel.findById(artwork!._id))!.status, 'published');
    });

    test('the review queue holds drafts, flagged and reported artworks', async () => {
        const reported = await ArtworkModel.findOne({ title: 'Loud' });
        await createArtwork(quietArtist.id, { title: 'Flagged', status: 'flagged' });
        await ReportModel.create({ artworkId: reported!._id, reporterId: buyer.id, artistId: popularArtist.id, reason: 'copyright', status: 'pending' });
        const titles = async (type: string) => {
            const { status, body } = await api.request('GET', `/api/admin/artworks/review-queue?type=${type}`, { token: admin.token });
            assert.equal(status, 200, JSON.stringify(body));
            return body.data.items.map((item: any) => `${item.title} ${item.pendingReportCount}`).sort();
        };
        assert.deepEqual(await titles('flagged'), ['Flagged 0']);
        assert.deepEqual(await titles('reported'), ['Loud 1']);
        assert.deepEqual(await titles('all'), ['Flagged 0', 'Loud 1']);
    });

    test('the assistant only lists public collections and hides unpublished work', async () => {
        await createArtwork(popularArtist.id, { title: 'Hidden draft', status: 'draft' });
        const ask = async (userId: string, entities: Record<string, unknown>) => {
            const intent = { intent: 'data_query', confidence: 1, entities } as IntentResult;
            return MongoDBQueryEngine.executeQuery(intent, await SessionManager.getSession(userId));
        };
        for (const collection of ['users', 'usersecrets', 'payments', 'carts']) {
            assert.deepEqual((await ask('guest', { collection })).data, [], collection);
        }
        const listed = await ask('guest', { collection: 'artworks', limit: 20 });
        assert.ok(listed.count > 0);
        assert.ok(!JSON.stringify(listed.data).includes('Hidden draft'));
        assert.equal((await ask('guest', { collection: 'artworks', status: 'draft' })).count, 0);
        assert.equal((await ask(quietArtist.id, { collection: 'artworks', status: 'draft' })).count, 0);
        assert.equal((await ask(popularArtist.id, { collection: 'artworks', status: 'draft' })).count, 1);
        assert.equal((await ask('guest', { collection: 'artworks', status: { $ne: null } })).data.some((d: any) => d.status !== 'published'), false);
    });

    test('health reports the database', async () => {
        assert.equal((await api.request('GET', '/api/health')).body.database, 'connected');
        assert.equal(mongoose.connection.readyState, 1);
    });
});
