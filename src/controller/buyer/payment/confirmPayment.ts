import { Request, Response } from 'express';
import { confirmPayment, stripe } from '../../../service/payment/stripe.service';
import CartModel from '../../../model/cart.model';
import ArtworkModel from '../../../model/artwork.model';
import LicenseModel from '../../../model/license.model';
import LicenseAssignmentModel from '../../../model/license-assignment.model';
import { getPlatformSettings } from '../../../service/payment/stripe.service';
import { renameIdDeep } from '../../../service/renameId';
import { sendPaymentConfirmationEmail } from '../../../service/email/payment-confirmation';

export const confirmPaymentController = async (req: Request, res: Response) => {
    try {
        const authUser = (req as any).authUser;
        const buyerId = authUser._id;
        const { paymentIntentId } = req.body;

        if (!paymentIntentId) {
            return res.status(400).json({
                success: false,
                message: 'Payment intent ID is required',
                data: null
            });
        }

        console.log('💳 confirmPaymentController called:', {
            paymentIntentId,
            buyerId: String(buyerId)
        });

        // Confirm payment and create payment records
        const { payments } = await confirmPayment(paymentIntentId, String(buyerId));

        // Get platform settings
        const settings = await getPlatformSettings();

        // Get payment intent to check if it's a direct purchase
        // Using shared stripe instance for consistency
        const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

        // Robust check for direct purchase: check metadata flag OR cartId prefix
        const isDirectPurchase =
            paymentIntent.metadata.isDirectPurchase === 'true' ||
            (paymentIntent.metadata.cartId && paymentIntent.metadata.cartId.startsWith('direct_'));

        // If auto-assign license is enabled, assign licenses
        if (settings.payment.autoAssignLicense) {
            if (isDirectPurchase) {
                // Direct purchase - get license and artwork from payment records
                for (const payment of payments) {
                    const artwork = await ArtworkModel.findById(payment.artworkId).lean();
                    const license = payment.referenceId ? await LicenseModel.findById(payment.referenceId).lean() : null;

                    if (artwork && license) {
                        // Create license assignment
                        const selectedAssetIndexValue = paymentIntent.metadata.selectedAssetIndex
                            ? Number(paymentIntent.metadata.selectedAssetIndex)
                            : undefined;


                        const licenseAssignment = new LicenseAssignmentModel({
                            licenseId: payment.referenceId,
                            artworkId: payment.artworkId,
                            buyerId: payment.buyerId,
                            artistId: payment.artistId,
                            assignedBy: payment.buyerId,
                            selectedAssetIndex: selectedAssetIndexValue
                        });

                        await licenseAssignment.save();


                    }
                }
            } else {
                // Cart-based purchase - get cart to access items
                const cart = await CartModel.findOne({ buyerId })
                    .populate('items.artworkId')
                    .populate('items.licenseId');

                if (cart) {
                    // Create a mutable copy of items to track which ones have been processed
                    // This prevents reusing the first found item for multiple payments of the same artwork (different assets)
                    const availableCartItems = [...cart.items];

                    // Assign licenses for each payment
                    for (const payment of payments) {
                        const cartItemIndex = availableCartItems.findIndex((item: any) =>
                            String(item.artworkId._id || item.artworkId) === String(payment.artworkId)
                        );

                        const cartItem = cartItemIndex !== -1 ? availableCartItems[cartItemIndex] : undefined;

                        if (cartItem) {
                            // Remove from available items so it isn't matched again
                            availableCartItems.splice(cartItemIndex, 1);


                            if (cartItem && cartItem.licenseId) {
                                const license = cartItem.licenseId as any;
                                const artwork = cartItem.artworkId as any;

                                // Create license assignment
                                const licenseAssignment = new LicenseAssignmentModel({
                                    licenseId: license._id || license,
                                    artworkId: artwork._id || artwork,
                                    buyerId: payment.buyerId,
                                    artistId: payment.artistId,
                                    assignedBy: payment.buyerId,
                                    selectedAssetIndex: (cartItem as any).selectedAssetIndex
                                });

                                await licenseAssignment.save();
                            }
                        }
                    }
                }
            }
        }

        // Handle cart cleanup after successful payment
        // - Cart-based purchase: Clear the entire cart (all items were purchased)
        // - Direct purchase: Remove only the purchased artwork from cart (if it exists there)
        console.log('🛒 Cart clearing check:', {
            isDirectPurchase,
            buyerId: String(buyerId),
            paymentIntentId
        });

        if (!isDirectPurchase) {
            console.log('🛒 Attempting to clear cart for buyer:', String(buyerId));
            const cart = await CartModel.findOne({ buyerId });
            if (cart) {
                console.log('🛒 Cart found, items before clear:', cart.items.length);
                cart.items.splice(0);
                cart.subtotal = 0;
                cart.discountTotal = 0;
                cart.total = 0;
                await cart.save();
                console.log('✅ Cart cleared successfully');
            } else {
                console.log('⚠️ No cart found for buyer');
            }
        } else {
            // Direct purchase: Remove only the purchased artwork from cart (if it exists)
            console.log('🛒 Direct purchase - checking if purchased item is in cart');
            const cart:any = await CartModel.findOne({ buyerId });

            if (cart && cart.items.length > 0) {
                const artworkId = paymentIntent.metadata.artworkId;
                console.log('🛒 Looking for artwork in cart:', artworkId);

                // Find and remove items matching the purchased artwork
                const initialItemCount = cart.items.length;
                cart.items = cart.items.filter((item: any) => {
                    const itemArtworkId = String(item.artworkId._id || item.artworkId);
                    return itemArtworkId !== artworkId;
                });

                const removedCount = initialItemCount - cart.items.length;

                if (removedCount > 0) {
                    // Recalculate cart totals
                    cart.recalculateTotals();
                    await cart.save();
                    console.log(`✅ Removed ${removedCount} item(s) of purchased artwork from cart`);
                } else {
                    console.log('ℹ️ Purchased artwork was not in cart - no changes needed');
                }
            } else {
                console.log('ℹ️ Cart is empty or not found - no changes needed');
            }
        }

        // Send payment confirmation emails and create notifications
        // This runs in background after response is sent
        console.log(`📧 Starting email and notification process for ${payments.length} payment(s)`);

        Promise.allSettled(
            payments.map(async (payment) => {
                try {
                    console.log(`📧 Processing notifications for payment ${payment.id}`);

                    // Send buyer email with attachments
                    console.log(`📧 Sending buyer confirmation email for payment ${payment.id}...`);
                    await sendPaymentConfirmationEmail(payment as any);
                    console.log(`✅ Buyer confirmation email sent for payment ${payment.id}`);

                } catch (emailError: any) {
                    console.error(`❌ Failed to send buyer email for payment ${payment.id}:`, {
                        error: emailError.message,
                        stack: emailError.stack,
                        paymentId: payment.id,
                        buyerId: payment.buyerId,
                    });
                }
            })
        ).catch(err => console.error('❌ Error in buyer email Promise.allSettled:', err));

        // Import and call notification services
        const { createPaymentNotifications } = await import('../../../service/notification/payment-notifications');
        const { sendArtistSaleNotificationEmail } = await import('../../../service/email/artist-sale-notification');

        Promise.allSettled(
            payments.map(async (payment) => {
                try {
                    // Create system notifications for buyer and artist
                    console.log(`🔔 Creating system notifications for payment ${payment.id}...`);
                    await createPaymentNotifications(payment as any);
                    console.log(`✅ System notifications created for payment ${payment.id}`);

                    // Send artist sale notification email
                    console.log(`📧 Sending artist sale notification email for payment ${payment.id}...`);
                    await sendArtistSaleNotificationEmail(payment as any);
                    console.log(`✅ Artist sale notification email sent for payment ${payment.id}`);

                } catch (notificationError: any) {
                    console.error(`❌ Failed to send artist notifications for payment ${payment.id}:`, {
                        error: notificationError.message,
                        stack: notificationError.stack,
                        paymentId: payment.id,
                        artistId: payment.artistId,
                    });
                }
            })
        ).catch(err => console.error('❌ Error in notification Promise.allSettled:', err));

        return res.status(200).json({
            success: true,
            message: 'Payment confirmed successfully',
            data: {
                payments: renameIdDeep(payments),
                licensesAssigned: settings.payment.autoAssignLicense
            }
        });
    } catch (error: any) {
        console.error('Error confirming payment:', error);

        // Provide user-friendly error messages
        let statusCode = 500;
        let message = 'Failed to confirm payment. Please try again or contact support if the issue persists.';

        // Handle specific error types
        if (error.message) {
            const errorMsg = error.message.toLowerCase();

            // Payment intent not found or invalid
            if (errorMsg.includes('no such payment_intent') ||
                errorMsg.includes('payment_intent') && errorMsg.includes('not found')) {
                statusCode = 404;
                message = 'Payment intent not found. Please try checking out again.';
            }
            // Payment already processed
            else if (errorMsg.includes('already been processed') ||
                errorMsg.includes('already confirmed')) {
                statusCode = 400;
                message = 'This payment has already been processed.';
            }
            // Payment failed or cancelled
            else if (errorMsg.includes('payment_intent.payment_failed') ||
                errorMsg.includes('payment failed')) {
                statusCode = 400;
                message = 'Payment failed. Please try again with a different payment method.';
            }
            // Stripe API errors
            else if (errorMsg.includes('stripe') || error.type === 'StripeInvalidRequestError') {
                statusCode = 400;
                message = 'Payment processing error. Please verify your payment details and try again.';
            }
            // Database errors
            else if (errorMsg.includes('database') || errorMsg.includes('connection')) {
                statusCode = 503;
                message = 'Service temporarily unavailable. Please try again in a few moments.';
            }
            // Validation errors
            else if (errorMsg.includes('validation') || errorMsg.includes('invalid')) {
                statusCode = 400;
                message = error.message;
            }
            // Use original message if it's user-friendly
            else if (error.message.length < 200) {
                message = error.message;
            }
        }

        return res.status(statusCode).json({
            success: false,
            message,
            data: null
        });
    }
};

