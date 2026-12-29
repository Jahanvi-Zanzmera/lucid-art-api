import { Request, Response } from 'express';
import mongoose from 'mongoose';
import PaymentModel from '../../../model/payment.model';
import LicenseAssignmentModel from '../../../model/license-assignment.model';
import UserModel from '../../../model/user.model';
import { generatePresignedUrl } from '../../../service/aws/s3Service';
import { generateLicensePDF } from '../../../service/pdf/license-pdf.service';
import archiver from 'archiver';
import axios from 'axios';
import { format } from 'date-fns';

export const downloadOrderController = async (req: Request, res: Response) => {
    try {
        const { orderId } = req.params;
        const authUser = (req as any).authUser;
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

        // Download and add all artwork assets to ZIP
        const selectedAssetIndexRaw = (licenseAssignment as any).selectedAssetIndex;
        // Parse index, supporting 0 as a valid index
        const selectedAssetIndex = typeof selectedAssetIndexRaw !== 'undefined' && selectedAssetIndexRaw !== null
            ? Number(selectedAssetIndexRaw)
            : -1;

        for (let i = 0; i < assets.length; i++) {
            // If a specific asset index was selected (and it's valid), only include that asset
            if (selectedAssetIndex >= 0 && i !== selectedAssetIndex) {
                continue;
            }

            const asset = assets[i];

            // Use non-watermarked URL if available, otherwise use regular URL
            const assetUrl = asset.url;
            const assetKey = asset.key;

            if (!assetUrl && !assetKey) {
                console.warn(`Skipping asset ${i}: no URL or key available`);
                continue;
            }

            try {
                let fileBuffer: Buffer;
                let assetFileName: string;

                if (assetKey) {
                    // Generate presigned URL for S3 key
                    const presignedUrl = await generatePresignedUrl({
                        key: assetKey,
                        expiresIn: 3600 // 1 hour
                    });

                    // Download from presigned URL
                    const response = await axios.get(presignedUrl, {
                        responseType: 'arraybuffer',
                        timeout: 30000 // 30 second timeout
                    });
                    fileBuffer = Buffer.from(response.data);

                    // Use original filename or generate one
                    assetFileName = asset.originalFilename ||
                        `asset_${i + 1}.${asset.mimeType?.split('/')[1] || 'jpg'}`;
                } else if (assetUrl) {
                    // Download directly from URL
                    const response = await axios.get(assetUrl, {
                        responseType: 'arraybuffer',
                        timeout: 30000
                    });
                    fileBuffer = Buffer.from(response.data);

                    // Extract filename from URL or use default
                    const urlParts = assetUrl.split('/');
                    assetFileName = asset.originalFilename ||
                        urlParts[urlParts.length - 1] ||
                        `asset_${i + 1}.${asset.mimeType?.split('/')[1] || 'jpg'}`;
                } else {
                    continue;
                }

                // Add file to ZIP
                archive.append(fileBuffer, { name: assetFileName });
            } catch (error) {
                console.error(`Error downloading asset ${i}:`, error);
                // Continue with other assets even if one fails
            }
        }

        // Generate license agreement PDF
        const purchaseDate = new Date(payment.createdAt);
        const formattedDate = format(purchaseDate, 'MMMM d, yyyy');
        const purchaseYear = purchaseDate.getFullYear().toString();

        // Calculate term years for exclusive licenses
        let termYears: number | undefined;
        // ExpiresAt removed from model, skipping term calculation based on assignment

        // Use logo URL from S3
        const logoPath = 'https://buck-lucid-ai.s3.us-west-2.amazonaws.com/assets/tangerine_logo.png';

        const license = (licenseAssignment as any).licenseId;

        // Get the purchased asset URL for the PDF
        const assetIndex = selectedAssetIndex >= 0 ? selectedAssetIndex : (artwork.primaryAssetIndex || 0);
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
            licenseTier: license?.licenseType || license?.name,
            termYears
        };

        const pdfBuffer = await generateLicensePDF(licenseData, logoPath);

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

