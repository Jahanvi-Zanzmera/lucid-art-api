import { sendEmailViaBrevo } from './brevo';
import { escapeHtml } from '../../utils/html';
import UserModel from '../../model/user.model';
import ArtworkModel from '../../model/artwork.model';
import LicenseModel from '../../model/license.model';
import { IPayment } from '../../interface/payment.interface';

/**
 * Send sale notification email to the artist
 * Notifies them that their artwork has been purchased
 */
export async function sendArtistSaleNotificationEmail(payment: IPayment) {
    try {
        console.log(`📧 Preparing artist sale notification email for payment ${payment.id}`);

        // Get artist details
        const artist: any = await UserModel.findById(payment.artistId).lean();
        if (!artist || !artist.email) {
            console.warn(`No artist found or no email for artistId ${payment.artistId}, skipping artist notification email.`);
            return;
        }

        // Get artwork details
        const artwork = await ArtworkModel.findById(payment.artworkId).lean();
        if (!artwork) {
            console.warn(`No artwork found for artworkId ${payment.artworkId}, skipping artist notification email.`);
            return;
        }

        // Get buyer details
        const buyer: any = await UserModel.findById(payment.buyerId).lean();
        const buyerName = buyer?.firstName && buyer?.lastName
            ? `${buyer.firstName} ${buyer.lastName}`
            : buyer?.username || 'A buyer';

        // Get license details if available
        let licenseInfo = '';
        if (payment.referenceId) {
            const license = await LicenseModel.findById(payment.referenceId).lean();
            if (license) {
                licenseInfo = `<li><strong>License Type:</strong> ${escapeHtml(license.name || license.licenseType || 'N/A')}</li>`;
            }
        }

        const amount = payment.amount || 0;
        const currency = payment.currency || 'USD';
        const formattedAmount = new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency,
        }).format(amount / 100);

        const htmlContent = `
            <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto;">
                <div style="background: linear-gradient(135deg, #FC4015 0%, #FF6B47 100%); padding: 30px; text-align: center;">
                    <h1 style="color: #fff; margin: 0; font-size: 28px;">🎉 Great News!</h1>
                </div>
                
                <div style="padding: 30px; background: #fff;">
                    <h2 style="color: #FC4015; margin-top: 0;">You Made a Sale!</h2>
                    
                    <p style="font-size: 16px;">Dear ${escapeHtml(artist.firstName || artist.username)},</p>
                    
                    <p style="font-size: 16px;">
                        Congratulations! Your artwork "<strong>${escapeHtml(artwork.title)}</strong>" has been purchased by ${escapeHtml(buyerName)}.
                    </p>

                    <div style="background: #f8f9fa; border-left: 4px solid #FC4015; padding: 20px; margin: 25px 0;">
                        <h3 style="margin-top: 0; color: #333;">Sale Details</h3>
                        <ul style="list-style: none; padding: 0; margin: 0;">
                            <li style="padding: 8px 0;"><strong>Artwork:</strong> ${escapeHtml(artwork.title)}</li>
                            <li style="padding: 8px 0;"><strong>Buyer:</strong> ${escapeHtml(buyerName)}</li>
                            ${licenseInfo}
                            <li style="padding: 8px 0;"><strong>Sale Amount:</strong> <span style="color: #FC4015; font-size: 18px; font-weight: bold;">${formattedAmount}</span></li>
                            <li style="padding: 8px 0;"><strong>Date:</strong> ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</li>
                        </ul>
                    </div>

                    <p style="font-size: 16px;">
                        Your earnings from this sale will be processed according to our payout schedule.
                        You can view your sales history and payout details in your artist dashboard.
                    </p>

                    <div style="text-align: center; margin: 30px 0;">
                        <a href="${process.env.APP_URL || 'https://lucid-art-api.vercel.app'}/artist/statistics" 
                           style="display: inline-block; background: #FC4015; color: #fff; padding: 15px 40px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px;">
                            View Dashboard
                        </a>
                    </div>

                    <p style="color: #666; font-size: 14px; margin-top: 30px;">
                        Keep creating amazing art!
                    </p>

                    <p style="font-size: 16px; margin-top: 20px;">
                        Best regards,<br>
                        <strong>The Lucid AI Team</strong>
                    </p>
                </div>

                <div style="background: #f8f9fa; padding: 20px; text-align: center; color: #666; font-size: 12px; border-top: 1px solid #dee2e6;">
                    <p style="margin: 5px 0;">© ${new Date().getFullYear()} Lucid AI. All rights reserved.</p>
                </div>
            </div>
        `;

        await sendEmailViaBrevo({
            toEmail: artist.email,
            toName: artist.firstName && artist.lastName ? `${artist.firstName} ${artist.lastName}` : artist.username,
            subject: `🎉 Your Artwork "${artwork.title}" Has Been Sold!`,
            htmlContent,
        });

        console.log(`✅ Artist sale notification email sent to ${artist.email}`);

    } catch (error) {
        console.error(`❌ Failed to send artist sale notification email for payment ${payment.id}:`, error);
        // Don't throw - we don't want to fail the main payment flow if email fails
    }
}
