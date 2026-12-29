import '../helpers/env';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { connectTestDatabase, disconnectTestDatabase, skipWithoutDatabase } from '../helpers/database';
import { startApi, TestApi } from '../helpers/server';

describe('API docs', { skip: skipWithoutDatabase }, () => {
    let api: TestApi;
    before(async () => {
        await connectTestDatabase('docs');
        api = await startApi();
    });
    after(async () => {
        await api.close();
        await disconnectTestDatabase();
    });

    test('every documented endpoint exists', async () => {
        const { body: specification } = await api.request('GET', '/swagger.json');
        const missing: string[] = [];
        for (const [path, operations] of Object.entries<object>(specification.paths)) {
            for (const method of Object.keys(operations)) {
                const url = path.replace(/\{[^}]+\}/g, '64b000000000000000000001');
                const { status, body } = await api.request(method.toUpperCase(), url);
                if (status === 404 && String(body.message).startsWith('Route ')) missing.push(`${method} ${path}`);
            }
        }
        assert.ok(Object.keys(specification.paths).length > 50);
        assert.deepEqual(missing, []);
    });
});
