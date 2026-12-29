/**
 * License Agreement Templates
 * 
 * This is a shared module that can be imported by both frontend and backend.
 * In production, you may want to copy this to a shared location or use a monorepo structure.
 * 
 */

// Re-export from frontend (works if frontend is accessible)
// Or copy the content here for backend-only access

export interface LicenseTemplateData {
    artistName: string;
    artistUsername?: string;
    buyerName: string;
    workTitle: string;
    workId: string;
    artworkImageUrl?: string;
    purchaseDate: string;
    purchaseYear: string;
    licenseTier: string;
    termYears?: number;
}

/**
 * Shared footer template (used by all license types)
 */
export const LICENSE_FOOTER = `License Summary
 This document certifies that the Licensee has obtained the rights to use the above Work under the Lucid AI {{LicenseTier}} License Agreement, accepted digitally at the time of purchase.
 The license is non-transferable and subject to all terms and conditions outlined in the Lucid AI License Agreement and the Lucid AI Terms of Service available at www.lucidartintelligence.com/legal.
Notice of Rights Retained:
 All rights, title, and ownership of the Work remain with the Artist. This license grants specific usage rights only. Any unauthorized reproduction, resale, or distribution constitutes copyright infringement and may result in legal action.
Verification:
 This license was issued and recorded by Lucid AI, LLC on {{PurchaseDate}} through its digital licensing system. No signature is required; acceptance occurred via verified click-wrap consent.
© {{PurchaseYear}} Lucid AI, LLC — All Rights Reserved.`;

/**
 * Exclusive Commercial License content
 */
export const EXCLUSIVE_COMMERCIAL_CONTENT = `Effective Upon Purchase
This Exclusive Commercial License Agreement ("Agreement") is made between {{ArtistName}}, Lucid AI, LLC, and {{BuyerName}}, for "{{WorkTitle}}" (Work ID: {{WorkID}}).
1. Grant of Rights
Artist grants Licensee exclusive worldwide commercial rights to the Work for a period of {{TermYears}} years from {{PurchaseDate}} ("Term").
 During this Term, the Work shall not be licensed or sold to any other party for commercial or editorial use.
2. Permitted Uses
All advertising, marketing, packaging, digital, and print applications.
3. Artist's Retained Rights
Artist retains copyright and may use the Work only for self-promotion, portfolio, or exhibition display.
4. Restrictions
Licensee shall not:
Claim authorship or ownership of the Work.
Register the Work as a trademark or logo.
Resell or sublicense the Work as a standalone file.


5. Warranties & Representations
Artist represents and warrants that the Work is original, owned by Artist, and free of third-party claims.
6. Indemnification
Each party agrees to defend, indemnify, and hold harmless the others and Lucid AI from any claims arising from breach or misuse.
7. Termination
Lucid AI may terminate upon breach. Upon termination or expiration, all exclusive rights revert to Artist.
8. Governing Law
This Agreement is governed by the laws of Michigan, USA.


`;

/**
 * Commercial Non-Exclusive License content
 */
export const COMMERCIAL_NONEXCLUSIVE_CONTENT = `Effective Upon Purchase
This Commercial Use License Agreement ("Agreement") is made between {{ArtistName}}, Lucid AI, LLC, and {{BuyerName}}, for "{{WorkTitle}}" (Work ID: {{WorkID}}).
1. Grant of Rights
Artist grants Licensee a perpetual, worldwide, non-exclusive license to use the Work for commercial purposes, including:
Advertising, social-media campaigns, and brand marketing.
Product packaging and corporate communications.
Digital, print, or broadcast media.


2. Restrictions
Licensee shall not:
Use the Work as part of a trademark, logo, or service mark.
Resell, sublicense, or distribute the Work as a standalone file or template.
Use the Work in AI training systems, NFTs, or generative AI applications.


3. Modifications
Licensee may crop, resize, or adjust colors for integration, provided the Work's integrity and attribution remain intact.
4. Ownership
Artist retains full copyright and intellectual property. Licensee receives defined usage rights only.
5. Warranties & Indemnification
The Work is provided "as-is." Artist warrants ownership and authority to grant rights.
 Licensee indemnifies Artist and Lucid AI from claims arising from misuse.
6. Termination
Lucid AI may revoke this license for breach. Upon revocation, rights revert to Artist.
7. Governing Law
Governed by the laws of Michigan, USA.

`;

/**
 * Editorial License content
 */
