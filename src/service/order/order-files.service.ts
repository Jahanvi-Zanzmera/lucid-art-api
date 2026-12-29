
import { generateLicensePDF } from '../../service/pdf/license-pdf.service';
import { generateInvoicePDF } from '../../service/pdf/invoice-pdf.service';
import { IPayment } from '../../interface/payment.interface';
import { format } from 'date-fns';
import LicenseAssignmentModel from '../../model/license-assignment.model';
import UserModel from '../../model/user.model';
import ArtworkModel from '../../model/artwork.model';
import { LOGO_URL } from '../../config/branding';
import { InvoiceData } from '../../service/pdf/type';

/**
 * Generates the invoice and license PDFs attached to the payment confirmation email
 */
export async function generateOrderFiles(payment: IPayment) {
    // 1. Fetch related data
    const artwork = await ArtworkModel.findById(payment.artworkId).lean();
    const artist = await UserModel.findById(payment.artistId).select('username email').lean();
    const buyer = await UserModel.findById(payment.buyerId).select('username email').lean();

    // Find license assignment
    const licenseAssignment = await LicenseAssignmentModel.findOne({
        buyerId: payment.buyerId,
        artworkId: payment.artworkId,
        licenseId: payment.referenceId
    }).populate('licenseId', 'licenseType name').lean();

    if (!artwork || !artist || !buyer || !licenseAssignment) {
        throw new Error(`Missing data for payment ${payment.id}`);
    }

    const license = (licenseAssignment as any).licenseId;

    // Get the purchased asset URL for PDFs
    const selectedAssetIndex = (licenseAssignment as any).selectedAssetIndex;
    const assetIndex = selectedAssetIndex !== undefined ? selectedAssetIndex : (artwork.primaryAssetIndex || 0);
    const purchasedAsset = artwork.assets?.[assetIndex];
    const artworkImageUrl = purchasedAsset?.url || '';

    // 2. Generate Invoice PDF
    const purchaseDate = new Date(payment.createdAt);
    const formattedDate = format(purchaseDate, 'MMMM d, yyyy');

    const invoiceData: InvoiceData = {
        invoiceNumber: `INV-${String(payment.id).slice(-6).toUpperCase()}`,
        invoiceDate: formattedDate,
        orderDate: formattedDate,

        buyerName: buyer.username || buyer.email || 'Valued Customer',
        buyerEmail: buyer.email,
        artistName: artist.username || 'Lucid Art Artist',
        artistEmail: artist.email,

        artworkTitle: artwork.title,
        artworkId: String(artwork._id),
        artworkImageUrl,
        licenseType: license?.licenseType || license?.name || 'Personal',

        subtotal: payment.amount, // In cents
        total: payment.amount,    // In cents
        currency: payment.currency || 'USD',

        paymentMethod: 'Credit Card', // Assumed from Stripe
        paymentProvider: payment.provider,
        providerPaymentId: payment.providerPaymentId,
        status: payment.status,

        type: 'buyer'
    };

    const invoiceBuffer = await generateInvoicePDF(invoiceData, LOGO_URL);
    const invoiceFileName = `Invoice_${invoiceData.invoiceNumber}.pdf`;

    // 3. Generate License PDF 
    const purchaseYear = purchaseDate.getFullYear().toString();
    const licenseData = {
        artistName: artist.username || 'Unknown Artist',
        artistUsername: artist.username,
        buyerName: buyer.username || buyer.email || 'Licensee',
        workTitle: artwork.title || 'Untitled Artwork',
        workId: String(artwork._id),
        artworkImageUrl,
        purchaseDate: formattedDate,
        purchaseYear,
        licenseTier: license?.licenseType || license?.name || 'Personal',
    };

    const licensePdfBuffer = await generateLicensePDF(licenseData, LOGO_URL);
    const sanitizedTitle = artwork.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    const licenseFileName = `License_Agreement_${sanitizedTitle}.pdf`;

    return {
        invoiceBuffer,
        invoiceFileName,
        licenseBuffer: licensePdfBuffer,
        licenseFileName,
        buyerEmail: buyer.email,
        buyerName: buyer.username || buyer.email,
        artworkTitle: artwork.title
    };
}
