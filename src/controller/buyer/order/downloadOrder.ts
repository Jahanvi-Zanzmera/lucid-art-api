import { Request, Response } from 'express';
import mongoose from 'mongoose';
import PaymentModel from '../../../model/payment.model';
import LicenseAssignmentModel from '../../../model/license-assignment.model';
import UserModel from '../../../model/user.model';
import { generateLicensePDF } from '../../../service/pdf/license-pdf.service';
import archiver from 'archiver';
import { LOGO_URL } from '../../../config/branding';
import { downloadPurchasedAssets, selectPurchasedAssets } from '../../../service/order/purchasedAssets.service';
import { format } from 'date-fns';

export const downloadOrderController = async (req: Request, res: Response) => {
    try {
        const { orderId } = req.params;
        const authUser = req.authUser!;
        const buyerId = authUser._id;

        if (!mongoose.Types.ObjectId.isValid(orderId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID',
                data: null
            });
        }

        // Get payment/order
        const payment = await PaymentModel.findById(orderId)
            .populate('artworkId', 'title assets primaryAssetIndex')
            .populate('artistId', 'username email')
            .lean();

        if (!payment) {
            return res.status(404).json({
                success: false,
                message: 'Order not found',
                data: null
            });
        }

        // Verify ownership
        if (String(payment.buyerId) !== String(buyerId)) {
            return res.status(403).json({
                success: false,
                message: 'Unauthorized: This order does not belong to you',
                data: null
            });
        }

        // Only allow download for completed orders
        if (payment.status !== 'completed') {
            return res.status(400).json({
                success: false,
                message: 'Order must be completed before download',
                data: null
            });
        }

        // Get license assignment
        const licenseAssignment = await LicenseAssignmentModel.findOne({
            buyerId,
            artworkId: payment.artworkId,
            licenseId: payment.referenceId
        }).populate('licenseId').lean();

        if (!licenseAssignment) {
            return res.status(404).json({
                success: false,
                message: 'License assignment not found',
                data: null
            });
        }

        // Get buyer info
        const buyer = await UserModel.findById(buyerId).select('username email').lean();
        if (!buyer) {
            return res.status(404).json({
                success: false,
                message: 'Buyer not found',
                data: null
            });
        }

        const artwork = payment.artworkId as any;
        const artist = payment.artistId as any;

        // Get all artwork assets (non-watermarked)
        const assets = artwork?.assets || [];
        if (assets.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'No artwork assets found',
                data: null
            });
        }

        // Prepare ZIP archive
        const archive = archiver('zip', {
            zlib: { level: 9 } // Maximum compression
        });

        // Set response headers for ZIP download
        const sanitizedTitle = artwork.title.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        const fileName = `${sanitizedTitle}_${orderId}.zip`;

        res.attachment(fileName);
        res.setHeader('Content-Type', 'application/zip');

        archive.pipe(res);

        const { selectedAssetIndex } = licenseAssignment;
        for await (const file of downloadPurchasedAssets(selectPurchasedAssets(assets, selectedAssetIndex))) {
            archive.append(file.content, { name: file.name });
        }

        // Generate license agreement PDF
        const purchaseDate = new Date(payment.createdAt);
        const formattedDate = format(purchaseDate, 'MMMM d, yyyy');
        const purchaseYear = purchaseDate.getFullYear().toString();

        const license = (licenseAssignment as any).licenseId;

        // Get the purchased asset URL for the PDF
        const assetIndex = selectedAssetIndex ?? (artwork.primaryAssetIndex || 0);
        const purchasedAsset = assets[assetIndex];
        const artworkImageUrl = purchasedAsset?.url || '';

        const licenseData = {
            artistName: artist?.username,
            artistUsername: artist?.username,
            buyerName: buyer.username || buyer.email,
            workTitle: artwork.title,
            workId: artwork._id.toString(),
            artworkImageUrl,
            purchaseDate: formattedDate,
            purchaseYear,
            licenseTier: license?.licenseType || license?.name
        };

        const pdfBuffer = await generateLicensePDF(licenseData, LOGO_URL);

        // Add PDF to ZIP
        archive.append(pdfBuffer, {
            name: `License_Agreement_${sanitizedTitle}.pdf`
        });

        // Finalize ZIP
        await archive.finalize();

    } catch (error: any) {
        console.error('Error generating order download:', error);
        if (!res.headersSent) {
            return res.status(500).json({
                success: false,
                message: 'Failed to generate download',
                data: null
            });
        }
    }
};

