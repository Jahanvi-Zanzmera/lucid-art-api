import './helpers/env';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { isAllowedOrigin } from '../src/middleware/security';
import { toPublicAsset } from '../src/service/artwork/publicAssets';
import { toPublicDocument } from '../src/service/luci/knowledgeBase';
import { selectPurchasedAssets } from '../src/service/order/purchasedAssets.service';
import { escapeHtml } from '../src/utils/html';
import { parseArrayField } from '../src/utils/parseArrayField';
import { assertPublicUrl, downloadPublicUrl, isBlockedAddress } from '../src/utils/safeDownload';
import { startApi, TestApi } from './helpers/server';

describe('HTTP hardening', () => {
    let api: TestApi;
    before(async () => { api = await startApi(); });
    after(() => api.close());

    test('sends security headers and does not name the framework', async () => {
        const { headers } = await api.request('GET', '/');
        assert.equal(headers.get('x-content-type-options'), 'nosniff');
        assert.equal(headers.get('x-frame-options'), 'DENY');
        assert.ok(headers.get('content-security-policy'));
        assert.equal(headers.get('x-powered-by'), null);
    });

    test('only allowed origins get CORS headers', async () => {
        const allowed = await api.request('GET', '/', { headers: { Origin: 'https://lucid-ai-phi.vercel.app' } });
        assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://lucid-ai-phi.vercel.app');
        const denied = await api.request('GET', '/', { headers: { Origin: 'https://evil.vercel.app' } });
        assert.equal(denied.headers.get('access-control-allow-origin'), null);
    });

    test('limits repeated sign-in failures', async () => {
        const statuses = [];
        for (let i = 0; i < 25; i++) {
            statuses.push((await api.request('POST', '/api/auth/sign-in', { body: {} })).status);
        }
        assert.equal(statuses[0], 400);
        assert.equal(statuses[24], 429);
    });

    test('protected routes reject anonymous and forged tokens', async () => {
        for (const [method, path] of [['GET', '/api/admin/users'], ['GET', '/api/buyer/cart'], ['POST', '/api/artist/artworks'],
            ['GET', '/api/user/me'], ['GET', '/api/admin/payments'], ['POST', '/api/common/upload/presigned-url']]) {
            assert.equal((await api.request(method, path)).status, 401, path);
            assert.equal((await api.request(method, path, { token: 'eyJhbGciOiJub25lIn0.e30.' })).status, 403, path);
        }
    });

    test('unknown routes answer without internals', async () => {
        const result = await api.request('GET', '/api/does-not-exist');
        assert.equal(result.status, 404);
        assert.equal(result.body.success, false);
        assert.ok(!('stack' in result.body));
    });
});

test('preview deployments need the configured suffix', () => {
    assert.equal(isAllowedOrigin('https://app-my-team.vercel.app'), false);
    process.env.VERCEL_PREVIEW_SUFFIX = '-my-team.vercel.app';
    assert.equal(isAllowedOrigin('https://app-my-team.vercel.app'), true);
    assert.equal(isAllowedOrigin('https://app-other-team.vercel.app'), false);
    delete process.env.VERCEL_PREVIEW_SUFFIX;
});

test('downloads never reach internal addresses', async () => {
    for (const address of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.0.1', '::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1']) {
        assert.equal(isBlockedAddress(address), true, address);
    }
    assert.equal(isBlockedAddress('93.184.216.34'), false);
    for (const url of ['http://169.254.169.254/latest', 'http://[::ffff:127.0.0.1]/', 'http://2130706433/', 'file:///etc/passwd']) {
        assert.throws(() => assertPublicUrl(url), url);
    }
    await assert.rejects(downloadPublicUrl('http://localhost:1/', { maxBytes: 10, timeoutMs: 1000 }), /disallowed address/);
});

test('public assets expose only the watermarked file', () => {
    const asset = toPublicAsset({ key: 'k', url: 'original', watermarkedKey: 'w', watermarkedUrl: 'marked' });
    assert.equal(asset.url, 'marked');
    assert.ok(!('key' in asset));
    assert.equal(toPublicAsset({ key: 'k', url: 'original', watermarkedKey: 'w' }).url, null);
});

test('only public documents and fields reach the assistant', () => {
    assert.equal(toPublicDocument('artworks', { status: 'draft', title: 'x' }), null);
    assert.equal(toPublicDocument('payments', { amount: 1 }), null);
    assert.equal(toPublicDocument('users', { role: 'buyer', email: 'a@b.c' }), null);
    const artist = toPublicDocument('users', { role: 'artist', username: 'zoe', email: 'a@b.c', secretId: '1' });
    assert.deepEqual(Object.keys(artist!).sort(), ['_id', 'role', 'username']);
});

test('a license covers the chosen asset, or all when none was chosen', () => {
    const assets = [{ key: 'a' }, { key: 'b' }] as never[];
    assert.deepEqual(selectPurchasedAssets(assets, 0), [assets[0]]);
    assert.deepEqual(selectPurchasedAssets(assets, 1), [assets[1]]);
    assert.deepEqual(selectPurchasedAssets(assets, undefined), assets);
});

test('form helpers handle hostile input', () => {
    assert.equal(escapeHtml('<b>"x"&\'</b>').includes('<'), false);
    assert.deepEqual(parseArrayField('["a","b"]'), ['a', 'b']);
    assert.deepEqual(parseArrayField('{"$ne":1}'), []);
    assert.deepEqual(parseArrayField('not json'), []);
});
