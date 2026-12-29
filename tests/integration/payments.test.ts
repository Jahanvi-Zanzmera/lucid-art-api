import '../helpers/env';
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, mock, test } from 'node:test';
import mongoose from 'mongoose';
import CartModel from '../../src/model/cart.model';
import LicenseAssignmentModel from '../../src/model/license-assignment.model';
import PaymentModel from '../../src/model/payment.model';
import { stripe } from '../../src/service/payment/stripe.client';
import { connectTestDatabase, createAccount, createArtwork, createLicense, disconnectTestDatabase, skipWithoutDatabase } from '../helpers/database';
import { startApi, TestApi } from '../helpers/server';

describe('payments', { skip: skipWithoutDatabase }, () => {
    let api: TestApi;
    let buyer: Awaited<ReturnType<typeof createAccount>>;
    let otherBuyer: typeof buyer;
    let artist: typeof buyer;
    let artwork: Awaited<ReturnType<typeof createArtwork>>;
    let license: Awaited<ReturnType<typeof createLicense>>;
    let intent: Record<string, any>;

    before(async () => {
        await connectTestDatabase('payments');
        api = await startApi();
        [buyer, otherBuyer, artist] = [await createAccount('buyer'), await createAccount('buyer'), await createAccount('artist')];
        license = await createLicense(artist.id);
        artwork = await createArtwork(artist.id, { license: [license._id] });
        // Emails and PDFs are best effort and out of scope here
        mock.method(console, 'error', () => undefined);
        mock.method(stripe.paymentIntents, 'create', async (params: Record<string, any>) => {
            intent = { id: 'pi_test', client_secret: 'pi_test_secret', status: 'requires_payment_method', amount_received: 0, ...params };
            return intent;
        });
        mock.method(stripe.paymentIntents, 'retrieve', async () => intent);
    });
    after(async () => {
        await api.close();
        await new Promise(resolve => setTimeout(resolve, 500)); // Background notifications
        await disconnectTestDatabase();
        mock.restoreAll();
    });
    beforeEach(() => Promise.all([
        PaymentModel.deleteMany({}), LicenseAssignmentModel.deleteMany({}), CartModel.deleteMany({}),
    ]));

    const startCheckout = async () => {
        const result = await api.request('POST', '/api/buyer/checkout/create-direct-intent', {
            token: buyer.token, body: { artworkId: artwork.id, licenseIds: [license.id] },
        });
        assert.equal(result.status, 200, JSON.stringify(result.body));
        return result.body.data;
    };
    const confirm = (token = buyer.token) =>
        api.request('POST', '/api/buyer/checkout/confirm', { token, body: { paymentIntentId: 'pi_test' } });
    const pay = (amount: number) => Object.assign(intent, { status: 'succeeded', amount_received: amount });

    test('a direct purchase charges the license price and grants the license once', async () => {
        const checkout = await startCheckout();
        assert.equal(checkout.amount, 5000);
        pay(5000);
        for (const attempt of [1, 2]) {
            const result = await confirm();
            assert.equal(result.status, 200, `${attempt} ${JSON.stringify(result.body)}`);
        }
        assert.equal(await PaymentModel.countDocuments(), 1);
        assert.equal(await LicenseAssignmentModel.countDocuments({ buyerId: buyer.id }), 1);
    });

    test('an unpaid, underpaid or foreign payment grants nothing', async () => {
        await startCheckout();
        assert.equal((await confirm()).status, 400);
        pay(100);
        assert.equal((await confirm()).status, 409);
        pay(5000);
        assert.equal((await confirm(otherBuyer.token)).status, 403);
        assert.equal(await PaymentModel.countDocuments(), 0);
        assert.equal(await LicenseAssignmentModel.countDocuments(), 0);
    });

    test('cart prices come from the license and the cart is emptied after payment', async () => {
        const added = await api.request('POST', '/api/buyer/cart/items', {
            token: buyer.token,
            body: { artworkId: artwork.id, licenseId: license.id, quantity: 1, unitPrice: 0.01, price: 0.01 },
        });
        assert.ok(added.status < 300, JSON.stringify(added.body));
        assert.equal(added.body.data.total, 50);
        const again = await api.request('POST', '/api/buyer/cart/items', {
            token: buyer.token, body: { artworkId: artwork.id, licenseId: license.id, quantity: 20 },
        });
        assert.equal(again.body.data.items.length, 1);
        assert.equal(again.body.data.items[0].quantity, 20);
        const itemPath = `/api/buyer/cart/items/${again.body.data.items[0].id}`;
        const reduced = await api.request('PATCH', itemPath, { token: buyer.token, body: { quantity: 1 } });
        assert.equal(reduced.body.data.total, 50);
        const checkout = await api.request('POST', '/api/buyer/checkout/create-intent', { token: buyer.token, body: {} });
        assert.equal(checkout.status, 200, JSON.stringify(checkout.body));
        assert.equal(checkout.body.data.amount, 5000);
        pay(5000);
        assert.equal((await confirm()).status, 200);
        assert.equal((await CartModel.findOne({ buyerId: buyer.id }))!.items.length, 0);
        assert.equal(await LicenseAssignmentModel.countDocuments({ buyerId: buyer.id }), 1);

        const repeated = await api.request('POST', '/api/buyer/cart/items', {
            token: buyer.token, body: { artworkId: artwork.id, licenseId: license.id },
        });
        assert.equal(repeated.status, 400);
        assert.equal(repeated.body.code, 'ALREADY_PURCHASED');
    });

    test('orders and invoices are only readable by the people involved', async () => {
        await startCheckout();
        pay(5000);
        await confirm();
        const orderId = String((await PaymentModel.findOne())!._id);
        const history = await api.request('GET', '/api/buyer/orders/history', { token: buyer.token });
        assert.equal(history.status, 200);
        assert.equal(history.body.data.orders.length, 1);
        for (const document of ['download', 'invoice']) {
            const path = `/api/buyer/orders/${orderId}/${document}`;
            assert.equal((await api.request('GET', path, { token: otherBuyer.token })).status, 403);
        }
        assert.equal((await api.request('GET', '/api/artist/sales/history', { token: artist.token })).status, 200);
        assert.equal((await api.request('GET', `/api/buyer/orders/${new mongoose.Types.ObjectId()}/invoice`, { token: buyer.token })).status, 404);
    });

    test('webhooks need a valid Stripe signature', async () => {
        const event = { id: 'evt_1', object: 'event', type: 'payment_intent.succeeded', data: { object: intent } };
        const path = '/api/webhooks/stripe';
        const unsigned = await api.request('POST', path, { body: event });
        assert.equal(unsigned.status, 400);
        const forged = await api.request('POST', path, { body: event, headers: { 'stripe-signature': 't=1,v1=abc' } });
        assert.equal(forged.status, 400);

        const signature = stripe.webhooks.generateTestHeaderString({
            payload: JSON.stringify({ ...event, type: 'customer.created' }), secret: process.env.STRIPE_WEBHOOK_SECRET!,
        });
        const signed = await api.request('POST', path, {
            body: { ...event, type: 'customer.created' }, headers: { 'stripe-signature': signature },
        });
        assert.equal(signed.status, 200, JSON.stringify(signed.body));
    });
});
