
import archiver from 'archiver';
import axios from 'axios';
import { generatePresignedUrl } from '../../service/aws/s3Service';
import { generateLicensePDF } from '../../service/pdf/license-pdf.service';
import { generateInvoicePDF } from '../../service/pdf/invoice-pdf.service';
import { IPayment } from '../../interface/payment.interface';
import { format } from 'date-fns';
import LicenseAssignmentModel from '../../model/license-assignment.model';
import UserModel from '../../model/user.model';
import ArtworkModel from '../../model/artwork.model';
import { InvoiceData } from '../../service/pdf/type';
import { Writable } from 'stream';

/**
 * Generate Invoice PDF and ZIP (License + Artwork) for a payment
 */
export async function generateOrderFiles(payment: IPayment, options: { skipZip?: boolean } = {}) {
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

    // Determine logo path (using the one from downloadOrderController)
    const logoPath = 'https://buck-lucid-ai.s3.us-west-2.amazonaws.com/assets/tangerine_logo.png';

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

    const invoiceBuffer = await generateInvoicePDF(invoiceData, logoPath);
    const invoiceFileName = `Invoice_${invoiceData.invoiceNumber}.pdf`;

    // 3. Generate License PDF (always needed for email attachment or zip)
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
        termYears: undefined // termYears
    };

    const licensePdfBuffer = await generateLicensePDF(licenseData, logoPath);
    const sanitizedTitle = artwork.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    const licenseFileName = `License_Agreement_${sanitizedTitle}.pdf`;

    // 4. Generate ZIP (Artwork + License Agreement) - Conditional
    let zipBuffer = Buffer.from([]);
    let zipFileName = '';

    if (!options.skipZip) {
        // a. Download Artwork Assets
        const assets = artwork.assets || [];
        const downloadedAssets: { name: string; buffer: Buffer }[] = [];

        for (let i = 0; i < assets.length; i++) {
            const asset = assets[i];
            const assetUrl = asset.url;
            const assetKey = asset.key;

            if (!assetUrl && !assetKey) continue;

            try {
                let buffer: Buffer;
                let name: string;

                if (assetKey) {
                    const presignedUrl = await generatePresignedUrl({
                        key: assetKey,
                        expiresIn: 3600
                    });
                    const response = await axios.get(presignedUrl, {
                        responseType: 'arraybuffer',
                        timeout: 30000
                    });
                    buffer = Buffer.from(response.data);
                    name = asset.originalFilename || `asset_${i + 1}.${asset.mimeType?.split('/')[1] || 'jpg'}`;
                } else if (assetUrl) {
                    const response = await axios.get(assetUrl, {
                        responseType: 'arraybuffer',
                        timeout: 30000
                    });
                    buffer = Buffer.from(response.data);
                    const urlParts = assetUrl.split('/');
                    name = asset.originalFilename || urlParts[urlParts.length - 1] || `asset_${i + 1}.${asset.mimeType?.split('/')[1] || 'jpg'}`;
                } else {
                    continue;
                }

                downloadedAssets.push({ name, buffer });
            } catch (error) {
                console.error(`Error downloading asset ${i} for email`, error);
            }
        }

        // b. Create ZIP in memory using Buffer
        zipBuffer = await new Promise<any>((resolve, reject) => {
            const chunks: Buffer[] = [];
            const archive = archiver('zip', { zlib: { level: 9 } });

            archive.on('error', (err) => reject(err));

            // Collect data
            const writable = new Writable({
                write(chunk, encoding, callback) {
                    chunks.push(Buffer.from(chunk));
                    callback();
                }
            });

            writable.on('finish', () => {
                resolve(Buffer.concat(chunks));
            });

            archive.pipe(writable);

            // Append License PDF
            archive.append(licensePdfBuffer, { name: licenseFileName });

            // Append Assets
            for (const asset of downloadedAssets) {
                archive.append(asset.buffer, { name: asset.name });
            }

            archive.finalize();
        });

        zipFileName = `${artwork.title.replace(/[^a-z0-9]/gi, '_')}_LicenseAndArt.zip`;
    }

    return {
        invoiceBuffer,
        invoiceFileName,
        licenseBuffer: licensePdfBuffer,
        licenseFileName,
        zipBuffer,
        zipFileName,
        buyerEmail: buyer.email,
        buyerName: buyer.username || buyer.email,
        artworkTitle: artwork.title
    };
}
