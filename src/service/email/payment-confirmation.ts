
import { generateOrderFiles } from '../order/order-files.service';
import { sendEmailViaBrevo } from './brevo';
import { IPayment } from '../../interface/payment.interface';

export async function sendPaymentConfirmationEmail(payment: IPayment) {
    try {
        console.log(`📧 [sendPaymentConfirmationEmail] Starting for payment ${payment.id}`);

        // We skip generating the ZIP for email purposes since we won't attach it
        console.log(`📦 [sendPaymentConfirmationEmail] Generating order files (Invoice + License PDF)...`);
        const files = await generateOrderFiles(payment, { skipZip: true });

        console.log(`✅ [sendPaymentConfirmationEmail] Files generated successfully`);
        console.log(`📦 [sendPaymentConfirmationEmail] Files info:`, {
            buyerEmail: files.buyerEmail,
            buyerName: files.buyerName,
            artworkTitle: files.artworkTitle,
            invoiceFileName: files.invoiceFileName,
            licenseFileName: files.licenseFileName,
            invoiceSize: files.invoiceBuffer.length,
            licenseSize: (files as any).licenseBuffer?.length, // safe access if type not updated yet
        });

        if (!files.buyerEmail) {
            console.warn(`⚠️ [sendPaymentConfirmationEmail] No buyer email found for payment ${payment.id}, skipping email.`);
            return;
        }

        const htmlContent = `
            <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
                <h1 style="color: #FC4015;">Payment Confirmation</h1>
                <p>Dear ${files.buyerName},</p>
                <p>Thank you for your purchase of "<b>${files.artworkTitle}</b>".</p>
                <p>Your payment has been successfully processed.</p>
                <p><strong>Attached you will find:</strong></p>
                <ul>
                    <li>Your <strong>Invoice</strong> (PDF)</li>
                    <li>Your <strong>License Agreement</strong> (PDF)</li>
                </ul>
                <p><strong>Note:</strong> You can download the high-quality artwork files directly from your dashboard.</p>
                <p>You can also view your order history and re-download these files at any time.</p>
                <br>
                <p>We appreciate your business!</p>
                <p>Best Regards,</p>
                <p><strong>The Lucid AI Team</strong></p>
            </div>
        `;

        const attachments = [
            {
                name: files.invoiceFileName,
                content: files.invoiceBuffer.toString('base64'),
                contentType: 'application/pdf'
            },
            {
                name: (files as any).licenseFileName || 'License_Agreement.pdf',
                content: ((files as any).licenseBuffer as Buffer).toString('base64'),
                contentType: 'application/pdf'
            }
        ];

        console.log(`📧 [sendPaymentConfirmationEmail] Sending email via Brevo to ${files.buyerEmail}...`);
        await sendEmailViaBrevo({
            toEmail: files.buyerEmail,
            toName: files.buyerName,
            subject: `Payment Confirmation - ${files.artworkTitle}`,
            htmlContent,
            attachment: attachments
        });

        console.log(`✅ [sendPaymentConfirmationEmail] Email sent successfully to ${files.buyerEmail} for payment ${payment.id}`);

    } catch (error: any) {
        console.error(`❌ [sendPaymentConfirmationEmail] Failed for payment ${payment.id}:`, {
            error: error.message,
            stack: error.stack,
            name: error.name,
            response: error.response?.data,
            status: error.response?.status,
        });
        // Don't throw - we don't want to fail the main payment flow if email fails
    }
}
