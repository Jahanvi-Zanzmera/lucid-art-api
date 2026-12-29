import axios from 'axios';

export interface EmailAttachment {
    name: string;
    content: string; // Base64 encoded content
    contentType?: string; // e.g. "application/pdf"
}

interface SendEmailParams {
    toEmail: string;
    toName?: string;
    subject: string;
    htmlContent: string;
    fromEmail?: string;
    fromName?: string;
    attachment?: EmailAttachment[];
}

const BREVO_API_BASE = 'https://api.brevo.com/v3/smtp/email';

export async function sendEmailViaBrevo(params: SendEmailParams): Promise<void> {
    const apiKey = process.env.BREVO_API_KEY || '';
    if (!apiKey) {
        console.error('❌ [Brevo] BREVO_API_KEY not configured in environment');
        throw new Error('BREVO_API_KEY not configured');
    }

    const fromEmail = process.env.EMAIL_FROM || 'noreply@lucidart.com';

    const body: any = {
        sender: { email: fromEmail },
        to: [{ email: params.toEmail, name: params.toName || params.toEmail }],
        subject: params.subject,
        htmlContent: params.htmlContent,
    };

    if (params.attachment && params.attachment.length > 0) {
        body.attachment = params.attachment;
    }

    try {
        const response = await axios.post(BREVO_API_BASE, body, {
            headers: {
                'Content-Type': 'application/json',
                'api-key': apiKey,
            },
            timeout: 60000,
        });

    } catch (err: any) {
        const status = err?.response?.status;
        const data = err?.response?.data;
        const text = typeof data === 'string' ? data : JSON.stringify(data);

        console.error(`❌ [Brevo] Email send failed to ${params.toEmail}:`, {
            status,
            errorMessage: err.message,
            responseData: data,
            apiUrl: BREVO_API_BASE,
            hasApiKey: !!apiKey,
        });

        throw new Error(`Brevo send failed: ${status || 'ERR'} ${text || err?.message || ''}`);
    }
}