import PDFDocument from 'pdfkit';
import fs from 'fs';
import axios from 'axios';
import { InvoiceData } from './type';


const COLOR_NIGHT_SKY = '#001032';
const COLOR_TANGERINE = '#FC4015';
const COLOR_GRAY = '#666666';
const COLOR_LIGHT_GRAY = '#999999';



function formatCurrency(amount: number, currency: string) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: 2
    }).format(amount / 100);
}

export function generateInvoicePDF(
    data: InvoiceData,
    logoPath: string
): Promise<Buffer> {
    return new Promise(async (resolve, reject) => {
        try {
            const doc = new PDFDocument({
                size: 'A4',
                margins: { top: 40, left: 50, right: 50, bottom: 40 }
            });

            const buffers: Buffer[] = [];
            doc.on('data', buffers.push.bind(buffers));
            doc.on('end', () => resolve(Buffer.concat(buffers)));
            doc.on('error', reject);

            const pageWidth = doc.page.width;
            const contentWidth = pageWidth - 100;
            let y = 40;

            // Check if logoPath is a URL or file path
            const isUrl = logoPath.startsWith('http://') || logoPath.startsWith('https://');
            if (isUrl) {
                try {
                    // Download logo from URL
                    const response = await axios.get(logoPath, {
                        responseType: 'arraybuffer',
                        timeout: 10000, // 10 second timeout
                        headers: {
                            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                        }
                    });
                    const logoBuffer = Buffer.from(response.data);
                    doc.image(logoBuffer, 50, y, { fit: [200, 80] });
                } catch (error) {
                    console.warn('Failed to load logo from URL:', error);
                    // Continue without logo if download fails
                }
            } else if (fs.existsSync(logoPath)) {
                doc.image(logoPath, 50, y, { fit: [200, 80] });
            }

            doc
                .font('Helvetica-Bold')
                .fontSize(26)
                .fillColor(COLOR_TANGERINE)
                .text('INVOICE', 50, y, {
                    width: contentWidth,
                    align: 'right'
                });

            y += 30;

            doc.fontSize(9).font('Helvetica').fillColor(COLOR_GRAY);
            doc.text(`Invoice #: ${data.invoiceNumber}`, 50, y, {
                width: contentWidth,
                align: 'right'
            });
            doc.text(`Invoice Date: ${data.invoiceDate}`, 50, y + 12, {
                width: contentWidth,
                align: 'right'
            });
            doc.text(`Order Date: ${data.orderDate}`, 50, y + 24, {
                width: contentWidth,
                align: 'right'
            });

            y += 40;

            doc.moveTo(50, y).lineTo(pageWidth - 50, y)
                .strokeColor(COLOR_NIGHT_SKY)
                .lineWidth(1)
                .dash(3, 3)
                .stroke();

            y += 24;


            const leftCol = 50;
            const rightCol = 320;
            const rightSectionWidth = pageWidth - rightCol - 50;

            doc.font('Helvetica-Bold').fontSize(15).fillColor(COLOR_TANGERINE);
            doc.text(data.type === 'buyer' ? 'Pay to' : 'Billed to', leftCol, y);
            doc.text('From', rightCol, y, {
                width: rightSectionWidth,
                align: 'right'
            });

            y += 20;

            doc.font('Helvetica').fontSize(12).fillColor(COLOR_NIGHT_SKY);
            doc.text(
                data.type === 'buyer' ? data.artistName : data.buyerName,
                leftCol,
                y
            );

            if (data.type === 'buyer' && data.artistEmail) {
                doc.fontSize(11).fillColor(COLOR_NIGHT_SKY)
                    .text(data.artistEmail, leftCol, y + 16);
            }
            
            if (data.type === 'artist' && data.buyerEmail) {
                doc.fontSize(11).fillColor(COLOR_NIGHT_SKY)
                    .text(data.buyerEmail, leftCol, y + 16);
            }

            doc.fontSize(12).fillColor(COLOR_NIGHT_SKY)
                .text('Lucid AI, LLC', rightCol, y, {
                    width: rightSectionWidth,
                    align: 'right'
                });
            doc.fontSize(11).fillColor(COLOR_NIGHT_SKY)
                .text('Digital Art Licensing Platform', rightCol, y + 16, {
                    width: rightSectionWidth,
                    align: 'right'
                });

            y += 50;

            // Add 10px spacing before Description section
            y += 10;

            // =====================
            // DESCRIPTION/AMOUNT SECTION
            // =====================
            doc.font('Helvetica-Bold').fontSize(15).fillColor(COLOR_TANGERINE);
            doc.text('Description', leftCol, y);
            doc.text('Amount', pageWidth - 150, y, { align: 'right' });

            y += 24;
            doc.moveTo(50, y).lineTo(pageWidth - 50, y)
                .strokeColor(COLOR_NIGHT_SKY)
                .lineWidth(1)
                .dash(3, 3)
                .stroke();

            y += 24;

            doc.font('Helvetica-Bold').fontSize(12).fillColor(COLOR_NIGHT_SKY);
            doc.text(data.artworkTitle, leftCol, y, { width: 300 });

            doc.font('Helvetica').fontSize(11).fillColor(COLOR_NIGHT_SKY);
            doc.text(`Artwork ID: ${data.artworkId}`, leftCol, y + 16);
            doc.text(`License: ${data.licenseType}`, leftCol, y + 30);
            doc.text(`Method: ${data.paymentMethod}`, leftCol, y + 44);
            doc.text(`Transaction ID: ${data.providerPaymentId}`, leftCol, y + 58);
            doc.font('Helvetica-Bold').fontSize(11).fillColor(COLOR_NIGHT_SKY)
                .text(`Status: ${data.status.toUpperCase()}`, leftCol, y + 72);

            doc.font('Helvetica-Bold').fontSize(12).fillColor(COLOR_NIGHT_SKY);
            doc.text(
                formatCurrency(data.subtotal, data.currency),
                pageWidth - 150,
                y,
                { align: 'right' }
            );

            y += 100;

            // Add artwork image if URL is provided
            if (data.artworkImageUrl) {
                // Check if the URL is a video file (PDFs can't embed videos)
                const videoExtensions = ['.mp4', '.webm', '.mov', '.avi', '.mkv', '.m4v', '.flv', '.wmv'];
                const isVideo = videoExtensions.some(ext => data.artworkImageUrl!.toLowerCase().endsWith(ext));

                if (!isVideo) {
                    try {
                        const response = await axios.get(data.artworkImageUrl, {
                            responseType: 'arraybuffer',
                            timeout: 10000
                        });
                        const imageBuffer = Buffer.from(response.data);

                        // Add artwork image centered with reasonable size
                        const imageWidth = 150;
                        const imageHeight = 150;
                        const imageX = (pageWidth - imageWidth) / 2;

                        doc.image(imageBuffer, imageX, y, {
                            fit: [imageWidth, imageHeight],
                            align: 'center'
                        });

                        y += imageHeight + 20;
                    } catch (error) {
                        console.warn('Failed to load artwork image:', error);
                        // Continue without image if download fails
                    }
                } else {
                    // For video artworks, add a text note instead
                    doc.font('Helvetica').fontSize(11).fillColor(COLOR_GRAY)
                        .text('[Video Artwork]', 50, y, {
                            width: contentWidth,
                            align: 'center'
                        });
                    y += 30;
                }
            }

            y += 10;

            // Platform Fee (if exists) - keep in middle section
            if (data.platformFee && data.platformFee > 0) {
                const totalsRightX = pageWidth - 50;
                const totalsLabelWidth = 120;
                const totalsValueWidth = 100;
                doc.font('Helvetica').fontSize(11).fillColor(COLOR_NIGHT_SKY);
                doc.text('Platform Fee:', totalsRightX - totalsLabelWidth - totalsValueWidth, y, {
                    width: totalsLabelWidth,
                    align: 'right'
                });
                doc.font('Helvetica').fontSize(11).fillColor(COLOR_NIGHT_SKY);
                doc.text(
                    formatCurrency(data.platformFee, data.currency),
                    totalsRightX - totalsValueWidth,
                    y,
                    { width: totalsValueWidth, align: 'right' }
                );
                y += 18;
            }

            // Tax (if exists) - keep in middle section
            if (data.tax && data.tax > 0) {
                const totalsRightX = pageWidth - 50;
                const totalsLabelWidth = 120;
                const totalsValueWidth = 100;
                doc.font('Helvetica').fontSize(11).fillColor(COLOR_NIGHT_SKY);
                doc.text('Tax:', totalsRightX - totalsLabelWidth - totalsValueWidth, y, {
                    width: totalsLabelWidth,
                    align: 'right'
                });
                doc.font('Helvetica').fontSize(11).fillColor(COLOR_NIGHT_SKY);
                doc.text(
                    formatCurrency(data.tax, data.currency),
                    totalsRightX - totalsValueWidth,
                    y,
                    { width: totalsValueWidth, align: 'right' }
                );
                y += 18;
            }

            // =====================
            // TOTALS SECTION - Right bottom corner, just above footer
            // =====================
            const footerY = doc.page.height - 80;
            const totalsRightX = pageWidth - 50;
            const totalsLabelWidth = 120;
            const totalsValueWidth = 100;

            // Calculate Y position for totals (just above footer with proper spacing)
            const totalsY = footerY - 50;
            const subtotalLineStartX = totalsRightX - totalsLabelWidth - totalsValueWidth;

            // Subtotal
            doc.font('Helvetica').fontSize(11).fillColor(COLOR_NIGHT_SKY);
            doc.text('Subtotal:', subtotalLineStartX, totalsY - 10, {
                width: totalsLabelWidth,
                align: 'right'
            });
            doc.font('Helvetica').fontSize(11).fillColor(COLOR_NIGHT_SKY);
            doc.text(
                formatCurrency(data.subtotal, data.currency),
                totalsRightX - totalsValueWidth,
                totalsY - 10,
                { width: totalsValueWidth, align: 'right' }
            );

            // Polished dotted line between Subtotal and Total - starts after "Subtotal:" with spacing
            // Add proper spacing between Subtotal and dotted line
            const spacingAfterSubtotal = 8; // Space between Subtotal text and dotted line
            const dottedLineY = totalsY + spacingAfterSubtotal;
            const totalY = totalsY + 20;
            // Calculate start position: "Subtotal:" is right-aligned, so it ends at the right edge of label area
            // Start dotted line after "Subtotal:" text with spacing (approximately 10-15px after label area)
            const dottedLineStartX = subtotalLineStartX + totalsLabelWidth - 60; // Start after "Subtotal:" text
            doc.moveTo(dottedLineStartX, dottedLineY)
                .lineTo(totalsRightX, dottedLineY)
                .strokeColor(COLOR_NIGHT_SKY)
                .lineWidth(0.8)
                .dash(2, 2)
                .stroke();

            // Total
            doc.font('Helvetica-Bold').fontSize(13).fillColor(COLOR_TANGERINE);
            doc.text('Total:', subtotalLineStartX, totalY, {
                width: totalsLabelWidth,
                align: 'right'
            });
            doc.font('Helvetica-Bold').fontSize(13).fillColor(COLOR_TANGERINE);
            doc.text(
                formatCurrency(data.total, data.currency),
                totalsRightX - totalsValueWidth,
                totalY,
                { width: totalsValueWidth, align: 'right' }
            );

            // =====================
            // FOOTER - Position at bottom of page
            // =====================

            // Footer dotted line (moved up)
            doc.moveTo(50, footerY)
                .lineTo(pageWidth - 50, footerY)
                .strokeColor(COLOR_NIGHT_SKY)
                .lineWidth(1)
                .dash(3, 3)
                .stroke();

            doc.fontSize(8).fillColor(COLOR_LIGHT_GRAY)
                .text(
                    'Thank you for your business — Lucid AI, LLC',
                    50,
                    footerY + 8,
                    { width: contentWidth, align: 'center' }
                );

            doc.end();
        } catch (err) {
            reject(err);
        }
    });
}
