import './helpers/env';
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import PlatformSettingsModel from '../src/model/platform-settings.model';
import { calculatePaymentBreakdown, convertToCents, convertToDollars } from '../src/service/payment/pricing.service';

const useFees = (percentage: number, minimumFee: number) =>
    mock.method(PlatformSettingsModel, 'findOne', async () => ({
        platformFee: { percentage, minimumFee },
        defaultCurrency: 'USD',
        save: async () => undefined,
    }) as never);

const item = (unitPrice: number, quantity = 1) => ({
    artworkId: 'art', artistId: 'artist', unitPrice, quantity, currency: 'USD',
});

test('charges the buyer the subtotal and deducts the fee from the artist', async () => {
    useFees(10, 0);
    const result = await calculatePaymentBreakdown([item(19.99, 2), item(5)]);
    assert.equal(result.subtotal, 4498);
    assert.equal(result.total, 4498);
    assert.equal(result.platformFee, 450);
    assert.equal(result.artistAmount, 4048);
    assert.deepEqual(result.breakdown.map(b => b.platformFee), [400, 50]);
});

test('applies the minimum fee per item', async () => {
    useFees(1, 30);
    const result = await calculatePaymentBreakdown([item(1), item(1)]);
    assert.equal(result.platformFee, 60);
});

test('converts between dollars and cents without float drift', () => {
    assert.equal(convertToCents(0.29), 29);
    assert.equal(convertToCents(1.005 * 100), 10050);
    assert.equal(convertToDollars(1234), 12.34);
});
