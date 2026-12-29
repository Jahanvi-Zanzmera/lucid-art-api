import Stripe from 'stripe';
import PaymentModel from '../../model/payment.model';

/** Keeps payment records in step with Stripe. License fulfilment happens when the buyer confirms. */
export async function handleWebhookEvent(event: Stripe.Event): Promise<void> {
    switch (event.type) {
        case 'payment_intent.succeeded':
            await PaymentModel.updateMany({ providerPaymentId: event.data.object.id }, { status: 'completed' });
            break;
        case 'payment_intent.payment_failed':
            await PaymentModel.updateMany({ providerPaymentId: event.data.object.id }, { status: 'failed' });
            break;
        case 'charge.refunded':
            await handleRefund(event.data.object);
            break;
        default:
            console.info(`Unhandled Stripe event type: ${event.type}`);
    }
}

async function handleRefund(charge: Stripe.Charge): Promise<void> {
    const filter = { providerPaymentId: String(charge.payment_intent) };
    if (charge.refunded) {
        await PaymentModel.updateMany(filter, { status: 'refunded' });
    } else {
        // Stripe does not say which item a partial refund covers, so only the first is marked
        await PaymentModel.updateOne(filter, { status: 'refunded' });
    }
}
