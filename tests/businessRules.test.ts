import './helpers/env';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateCartTotals } from '../src/service/cart/cartTotals';
import { toPublicDocument } from '../src/service/luci/knowledgeBase';
import { selectPurchasedAssets } from '../src/service/order/purchasedAssets.service';

test('cart totals multiply quantities and never go below zero', () => {
    const items = [{ quantity: 2, unitPrice: 10 }, { quantity: 1, unitPrice: 5 }];
    assert.deepEqual(calculateCartTotals(items, 5), { subtotal: 25, total: 20 });
    assert.deepEqual(calculateCartTotals(items, 100), { subtotal: 25, total: 0 });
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
