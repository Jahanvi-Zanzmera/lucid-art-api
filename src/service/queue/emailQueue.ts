
import { Queue, Worker, Job } from 'bullmq';
import { getIORedisClient } from './redisClient';
import { sendPaymentConfirmationEmail } from '../email/payment-confirmation';
import { IPayment } from '../../interface/payment.interface';
import PaymentModel from '../../model/payment.model';

const QUEUE_NAME = 'email-notifications';

export interface EmailJobData {
    type: 'payment-confirmation';
    payload: {
        paymentId: string;
    }
}

let emailQueue: Queue<EmailJobData> | null = null;

export function getEmailQueue(): Queue<EmailJobData> {
    if (emailQueue) return emailQueue;

    try {
        const ioredisClient = getIORedisClient();

        emailQueue = new Queue<EmailJobData>(QUEUE_NAME, {
            connection: ioredisClient,
            defaultJobOptions: {
                attempts: 5,
                backoff: {
                    type: 'exponential',
                    delay: 5000,
                },
                removeOnComplete: {
                    age: 3600 * 24, // Keep for 24 hours
                    count: 1000,
                },
                removeOnFail: {
                    age: 86400 * 7, // Keep failed jobs for 7 days
                }
            }
        });

        console.log('✅ Email queue initialized');
        return emailQueue;
    } catch (error: any) {
        console.error('❌ Failed to initialize email queue (Redis may not be available):', error.message);
        throw new Error(`Email queue initialization failed: ${error.message}`);
    }
}

export async function queuePaymentConfirmationEmail(paymentId: string) {
    const queue = getEmailQueue();
    // Add job with no delay (or minimal delay) to process in background
    // If user wants 10-15 mins delay, we can add delay: 10 * 60 * 1000
    // But user said "should be send within 10-15 minits", implying it's acceptable to take that long,
    // not necessarily that we MUST wait that long.
    // However, to avoid immediate timeouts on the main thread, backgrounding is the key.
    // Let's just queue it immediately.
    await queue.add('payment-confirmation', {
        type: 'payment-confirmation',
        payload: { paymentId }
    }, {
        jobId: `payment-conf-${paymentId}`,
        priority: 1
    });

    console.log(`✅ Queued payment confirmation email for payment ${paymentId}`);
}

export function createEmailWorker(): Worker<EmailJobData> {
    const ioredisClient = getIORedisClient();

    const worker = new Worker<EmailJobData>(
        QUEUE_NAME,
        async (job: Job<EmailJobData>) => {
            const { type, payload } = job.data;
            console.log(`Processing email job ${job.id}: ${type}`);

            if (type === 'payment-confirmation') {
                const { paymentId } = payload;
                const payment = await PaymentModel.findById(paymentId).lean();

                if (!payment) {
                    throw new Error(`Payment ${paymentId} not found`);
                }

                // Call the existing email service
                // Note: IPayment from model might have ObjectId, we cast it
                await sendPaymentConfirmationEmail(payment as any as IPayment);
            }
        },
        {
            connection: ioredisClient,
            concurrency: 5, // Process 5 emails concurrently
            limiter: {
                max: 10,
                duration: 1000
            }
        }
    );

    worker.on('completed', (job) => console.log(`✅ Email job ${job.id} completed`));
    worker.on('failed', (job, err) => console.error(`❌ Email job ${job?.id} failed:`, err));

    console.log('✅ Email worker started');
    return worker;
}
