import PDFDocument from 'pdfkit';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import {
    getLicenseContent,
    LICENSE_FOOTER,
    replacePlaceholders,
    type LicenseTemplateData
} from './license-templates';

// Re-export the type for convenience
export type LicenseData = LicenseTemplateData;

// Color constants
const COLOR_NIGHT_SKY = '#001032';
const COLOR_TANGERINE = '#FC4015';

/**
 * Get formatted license title based on license type
 */
function getLicenseTitle(licenseTier: string): string {
    const normalizedType = licenseTier.toLowerCase().trim();

    if (normalizedType === 'exclusive' || normalizedType === 'exclusivity') {
        return 'Exclusive Commercial License Agreement';
    } else if (normalizedType === 'commercial' || normalizedType === 'non-exclusive commercial') {
        return 'Commercial License Agreement';
    } else if (normalizedType === 'editorial') {
        return 'Editorial License Agreement';
    } else {
        return 'Personal License Agreement';
    }
}

/**
 * Draw a horizontal separator line
 */
function drawSeparator(doc: PDFKit.PDFDocument, y: number, width: number = 500): number {
    // PDFKit supports hex colors directly
    doc
        .save()
        .moveTo(50, y)
        .lineWidth(2)
        .strokeColor(COLOR_TANGERINE)
        .lineTo(50 + width, y)
        .stroke()
        .restore();
    return y + 10;
}

/**
 * Format and add text with proper styling
 */
function addFormattedText(
    doc: PDFKit.PDFDocument,
    text: string,
    options: {
        fontSize?: number;
        bold?: boolean;
        color?: string;
        align?: 'left' | 'center' | 'right' | 'justify';
        lineGap?: number;
        indent?: number;
    } = {}
): void {
    const {
        fontSize = 11,
        bold = false,
        color = COLOR_NIGHT_SKY,
        align = 'left',
        lineGap = 4,
        indent = 0
    } = options;

    // PDFKit supports hex colors directly
    doc
        .save()
        .fontSize(fontSize)
        .fillColor(color)
        .font(bold ? 'Helvetica-Bold' : 'Helvetica');

    if (indent > 0) {
        // For indented text, we need to manually add spaces or use x position
        const indentText = ' '.repeat(Math.floor(indent / 3)) + text;
        doc.text(indentText, {
            align,
            lineGap
        });
    } else {
        doc.text(text, {
            align,
            lineGap
        });
    }

    doc.restore();
}

/**
 * Parse content and format sections with proper styling
 */
function formatContentSections(doc: PDFKit.PDFDocument, content: string): void {
    const lines = content.split('\n');
    let inList = false;
    let lastSectionNumber = 0;
    let isFirstSection = true;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();

        if (!line) {
            if (inList) {
                inList = false;
            }
            doc.moveDown(0.4);
            continue;
        }

        // Check if it's "Effective Upon Purchase" header
        if (line === 'Effective Upon Purchase') {
            addFormattedText(doc, line, {
                fontSize: 14,
                bold: true,
                color: COLOR_NIGHT_SKY,
                align: 'center'
            });
            doc.moveDown(1);
            continue;
        }

        // Check if it's the agreement statement (contains "Agreement" and "made between")
        if (line.includes('Agreement') && line.includes('made between')) {
            addFormattedText(doc, line, {
                fontSize: 11,
                color: COLOR_NIGHT_SKY
            });
            doc.moveDown(1);
            continue;
        }

        // Check if it's a section header (starts with number like "1. ", "2. ", etc.)
        const sectionHeaderMatch = line.match(/^(\d+)\.\s+(.+)$/);
        if (sectionHeaderMatch) {
            const sectionNumber = parseInt(sectionHeaderMatch[1], 10);

            if (inList) {
                doc.moveDown(0.5);
                inList = false;
            }

            // Add extra space before first section
            if (isFirstSection) {
                doc.moveDown(1);
                isFirstSection = false;
            } else {
                doc.moveDown(0.8);
            }

            // Section title with number
            addFormattedText(doc, `${sectionNumber}. ${sectionHeaderMatch[2]}`, {
                fontSize: 13,
                bold: true,
                color: COLOR_NIGHT_SKY
            });
            doc.moveDown(0.5);
            lastSectionNumber = sectionNumber;
            continue;
        }

        // Check if it's "Licensee shall not:" - start of a list
        if (line === 'Licensee shall not:' || line.startsWith('Licensee shall not:')) {
            addFormattedText(doc, line, {
                fontSize: 11,
                bold: true,
                color: COLOR_NIGHT_SKY
            });
            doc.moveDown(0.4);
            inList = true;
            continue;
        }

        // Check if it's a list item (lines that are short and start with capital, likely list items)
        // List items are typically single sentences on their own line
        if (inList && line.length < 100 && line.match(/^[A-Z]/) && !line.match(/^(\d+)\./)) {
            // List item - add bullet
            addFormattedText(doc, `  • ${line}`, {
                fontSize: 11,
                color: COLOR_NIGHT_SKY
            });
            continue;
        }

        // Regular paragraph
        if (inList) {
            inList = false;
        }

        // Regular text paragraph
        addFormattedText(doc, line, {
            fontSize: 11,
            color: COLOR_NIGHT_SKY
        });
    }
}

