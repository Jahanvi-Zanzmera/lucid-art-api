import { Request, Response } from 'express';
import mongoose from 'mongoose';
import PaymentModel from '../../../model/payment.model';
import LicenseAssignmentModel from '../../../model/license-assignment.model';
import UserModel from '../../../model/user.model';
import { generateInvoicePDF } from '../../../service/pdf/invoice-pdf.service';
import { getPlatformSettings } from '../../../service/payment/stripe.service';
import { format } from 'date-fns';

/**
 * Calculate platform fee for a single payment
 */
async function calculatePlatformFeeForPayment(amount: number): Promise<number> {
    const settings = await getPlatformSettings();
    const feePercentage = settings.platformFee.percentage / 100;
    const minimumFee = settings.platformFee.minimumFee; // Already in cents

    const platformFee = Math.max(
        Math.round(amount * feePercentage),
        minimumFee
    );

    return platformFee;
}

export const downloadInvoiceController = async (req: Request, res: Response) => {
    try {
        const { orderId } = req.params;
        const authUser = (req as any).authUser;
        const artistId = authUser._id;

        if (!mongoose.Types.ObjectId.isValid(orderId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID',
                data: null
            });
        }

        // Get payment/order
        const payment = await PaymentModel.findById(orderId)
            .populate('artworkId', 'title')
            .populate('buyerId', 'username email')
            .lean();

        if (!payment) {
            return res.status(404).json({
                success: false,
                message: 'Order not found',
                data: null
            });
        }

        // Verify ownership (artist must own the artwork)
        if (String(payment.artistId) !== String(artistId)) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized: This order does not belong to your artworks',
                data: null
            });
        }

        // Get artist info
        const artist = await UserModel.findById(artistId).select('username email fullName').lean();
        if (!artist) {
            return res.status(404).json({
                success: false,
                message: 'Artist not found',
                data: null
            });
        }

        // Get license assignment for license type
        const licenseAssignment = await LicenseAssignmentModel.findOne({
            buyerId: payment.buyerId,
            artworkId: payment.artworkId,
        }).populate('licenseId', 'licenseType name').lean();

        const artwork = payment.artworkId as any;
        const buyer = payment.buyerId as any;
        const license = licenseAssignment ? (licenseAssignment as any).licenseId : null;

        // Get the sold asset URL for the invoice
        const selectedAssetIndex = licenseAssignment?.selectedAssetIndex;
        const assetIndex = selectedAssetIndex !== undefined ? selectedAssetIndex : (artwork?.primaryAssetIndex || 0);
        const soldAsset = artwork?.assets?.[assetIndex];
        const artworkImageUrl = soldAsset?.url || '';

        // Calculate platform fee
        const platformFee = await calculatePlatformFeeForPayment(payment.amount);
        const netAmount = payment.amount - platformFee;

        // Use logo URL from S3
        const logoPath = 'https://buck-lucid-ai.s3.us-west-2.amazonaws.com/assets/tangerine_logo.png';

        // Generate invoice number (format: INV-YYYYMMDD-ORDERID)
        const invoiceDate = new Date();
        const invoiceNumber = `INV-${format(invoiceDate, 'yyyyMMdd')}-${payment._id.toString().slice(-8).toUpperCase()}`;

        // Prepare invoice data
        const invoiceData = {
            invoiceNumber,
            invoiceDate: format(invoiceDate, 'MMMM d, yyyy'),
            orderDate: format(new Date(payment.createdAt), 'MMMM d, yyyy'),
            buyerName: buyer?.username || buyer?.email || 'Unknown Buyer',
            buyerEmail: buyer?.email,
            artistName: artist.fullName || artist.username || artist.email || 'Artist',
            artistEmail: artist.email,
            artworkTitle: artwork?.title || 'Unknown Artwork',
            artworkId: artwork?._id?.toString() || '',
            artworkImageUrl,
            licenseType: license?.licenseType || license?.name || 'Unknown',
            subtotal: payment.amount, // Gross amount in cents
            platformFee: platformFee, // Platform fee in cents
            total: netAmount, // Net amount artist receives
            currency: payment.currency,
            paymentMethod: 'Credit Card',
            paymentProvider: payment.provider,
            providerPaymentId: payment.providerPaymentId,
            status: payment.status,
            type: 'artist' as const
        };

        // Generate invoice PDF
        const pdfBuffer = await generateInvoicePDF(invoiceData, logoPath);

        // Set response headers
        const sanitizedTitle = (artwork?.title || 'invoice').replace(/[^a-z0-9]/gi, '_').toLowerCase();
        const fileName = `Invoice_${invoiceNumber}_${sanitizedTitle}.pdf`;

        res.attachment(fileName);
        res.setHeader('Content-Type', 'application/pdf');
        res.send(pdfBuffer);

    } catch (error: any) {
        console.error('Error generating invoice:', error);
        if (!res.headersSent) {
            return res.status(500).json({
                success: false,
                message: 'Failed to generate invoice',
                data: null
            });
        }
    }
};

