import { Request, Response } from 'express';
import User from '../../model/user.model';
import Notification from '../../model/notification.model';
import EmailTemplate from '../../model/emailTemplate.model';
import { sendEmailViaBrevo } from '../../service/email/brevo';
import { escapeHtml } from '../../utils/html';
import { asyncHandler } from '../../middleware/errorHandler';
import { shouldSendNotification } from '../../service/notificationPreferences.service';
import { Types } from 'mongoose';

interface SendAnnouncementBody {
    title: string;
    message: string;
    recipients: 'all' | 'buyers' | 'artists' | 'admins';
    sendEmail?: boolean;
    emailTemplateId?: string;
    emailSubject?: string;
    emailContent?: string;
}

export const sendSystemAnnouncementController = asyncHandler(async (req: Request, res: Response) => {
    const {
        title,
        message,
        recipients,
        sendEmail = false,
        emailTemplateId,
        emailSubject,
        emailContent
    }: SendAnnouncementBody = req.body;

    if (!title || !message || !recipients) {
        return res.status(400).json({
            success: false,
            message: 'MISSING_REQUIRED_FIELDS',
            data: []
        });
    }

    // Build user query based on recipients
    const userQuery: any = { isDeleted: false };
    if (recipients === 'buyers') {
        userQuery.role = 'buyer';
    } else if (recipients === 'artists') {
        userQuery.role = 'artist';
    } else if (recipients === 'admins') {
        userQuery.role = 'admin';
    }
    // 'all' means no role filter

    const users = await User.find(userQuery).select('_id email username').lean();

    if (users.length === 0) {
        return res.status(400).json({
            success: false,
            message: 'NO_RECIPIENTS_FOUND',
            data: []
        });
    }

    // Create notifications for all users
    const notifications = users.map(user => ({
        userId: user._id,
        type: 'system' as const,
        message: `${title}: ${message}`,
        read: false
    }));

    await Notification.insertMany(notifications);

    // Send emails if requested
    let emailsSent = 0;
    let emailsFailed = 0;

    if (sendEmail) {
        let finalSubject = emailSubject || title;
        let finalContent = emailContent || message;

        // If template is provided, use it
        if (emailTemplateId) {
            const template = await EmailTemplate.findById(emailTemplateId);
            if (template) {
                finalSubject = template.subject;
                finalContent = template.htmlContent;

                // Replace variables in template and send emails (with preference checking)
                const emailPromises = users.map(async (user:any) => {
                    // Check if user has email notifications enabled for system updates
                    const shouldSendEmail = await shouldSendNotification(
                        user._id,
                        'email',
                        'systemUpdates'
                    );

                    if (!shouldSendEmail) {
                        console.log(`Email notification skipped for ${user.email} - user has disabled systemUpdates email notifications`);
                        return;
                    }

                    let processedContent = finalContent;
                    let processedSubject = finalSubject;

                    // Replace common variables
                    processedContent = processedContent.replace(/\{\{username\}\}/g, escapeHtml(user.username || 'User'));
                    processedContent = processedContent.replace(/\{\{email\}\}/g, user.email || '');
                    processedContent = processedContent.replace(/\{\{message\}\}/g, message);
                    processedContent = processedContent.replace(/\{\{title\}\}/g, title);

                    processedSubject = processedSubject.replace(/\{\{username\}\}/g, user.username || 'User');
                    processedSubject = processedSubject.replace(/\{\{email\}\}/g, user.email || '');
                    processedSubject = processedSubject.replace(/\{\{message\}\}/g, message);
                    processedSubject = processedSubject.replace(/\{\{title\}\}/g, title);

                    // Send email
                    return sendEmailViaBrevo({
                        toEmail: user.email,
                        toName: user.username || user.email,
                        subject: processedSubject,
                        htmlContent: processedContent
                    }).then(() => {
                        emailsSent++;
                    }).catch((err) => {
                        console.error(`Failed to send email to ${user.email}:`, err);
                        emailsFailed++;
                    });
                });

                await Promise.allSettled(emailPromises);
            }
        } else {
            // Send simple email without template (with preference checking)
            const emailPromises = users.map(async (user:any) => {
                // Check if user has email notifications enabled for system updates
                const shouldSendEmail = await shouldSendNotification(
                    user._id,
                    'email',
                    'systemUpdates'
                );

                if (!shouldSendEmail) {
                    console.log(`Email notification skipped for ${user.email} - user has disabled systemUpdates email notifications`);
                    return;
                }

                return sendEmailViaBrevo({
                    toEmail: user.email,
                    toName: user.username || user.email,
                    subject: finalSubject,
                    htmlContent: `<div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                        <h2>${escapeHtml(title)}</h2>
                        <p>${escapeHtml(message)}</p>
                    </div>`
                }).then(() => {
                    emailsSent++;
                }).catch((err) => {
                    console.error(`Failed to send email to ${user.email}:`, err);
                    emailsFailed++;
                });
            });

            await Promise.allSettled(emailPromises);
        }
    }

    return res.status(200).json({
        success: true,
        message: 'ANNOUNCEMENT_SENT',
        data: {
            notificationsCreated: notifications.length,
            emailsSent,
            emailsFailed,
            totalRecipients: users.length
        }
    });
});

