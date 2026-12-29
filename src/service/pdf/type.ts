export interface InvoiceData {
    invoiceNumber: string;
    invoiceDate: string;
    orderDate: string;

    buyerName: string;
    buyerEmail?: string;
    artistName: string;
    artistEmail?: string;

    artworkTitle: string;
    artworkId: string;
    artworkImageUrl?: string;
    licenseType: string;

    subtotal: number;
    platformFee?: number;
    tax?: number;
    total: number;
    currency: string;

    paymentMethod: string;
    paymentProvider: string;
    providerPaymentId: string;
    status: string;

    type: 'buyer' | 'artist';
}