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

    console.log(`📧 [Brevo] API Key loaded: ${apiKey.substring(0, 10)}...`);

    const fromEmail = process.env.EMAIL_FROM || 'noreply@lucidart.com';
    console.log(`📧 [Brevo] From email: ${fromEmail}`);

    const body: any = {
        sender: { email: fromEmail },
        to: [{ email: params.toEmail, name: params.toName || params.toEmail }],
        subject: params.subject,
        htmlContent: params.htmlContent,
    };

    if (params.attachment && params.attachment.length > 0) {
        body.attachment = params.attachment;
        console.log(`📎 [Brevo] Including ${params.attachment.length} attachment(s):`,
            params.attachment.map(a => ({ name: a.name, size: a.content.length, type: a.contentType }))
        );
    }

    console.log(`📧 [Brevo] Sending email to: ${params.toEmail}`);
    console.log(`📧 [Brevo] Subject: ${params.subject}`);

    try {
        const response = await axios.post(BREVO_API_BASE, body, {
            headers: {
                'Content-Type': 'application/json',
                'api-key': apiKey,
            },
            timeout: 60000,
        });

        console.log(`✅ [Brevo] Email sent successfully to ${params.toEmail}`);
        console.log(`✅ [Brevo] Response:`, {
            status: response.status,
            messageId: response.data?.messageId,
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