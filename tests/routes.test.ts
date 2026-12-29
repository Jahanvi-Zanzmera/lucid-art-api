import './helpers/env';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import type { Router } from 'express';

const ROUTES = path.join(__dirname, '../src/routes');

const toPattern = (route: string) => new RegExp(`^${route.replace(/:[^/]+/g, '[^/]+')}$`);

test('no route is hidden by an earlier route with a parameter', async () => {
    const hidden: string[] = [];
    for (const file of readdirSync(ROUTES).filter(name => name.endsWith('.routes.ts'))) {
        const module = await import(path.join(ROUTES, file));
        const router: Router = module.default;
        const seen: { method: string; route: string }[] = [];
        for (const { route } of router.stack) {
            if (!route) continue;
            const { methods } = route as unknown as { methods: Record<string, boolean> };
            for (const method of Object.keys(methods)) {
                for (const current of [route.path as string | string[]].flat()) {
                    const earlier = seen.find(other =>
                        other.method === method && other.route !== current && toPattern(other.route).test(current));
                    if (earlier) hidden.push(`${file}: ${method} ${current} is hidden by ${earlier.route}`);
                    seen.push({ method, route: current });
                }
            }
        }
        assert.ok(seen.length > 0, file);
    }
    assert.deepEqual(hidden, []);
});
