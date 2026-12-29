import Stripe from 'stripe';
import PlatformSettingsModel from '../../model/platform-settings.model';
import UserModel from '../../model/user.model';
import CartModel from '../../model/cart.model';
import ArtworkModel from '../../model/artwork.model';
import LicenseModel from '../../model/license.model';
import PaymentModel from '../../model/payment.model';
import { IPayment } from '../../interface/payment.interface';
import { UpdatePlatformSettingsRequest } from '../../interface/platform-settings.interface';

if (!process.env.STRIPE_API_SECRET) {
    throw new Error('STRIPE_API_SECRET is not set in environment variables');
}

// Initialize Stripe with secret key
export const stripe = new Stripe(process.env.STRIPE_API_SECRET, {
    typescript: true,
});

export interface CartItemForPayment {
    artworkId: string;
    licenseId?: string;
    artistId: string;
    unitPrice: number;
    quantity: number;
    currency: string;
}

export interface PaymentIntentMetadata {
    cartId: string;
    buyerId: string;
    itemCount: string; // Stripe metadata only accepts strings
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
 * Get platform settings or create default if not exists
 */
export async function getPlatformSettings() {
    let settings = await PlatformSettingsModel.findOne();

    if (!settings) {
        // Create default settings (no platform fees until configured by admin)
        settings = new PlatformSettingsModel({
            platformFee: {
                percentage: 0, // No fee by default - admin must configure
                minimumFee: 0, // No minimum fee by default
                currency: 'USD'
            },
            payout: {
                schedule: 'monthly',
                minimumPayoutAmount: 1000, // $10.00
                currency: 'USD',
                processingDays: 3,
                autoProcess: false
            },
            refund: {
                policy: 'full_refund',
                timeLimitDays: 30,
                processingDays: 5
            },
            supportedCurrencies: ['USD'],
            defaultCurrency: 'USD',
            tax: {
                enabled: false,
                collectTax: false
            },
            stripeConnect: {
                enabled: true,
                mode: 'express',
                onboardingRequired: true
            },
            payment: {
                holdPeriod: 0,
                autoAssignLicense: true,
                requireEmailConfirmation: false
            }
        });
        await settings.save();
    } else {
        // Auto-fix: If platform fee is still at old default (15%), reset to 0
        // This handles existing databases that were created with the old default
        if (settings.platformFee.percentage === 15 && settings.platformFee.minimumFee === 50) {
            settings.platformFee.percentage = 0;
            settings.platformFee.minimumFee = 0;
            await settings.save();
        }
    }

    return settings;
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

/**
 * Calculate payment breakdown including platform fees
 * Note: Input prices are in dollars, output is in cents for Stripe
 */
export async function calculatePaymentBreakdown(
    items: CartItemForPayment[]
): Promise<PaymentCalculation> {
    const settings = await getPlatformSettings();
    const feePercentage = settings.platformFee.percentage / 100;
    const minimumFee = settings.platformFee.minimumFee; // Already in cents
    const currency = settings.defaultCurrency;

    let subtotal = 0; // in cents
    const breakdown: PaymentCalculation['breakdown'] = [];

    // Calculate per-item breakdown
    for (const item of items) {
        // Convert unit price from dollars to cents
        const unitPriceInCents = convertToCents(item.unitPrice);
        const itemTotal = unitPriceInCents * item.quantity;
        subtotal += itemTotal;

        // Calculate platform fee for this item (in cents)
        const itemPlatformFee = Math.max(
            Math.round(itemTotal * feePercentage),
            minimumFee
        );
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

/**
 * Create Stripe Payment Intent for cart checkout
 */
export async function createPaymentIntent(
    buyerId: string,
    cartId: string,
    items: CartItemForPayment[],
    metadata?: Record<string, string>
): Promise<Stripe.PaymentIntent> {
    const settings = await getPlatformSettings();
    const calculation = await calculatePaymentBreakdown(items);

    // Validate minimum charge amount
    const currencyLower = calculation.currency.toLowerCase();
    const minimumCharge = STRIPE_MINIMUM_CHARGES[currencyLower];
    
    if (minimumCharge && calculation.total < minimumCharge) {
        const minimumChargeDollars = convertToDollars(minimumCharge);
        throw new Error(
            `The total amount (${convertToDollars(calculation.total).toFixed(2)} ${calculation.currency}) is below the minimum charge of ${minimumChargeDollars.toFixed(2)} ${calculation.currency}. Please add more items to your cart.`
        );
    }

    // Prepare metadata
    const paymentMetadata: PaymentIntentMetadata & Record<string, string> = {
        cartId,
        buyerId,
        itemCount: items.length.toString(),
        ...metadata
    };

    // Create payment intent
    const paymentIntent = await stripe.paymentIntents.create({
        amount: calculation.total, // Already in cents
        currency: currencyLower,
        metadata: paymentMetadata as any,
        description: `Purchase of ${items.length} artwork license(s)`,
        automatic_payment_methods: {
            enabled: true
        },
        // If using Stripe Connect, we'll handle splits in webhook
        // For now, we'll collect full amount and handle splits manually
    });

    return paymentIntent;
}

/**
 * Confirm payment and create payment records
 */
export async function confirmPayment(
    paymentIntentId: string,
    buyerId: string
): Promise<{
    payment: IPayment;
    payments: IPayment[];
}> {
    // Retrieve payment intent from Stripe
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (paymentIntent.status !== 'succeeded') {
        throw new Error(`Payment not succeeded. Status: ${paymentIntent.status}`);
    }

    // Check if this is a direct purchase (not from cart)
    const isDirectPurchase = paymentIntent.metadata.isDirectPurchase === 'true';
    let items: CartItemForPayment[] = [];
    let calculation: PaymentCalculation;

    if (isDirectPurchase) {
        // Direct purchase - get items from payment intent metadata
        const artworkId = paymentIntent.metadata.artworkId;
        const licenseIdsStr = paymentIntent.metadata.licenseIds || '';
        const licenseIds = licenseIdsStr ? licenseIdsStr.split(',').filter(Boolean) : [];

        if (!artworkId) {
            throw new Error('Artwork ID not found in payment intent metadata');
        }

        // Get artwork
        const artwork = await ArtworkModel.findById(artworkId)
            .populate('license')
            .lean();

        if (!artwork) {
            throw new Error('Artwork not found');
        }

        // Build items from metadata
        if (licenseIds.length > 0) {
            for (const licenseId of licenseIds) {
                const license = await LicenseModel.findById(licenseId).lean();
                if (!license || license.status !== 'active') {
                    throw new Error(`License ${licenseId} not found or inactive`);
                }
                items.push({
                    artworkId: String(artwork._id),
                    licenseId: String(license._id),
                    artistId: String(artwork.artistId),
                    unitPrice: license.price,
                    quantity: 1,
                    currency: license.currency
                });
            }
        } else {
            // No license - use artwork base price
            const basePrice = (artwork as any).licenseOptions?.price || 0;
            const currency = (artwork as any).licenseOptions?.currency || 'USD';
            items.push({
                artworkId: String(artwork._id),
                artistId: String(artwork.artistId),
                unitPrice: basePrice,
                quantity: 1,
                currency: currency
            });
        }

        calculation = await calculatePaymentBreakdown(items);
    } else {
        // Cart-based purchase
        const cartId = paymentIntent.metadata.cartId;
        const cart = await CartModel.findById(cartId).populate('items.artworkId items.licenseId');

        if (!cart) {
            throw new Error('Cart not found');
        }

        if (String(cart.buyerId) !== buyerId) {
            throw new Error('Cart does not belong to buyer');
        }

        // Calculate breakdown
        items = cart.items.map((item: any) => ({
            artworkId: String(item.artworkId._id || item.artworkId),
            licenseId: item.licenseId ? String(item.licenseId._id || item.licenseId) : undefined,
            artistId: String(item.artistId),
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            currency: item.currency
        }));

        calculation = await calculatePaymentBreakdown(items);
    }

    // Check if payment records already exist for this payment intent (prevent duplicates)
    const existingPayments = await PaymentModel.find({
        providerPaymentId: paymentIntentId,
        buyerId: new (require('mongoose')).Types.ObjectId(buyerId)
    });

    // If payments already exist, return them instead of creating duplicates
    if (existingPayments.length > 0) {
        return {
            payment: existingPayments[0].toObject() as IPayment,
            payments: existingPayments.map(p => p.toObject() as IPayment)
        };
    }

    // Create payment records (one per item)
    const payments: IPayment[] = [];

    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const breakdown = calculation.breakdown[i];

        // Additional check: ensure we don't create duplicate for this specific item
        const existingPayment = await PaymentModel.findOne({
            providerPaymentId: paymentIntentId,
            buyerId: new (require('mongoose')).Types.ObjectId(buyerId),
            artworkId: new (require('mongoose')).Types.ObjectId(item.artworkId),
            referenceId: item.licenseId 
                ? new (require('mongoose')).Types.ObjectId(item.licenseId)
                : { $exists: false }
        });

        if (existingPayment) {
            // Payment record already exists for this item, skip creation
            payments.push(existingPayment.toObject() as IPayment);
            continue;
        }

        const payment = new PaymentModel({
            buyerId: new (require('mongoose')).Types.ObjectId(buyerId),
            artistId: new (require('mongoose')).Types.ObjectId(item.artistId),
            artworkId: new (require('mongoose')).Types.ObjectId(item.artworkId),
            type: item.licenseId ? 'license' : 'print',
            referenceId: item.licenseId
                ? new (require('mongoose')).Types.ObjectId(item.licenseId)
                : new (require('mongoose')).Types.ObjectId(), // For print orders, create separate model
            provider: 'Stripe',
            providerPaymentId: paymentIntentId,
            amount: breakdown.itemPrice,
            currency: calculation.currency,
            status: 'completed'
        });

        await payment.save();
        payments.push(payment.toObject() as IPayment);
    }

    return {
        payment: payments[0],
        payments
    };
}

/**
 * Verify webhook signature
 */
export function verifyWebhookSignature(
    payload: string | Buffer,
    signature: string,
    secret: string
): Stripe.Event {
    return stripe.webhooks.constructEvent(payload, signature, secret);
}

/**
 * Handle Stripe webhook events
 */
export async function handleWebhookEvent(event: Stripe.Event): Promise<void> {
    switch (event.type) {
        case 'payment_intent.succeeded':
            await handlePaymentSucceeded(event.data.object as Stripe.PaymentIntent);
            break;
        case 'payment_intent.payment_failed':
            await handlePaymentFailed(event.data.object as Stripe.PaymentIntent);
            break;
        case 'charge.refunded':
            await handleRefund(event.data.object as Stripe.Charge);
            break;
        default:
            console.log(`Unhandled event type: ${event.type}`);
    }
}

async function handlePaymentSucceeded(paymentIntent: Stripe.PaymentIntent) {
    // Update payment records
    await PaymentModel.updateMany(
        { providerPaymentId: paymentIntent.id },
        { status: 'completed' }
    );

    // Additional processing will be done in the confirmPayment flow
    // This webhook is mainly for redundancy and async updates
}

async function handlePaymentFailed(paymentIntent: Stripe.PaymentIntent) {
    await PaymentModel.updateMany(
        { providerPaymentId: paymentIntent.id },
        { status: 'failed' }
    );
}

async function handleRefund(charge: Stripe.Charge) {
    // Find payment by charge ID
    const payment = await PaymentModel.findOne({
        providerPaymentId: charge.payment_intent as string
    });

    if (payment) {
        payment.status = 'refunded';
        await payment.save();
    }
}

/**
 * Create Stripe Connect account link for artist onboarding
 */
export async function createConnectAccountLink(
    accountId: string,
    refreshUrl: string,
    returnUrl: string
): Promise<Stripe.AccountLink> {
    return await stripe.accountLinks.create({
        account: accountId,
        refresh_url: refreshUrl,
        return_url: returnUrl,
        type: 'account_onboarding'
    });
}

/**
 * Create or retrieve Stripe Connect account for artist
 */
export async function getOrCreateConnectAccount(artistId: string): Promise<Stripe.Account> {
    const user = await UserModel.findById(artistId);

    if (!user || user.role !== 'artist') {
        throw new Error('User is not an artist');
    }

    const settings = await getPlatformSettings();

    if (!settings.stripeConnect.enabled) {
        throw new Error('Stripe Connect is not enabled');
    }

    // Check if artist already has a connected account
    if (user.payoutDetails?.stripeAccountId) {
        try {
            const account = await stripe.accounts.retrieve(user.payoutDetails.stripeAccountId);
            return account;
        } catch (error) {
            // Account might be deleted, create new one
            console.error('Error retrieving connect account:', error);
        }
    }

    // Create new connected account
    const account = await stripe.accounts.create({
        type: settings.stripeConnect.mode === 'express' ? 'express' : 'standard',
        country: 'US', // Default, should be configurable
        email: user.email,
        capabilities: {
            card_payments: { requested: true },
            transfers: { requested: true }
        },
        metadata: {
            userId: artistId,
            username: user.username
        }
    });

    // Save account ID to user
    if (!user.payoutDetails) {
        user.payoutDetails = {};
    }
    user.payoutDetails.stripeAccountId = account.id;
    await user.save();

    return account;
}

