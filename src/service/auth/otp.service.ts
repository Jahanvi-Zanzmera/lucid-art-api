import bcrypt from 'bcryptjs';
import { randomInt } from 'crypto';
import UserSecret from '../../model/userSecret.model';
import { sendEmailViaBrevo } from '../email/brevo';
import { escapeHtml } from '../../utils/html';

const OTP_TTL_MS = 6 * 60 * 1000;
const OTP_WINDOW_MS = 60 * 60 * 1000;
const MAX_OTPS_PER_WINDOW = 3;

export const MAX_OTP_ATTEMPTS = 5;

export interface GeneratedOtp {
    otp: string;
    otpHash: string;
    otpExpiresAt: Date;
}

/** Creates a 6-digit code using a cryptographically secure generator. */
export async function createOtp(): Promise<GeneratedOtp> {
    const otp = randomInt(100000, 1000000).toString();
    return {
        otp,
        otpHash: await bcrypt.hash(otp, 10),
        otpExpiresAt: new Date(Date.now() + OTP_TTL_MS),
    };
}

interface OtpWindow {
    _id: unknown;
    otpWindowStartedAt?: Date;
    otpSentInWindow?: number;
}

/** Stores a new code for the user. Returns null when the hourly limit has been reached. */
export async function issueOtp(secret: OtpWindow): Promise<string | null> {
    const windowStart = secret.otpWindowStartedAt?.getTime() ?? 0;
    const windowActive = Date.now() - windowStart < OTP_WINDOW_MS;
    const sentInWindow = windowActive ? secret.otpSentInWindow ?? 0 : 0;

    if (sentInWindow >= MAX_OTPS_PER_WINDOW) {
        return null;
    }

    const { otp, otpHash, otpExpiresAt } = await createOtp();
    await UserSecret.findByIdAndUpdate(secret._id, {
        otpHash,
        otpExpiresAt,
        otpAttempts: 0,
        lastOtpSentAt: new Date(),
        otpWindowStartedAt: windowActive ? secret.otpWindowStartedAt : new Date(),
        otpSentInWindow: sentInWindow + 1,
    });
    return otp;
}

export async function sendOtpEmail(email: string, otp: string, username: string): Promise<void> {
    const htmlContent = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="text-align: center; margin-bottom: 30px;">
                <h1 style="color: #333; margin-bottom: 10px;">Verify Your Email</h1>
                <p style="color: #666; font-size: 16px;">Welcome to Lucid Art Intelligence, ${escapeHtml(username)}!</p>
            </div>

            <div style="background-color: #f8f9fa; padding: 30px; border-radius: 10px; text-align: center; margin-bottom: 30px;">
                <h2 style="color: #333; margin-bottom: 20px;">Your Verification Code</h2>
                <div style="background-color: #007bff; color: white; font-size: 32px; font-weight: bold; padding: 20px; border-radius: 8px; letter-spacing: 5px; margin: 20px 0;">
                    ${otp}
                </div>
                <p style="color: #666; margin: 0;">This code will expire in 6 minutes</p>
            </div>

            <div style="text-align: center; color: #666; font-size: 14px;">
                <p>If you didn't request this verification, please ignore this email.</p>
                <p>For security reasons, do not share this code with anyone.</p>
            </div>
        </div>
    `;

    await sendEmailViaBrevo({
        toEmail: email,
        toName: username,
        subject: 'Verify Your Email - Lucid Art Intelligence',
        htmlContent,
    });
}
