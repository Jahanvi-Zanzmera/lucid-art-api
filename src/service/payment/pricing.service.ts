import { CustomError } from '../../middleware/errorHandler';
import { getPlatformSettings } from './platformSettings.service';

export interface CartItemForPayment {
    artworkId: string;
    licenseId?: string;
    artistId: string;
    unitPrice: number;
    quantity: number;
    currency: string;
}

export interface PaymentCalculation {
    subtotal: number; // in cents
    platformFee: number; // in cents
    artistAmount: number; // in cents
    total: number; // in cents
    currency: string;
    breakdown: Array<{
        artworkId: string;
        artistId: string;
        itemPrice: number;
        platformFee: number;
        artistAmount: number;
    }>;
}

/**
 * Stripe minimum charge amounts by currency (in cents)
 * Reference: https://stripe.com/docs/currencies#minimum-and-maximum-charge-amounts
 */
const STRIPE_MINIMUM_CHARGES: Record<string, number> = {
    'usd': 50,   // $0.50
    'eur': 50,   // €0.50
    'gbp': 30,   // £0.30
    'cad': 50,   // $0.50 CAD
    'aud': 50,   // $0.50 AUD
};

/**
 * Convert dollar amount to cents (Stripe's smallest currency unit)
 */
export function convertToCents(amountInDollars: number): number {
    return Math.round(amountInDollars * 100);
}

/**
 * Convert cents to dollar amount
 */
export function convertToDollars(amountInCents: number): number {
    return amountInCents / 100;
}

/** Platform fee in cents: a percentage of the amount, but never below the configured minimum. */
function applyPlatformFee(amountInCents: number, fee: { percentage: number; minimumFee: number }): number {
    return Math.max(Math.round(amountInCents * (fee.percentage / 100)), fee.minimumFee);
}

/** Platform fee in cents for a completed payment, using the current settings. */
export async function calculatePlatformFee(amountInCents: number): Promise<number> {
    const settings = await getPlatformSettings();
    return applyPlatformFee(amountInCents, settings.platformFee);
}

/** Throws a client-facing error when Stripe would reject the total as too small. */
export function assertMinimumCharge(calculation: PaymentCalculation): void {
    const { total, currency } = calculation;
    const minimumCharge = STRIPE_MINIMUM_CHARGES[currency.toLowerCase()];
    if (minimumCharge && total < minimumCharge) {
        throw new CustomError(
            `The total amount (${convertToDollars(total).toFixed(2)} ${currency}) is below the minimum charge of ${convertToDollars(minimumCharge).toFixed(2)} ${currency}. Please add more items to your cart.`,
            400
        );
    }
}

/**
 * Calculate payment breakdown including platform fees
 * Note: Input prices are in dollars, output is in cents for Stripe
 */
export async function calculatePaymentBreakdown(
    items: CartItemForPayment[]
): Promise<PaymentCalculation> {
    const settings = await getPlatformSettings();
    const currency = settings.defaultCurrency;

    let subtotal = 0; // in cents
    const breakdown: PaymentCalculation['breakdown'] = [];

    // Calculate per-item breakdown
    for (const item of items) {
        // Convert unit price from dollars to cents
        const unitPriceInCents = convertToCents(item.unitPrice);
        const itemTotal = unitPriceInCents * item.quantity;
        subtotal += itemTotal;

        const itemPlatformFee = applyPlatformFee(itemTotal, settings.platformFee);
        const itemArtistAmount = itemTotal - itemPlatformFee;

        breakdown.push({
            artworkId: item.artworkId,
            artistId: item.artistId,
            itemPrice: itemTotal, // in cents
            platformFee: itemPlatformFee, // in cents
            artistAmount: itemArtistAmount // in cents
        });
    }

    // Calculate totals
    const totalPlatformFee = breakdown.reduce((sum, item) => sum + item.platformFee, 0);
    const totalArtistAmount = breakdown.reduce((sum, item) => sum + item.artistAmount, 0);

    return {
        subtotal, // in cents
        platformFee: totalPlatformFee, // in cents
        artistAmount: totalArtistAmount, // in cents
        total: subtotal, // Total charged to buyer in cents (platform fee is deducted from artist amount)
        currency,
        breakdown
    };
}