export const EDITORIAL_CONTENT = `Effective Upon Purchase
This Editorial Use License Agreement ("Agreement") is made between {{ArtistName}}, Lucid AI, LLC, and {{BuyerName}}, for "{{WorkTitle}}" (Work ID: {{WorkID}}).
 By participating in the Lucid AI platform, Artist and Licensee agree to the following:
1. Grant of Rights
Artist grants Licensee a worldwide, perpetual, non-exclusive right to use the Work for editorial, journalistic, or educational purposes only.
 Permitted uses include:
Publication in newspapers, magazines, blogs, or educational materials.
Inclusion in documentaries or journalistic features.


2. Attribution
Licensee shall credit the Artist as follows:
 "© {{ArtistName}} / Lucid AI"
3. Restrictions
Licensee shall not:
Use the Work for commercial advertising or product endorsement.


Alter the Work beyond minimal cropping or resizing.


Use the Work in NFTs, AI models, or blockchain products.


Display the Work in defamatory or misleading contexts.


4. Ownership
Artist retains all copyrights and moral rights.
5. Indemnification
Licensee agrees to indemnify and hold harmless Artist and Lucid AI from any claims resulting from misuse.
6. Governing Law
Governed by the laws of Michigan, USA.


`;

/**
 * Personal License content
 */
export const PERSONAL_CONTENT = `Effective Upon Purchase
This Personal Use License Agreement ("Agreement") is made between {{ArtistName}} ("Artist"), Lucid AI, LLC ("Lucid AI"), and {{BuyerName}} ("Licensee") for the digital asset titled "{{WorkTitle}}" (Work ID: {{WorkID}}).
 By uploading, purchasing, or downloading any Work on the Lucid AI platform, the Artist and Licensee acknowledge and agree to the following terms.
1. Grant of Rights
Artist, through Lucid AI, grants Licensee a worldwide, perpetual, non-exclusive, non-transferable, non-sublicensable right to use the Work for personal, non-commercial purposes only.
 Permitted uses include:
Displaying or printing the Work for personal enjoyment.
Posting the Work on personal social-media accounts, provided no sponsorship, advertisement, or revenue is generated.
2. Restrictions
Licensee shall not:
Use the Work for advertising, resale, or commercial gain.
Share, distribute, or make the Work available to third parties.
Use the Work in any AI training dataset, NFT, or blockchain product.
3. Ownership
Artist retains all copyright, title, and intellectual-property rights. No ownership or authorship transfers.
4. Warranty & Indemnification
The Work is provided "as-is." Artist and Lucid AI disclaim all warranties.
 Licensee agrees to indemnify and hold harmless Artist and Lucid AI against all claims arising from misuse.
5. Termination
Lucid AI may revoke this license if Licensee breaches any term. Upon revocation, rights revert to Artist.
6. Governing Law
This Agreement is governed by the laws of Michigan, USA.

`;

/**
 * License template type
 */
export type LicenseType = 'exclusive' | 'exclusivity' | 'commercial' | 'non-exclusive commercial' | 'editorial' | 'personal';

/**
 * Get license content template by license type
 */
export function getLicenseContent(licenseType: string): string {
    const normalizedType = licenseType.toLowerCase().trim() as LicenseType;

    switch (normalizedType) {
        case 'exclusive':
        case 'exclusivity':
            return EXCLUSIVE_COMMERCIAL_CONTENT;
        case 'commercial':
        case 'non-exclusive commercial':
            return COMMERCIAL_NONEXCLUSIVE_CONTENT;
        case 'editorial':
            return EDITORIAL_CONTENT;
        case 'personal':
        default:
            return PERSONAL_CONTENT;
    }
}

/**
 * Replace placeholders in template text with actual data
 */
export function replacePlaceholders(template: string, data: LicenseTemplateData): string {
    return template
        .replace(/\{\{ArtistName\}\}/g, data.artistName)
        .replace(/\{\{ArtistUsername\}\}/g, data.artistUsername || data.artistName)
        .replace(/\{\{BuyerName\}\}/g, data.buyerName)
        .replace(/\{\{WorkTitle\}\}/g, data.workTitle)
        .replace(/\{\{WorkID\}\}/g, data.workId)
        .replace(/\{\{PurchaseDate\}\}/g, data.purchaseDate)
        .replace(/\{\{PurchaseYear\}\}/g, data.purchaseYear)
        .replace(/\{\{LicenseTier\}\}/g, data.licenseTier)
        .replace(/\{\{TermYears\}\}/g, data.termYears?.toString() || '');
}

