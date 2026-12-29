import { Request, Response } from 'express';
import CartModel from '../../../model/cart.model';
import ArtworkModel from '../../../model/artwork.model';
import { createPaymentIntent, calculatePaymentBreakdown } from '../../../service/payment/stripe.service';
import { renameIdDeep } from '../../../service/renameId';

/**
 * Controller for creating checkout intent from cart items.
 * NOTE: This endpoint is ONLY for cart-based checkout.
 * For direct artwork purchases (without adding to cart), use createDirectCheckoutIntentController instead.
 */
export const createCheckoutIntentController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        console.log("authUser", authUser);
        const buyerId = authUser._id;

        // Get buyer's cart (required for cart-based checkout)
        const cart = await CartModel.findOne({ buyerId })
            .populate('items.artworkId', 'title status artistId')
            .populate('items.licenseId', 'price currency licenseType status');

        if (!cart) {
            return res.status(400).json({
                success: false,
                message: 'Cart not found. Please add items to your cart before checkout, or use direct checkout if purchasing a single artwork.',
                data: null
            });
        }

        if (!cart.items || cart.items.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Your cart is empty. Please add items to your cart before checkout.',
                data: null
            });
        }

        // Validate cart items
        for (const item of cart.items) {
            const artwork = item.artworkId as any;

            console.log("artwork ===", artwork);
            // Check artwork exists and is published
            if (!artwork) {
                return res.status(400).json({
                    success: false,
                    message: 'One or more artworks in your cart are no longer available. Please remove them and try again.',
                    data: null
                });
            }

            if (artwork.status !== 'published') {
                return res.status(400).json({
                    success: false,
                    message: `Artwork "${artwork.title || 'Unknown'}" is not available for purchase`,
                    data: null
                });
            }

            // If license is specified, validate it
            if (item.licenseId) {
                const license = item.licenseId as any;
                if (!license || license.status !== 'active') {
                    return res.status(400).json({
                        success: false,
                        message: 'Selected license is not available',
                        data: null
                    });
                }
            }
        }

        // Prepare items for payment calculation
        const itemsForPayment = cart.items.map((item: any) => ({
            artworkId: String(item.artworkId._id || item.artworkId),
            licenseId: item.licenseId ? String(item.licenseId._id || item.licenseId) : undefined,
            artistId: String(item.artistId),
            unitPrice: item.unitPrice,
            quantity: item.quantity,
            currency: item.currency
        }));

        // Calculate payment breakdown
        const calculation = await calculatePaymentBreakdown(itemsForPayment);

        // Create payment intent
        const paymentIntent = await createPaymentIntent(
            String(buyerId),
            String(cart._id),
            itemsForPayment,
            {
                cartTotal: calculation.total.toString(),
                platformFee: calculation.platformFee.toString()
            }
        );

        return res.status(200).json({
            success: true,
            message: 'Payment intent created successfully',
            data: {
                clientSecret: paymentIntent.client_secret,
                paymentIntentId: paymentIntent.id,
                amount: calculation.total,
                currency: calculation.currency,
                cartId: String(cart._id),
                breakdown: {
                    subtotal: calculation.subtotal,
                    platformFee: calculation.platformFee,
                    total: calculation.total
                }
            }
        });
    } catch (error: any) {
        console.error('Error creating checkout intent:', error);

        // Check if it's a validation error (minimum charge, etc.)
        const isValidationError = error.message?.includes('minimum charge') ||
            error.message?.includes('below the minimum');

        return res.status(isValidationError ? 400 : 500).json({
            success: false,
            message: error.message || 'Failed to create checkout intent',
            data: null
        });
    }
};