/**
 * Generate license agreement PDF
 * 
 * Structure:
 * 1. Header: Logo (programmatically added)
 * 2. Content: License-specific content from TypeScript templates
 * 3. Footer: Shared footer template
 * 
 * Templates are imported from TypeScript modules (no file system access needed)
 */
export async function generateLicensePDF(
    data: LicenseData,
    logoPath: string
): Promise<Buffer> {
    return new Promise(async (resolve, reject) => {
        try {
            const doc = new PDFDocument({
                size: 'LETTER',
                margins: {
                    top: 60,
                    bottom: 80,
                    left: 50,
                    right: 50
                }
            });

            const buffers: Buffer[] = [];
            doc.on('data', buffers.push.bind(buffers));
            doc.on('end', () => {
                const pdfBuffer = Buffer.concat(buffers);
                resolve(pdfBuffer);
            });
            doc.on('error', reject);

            // ============================================
            // HEADER: Logo and Title Section
            // ============================================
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

                    // Center the logo: calculate center position
                    const maxLogoWidth = 180;
                    const maxLogoHeight = 90;
                    const pageWidth = 612; // Letter size width in points
                    const logoY = doc.y;

                    // Calculate center x position (accounting for the max width)
                    // Since fit maintains aspect ratio, we center based on max width
                    const centerX = (pageWidth - maxLogoWidth) / 2;

                    // Add image at center position with fit to maintain aspect ratio
                    doc.image(logoBuffer, centerX, logoY, {
                        fit: [maxLogoWidth, maxLogoHeight]
                    });

                    // Move cursor down by the logo height
                    doc.y = logoY + maxLogoHeight;
                    doc.moveDown(1.2);
                } catch (error) {
                    console.warn('Failed to load logo from URL:', error);
                    // Continue without logo if download fails
                }
            } else if (fs.existsSync(logoPath)) {
                // Center the logo: calculate center position
                const maxLogoWidth = 180;
                const maxLogoHeight = 90;
                const pageWidth = 612; // Letter size width in points
                const logoY = doc.y;

                // Calculate center x position (accounting for the max width)
                // Since fit maintains aspect ratio, we center based on max width
                const centerX = (pageWidth - maxLogoWidth) / 2;

                // Add image at center position with fit to maintain aspect ratio
                doc.image(logoPath, centerX, logoY, {
                    fit: [maxLogoWidth, maxLogoHeight]
                });

                // Move cursor down by the logo height
                doc.y = logoY + maxLogoHeight;
                doc.moveDown(1.2);
            }

            // License Title
            const licenseTitle = getLicenseTitle(data.licenseTier);
            addFormattedText(doc, licenseTitle, {
                fontSize: 20,
                bold: true,
                color: COLOR_NIGHT_SKY,
                align: 'center'
            });

            // Subtitle
            doc.moveDown(0.3);
            addFormattedText(doc, 'Digital License Agreement', {
                fontSize: 11,
                bold: false,
                color: COLOR_NIGHT_SKY,
                align: 'center'
            });

            doc.moveDown(1.2);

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
                        const pageWidth = 612; // Letter size width in points
                        const imageWidth = 200;
                        const imageHeight = 200;
                        const imageX = (pageWidth - imageWidth) / 2;
                        const currentY = doc.y;

                        doc.image(imageBuffer, imageX, currentY, {
                            fit: [imageWidth, imageHeight],
                            align: 'center'
                        });

                        doc.y = currentY + imageHeight;
                        doc.moveDown(1);
                    } catch (error) {
                        console.warn('Failed to load artwork image:', error);
                        // Continue without image if download fails
                    }
                } else {
                    // For video artworks, add a text note instead
                    addFormattedText(doc, '[Video Artwork]', {
                        fontSize: 12,
                        color: COLOR_NIGHT_SKY,
                        align: 'center'
                    });
                    doc.moveDown(1);
                }
            }

            drawSeparator(doc, doc.y, 500);
            doc.moveDown(1.5);

            // ============================================
            // CONTENT: License-specific content
            // ============================================
            const contentTemplate = getLicenseContent(data.licenseTier);
            const content = replacePlaceholders(contentTemplate, data);

            formatContentSections(doc, content);

            // ============================================
            // FOOTER: Shared footer template (fixed at bottom)
            // ============================================
            const footer = replacePlaceholders(LICENSE_FOOTER, data);

            // More accurate footer height calculation with compact spacing
            // Separator (2pt) + spacing (8pt) + License Summary title (12pt) + spacing (3pt)
            // + 2 paragraphs (~35pt with compact lineGap) + Notice heading (11pt) + spacing (2.5pt) + paragraph (~22pt)
            // + Verification heading (11pt) + spacing (2.5pt) + paragraph (~22pt) + copyright (9pt) + padding (8pt)
            const estimatedFooterHeight = 2 + 8 + 12 + 3 + 35 + 11 + 2.5 + 22 + 11 + 2.5 + 22 + 9 + 8; // ~148 points total

            // Get current position and page dimensions
            const currentY = doc.y;
            const pageHeight = 792; // Letter size height in points
            const topMargin = 60;
            const bottomMargin = 50;
            const usableHeight = pageHeight - topMargin - bottomMargin;
            const maxY = pageHeight - bottomMargin; // Maximum Y before bottom margin
            const spaceAvailable = maxY - currentY;

            // Check if footer will fit on current page
            // We need at least the estimated height plus a small buffer
            if (spaceAvailable >= estimatedFooterHeight + 20) {
                // Footer will fit - calculate where it should start to end near bottom
                const footerStartY = maxY - estimatedFooterHeight;
                const spaceToAdd = footerStartY - currentY;

                // Add spacing to push footer to bottom (reduced by 8x as requested)
                if (spaceToAdd > 10) {
                    // Only add spacing if there's meaningful space (more than 10pt)
                    doc.moveDown(spaceToAdd / 96); // Reduced from /12 to /96 (8x reduction)
                } else if (spaceToAdd > 0) {
                    // Small gap, just add minimal spacing (reduced by 8x)
                    doc.moveDown(0.0625); // Reduced from 0.5 to 0.0625 (8x reduction)
                }
            } else if (spaceAvailable >= estimatedFooterHeight * 0.7) {
                // Footer might fit but tight - add minimal spacing and try to fit it (reduced by 8x)
                doc.moveDown(0.125); // Reduced from 1 to 0.125 (8x reduction)
            }
            // If spaceAvailable < estimatedFooterHeight * 0.7, we don't add a new page
            // Instead, we'll render the footer right where we are (it will be compact)

            // Draw separator before footer
            drawSeparator(doc, doc.y, 500);
            doc.moveDown(2); // 2px spacing after separator

            // Format footer sections with compact spacing to ensure it fits on one page
            const footerLines = footer.split('\n');
            for (let i = 0; i < footerLines.length; i++) {
                const line = footerLines[i];
                const trimmedLine = line.trim();

                if (!trimmedLine) {
                    // Skip empty lines or add minimal spacing
                    if (i < footerLines.length - 1) {
                        doc.moveDown(0.15);
                    }
                    continue;
                }

                if (trimmedLine === 'License Summary') {
                    addFormattedText(doc, trimmedLine, {
                        fontSize: 14,
                        bold: true,
                        color: COLOR_NIGHT_SKY
                    });
                    doc.moveDown(0.15);
                } else if (trimmedLine === 'Notice of Rights Retained:' || trimmedLine === 'Verification:') {
                    doc.moveDown(0.25);
                    addFormattedText(doc, trimmedLine, {
                        fontSize: 13,
                        bold: true,
                        color: COLOR_NIGHT_SKY
                    });
                    doc.moveDown(0.25);
                } else if (trimmedLine.includes('©')) {
                    doc.moveDown(0.3);
                    addFormattedText(doc, trimmedLine, {
                        fontSize: 11,
                        color: COLOR_NIGHT_SKY,
                        align: 'center'
                    });
                } else {
                    // Regular footer text - increased font size
                    addFormattedText(doc, trimmedLine, {
                        fontSize: 11,
                        color: COLOR_NIGHT_SKY,
                        lineGap: 2
                    });
                }
            }

            doc.end();
        } catch (error) {
            reject(error);
        }
    });
}
