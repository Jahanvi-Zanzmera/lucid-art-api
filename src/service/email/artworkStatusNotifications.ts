import { sendEmailViaBrevo } from './brevo';
import { escapeHtml } from '../../utils/html';
import Notification from '../../model/notification.model';
import User from '../../model/user.model';
import { shouldSendNotification } from '../notificationPreferences.service';
import { Types } from 'mongoose';

interface ArtworkInfo {
    id: string;
    title: string;
    artistId: string;
    imageUrl?: string;
}

interface StatusChangeInfo {
    action: string;
    status: string;
    artworkCount: number;
    artworks: ArtworkInfo[];
    reason?: string;
}

/**
 * Get user-friendly action label
 */
const getActionLabel = (action: string): string => {
    const labels: Record<string, string> = {
        'approve': 'Approved & Published',
        'publish': 'Published',
        'reject': 'Rejected & Archived',
        'flag': 'Flagged for Review',
        'remove': 'Removed',
        'archive': 'Archived',
        'unflag': 'Unflagged & Published'
    };
    return labels[action.toLowerCase()] || action;
};

/**
 * Get notification type based on action
 */
const getNotificationType = (action: string): 'flagged' | 'system' => {
    if (action.toLowerCase() === 'flag') {
        return 'flagged';
    }
    return 'system';
};

/**
 * Generate email subject based on action and artwork count
 */
const getEmailSubject = (action: string, artworkCount: number): string => {
    const actionLabel = getActionLabel(action);
    if (artworkCount === 1) {
        return `Your Artwork Has Been ${actionLabel} - Lucid Art`;
    }
    return `${artworkCount} of Your Artworks Have Been ${actionLabel} - Lucid Art`;
};

/**
 * Generate email content HTML
 */
const generateEmailContent = (
    artistName: string,
    action: string,
    status: string,
    artworks: ArtworkInfo[],
    reason?: string
): string => {
    const actionLabel = getActionLabel(action);
    const artworkCount = artworks.length;
    const isSingle = artworkCount === 1;
    const artworkTitle = isSingle ? artworks[0].title : `${artworkCount} artworks`;

    // Determine message based on action
    let mainMessage = '';
    let actionDescription = '';
    let nextSteps = '';

    switch (action.toLowerCase()) {
        case 'approve':
        case 'publish':
            mainMessage = 'Great news! Your artwork has been approved and is now live on our platform.';
            actionDescription = 'Your artwork is now visible to all users and available for purchase.';
            nextSteps = 'You can view your artwork in your media library and track its performance.';
            break;
        case 'reject':
            mainMessage = 'We regret to inform you that your artwork submission has been reviewed and cannot be published at this time.';
            actionDescription = 'Your artwork has been archived. Please review our content guidelines and consider resubmitting with necessary changes.';
            nextSteps = 'You can review the artwork in your archived section and make any necessary updates before resubmitting.';
            break;
        case 'flag':
            mainMessage = 'Your artwork has been flagged for review by our moderation team.';
            actionDescription = 'This action was taken to ensure content quality and compliance with our community guidelines.';
            nextSteps = 'Our team will review your artwork and contact you if any action is required. You can check the status in your media library.';
            break;
        case 'unflag':
            mainMessage = 'Good news! Your artwork has been reviewed and restored.';
            actionDescription = 'Your artwork is now published and visible to all users.';
            nextSteps = 'Your artwork is live and available for purchase.';
            break;
        case 'remove':
            mainMessage = 'Your artwork has been removed from our platform.';
            actionDescription = 'This action was taken due to a violation of our terms of service or community guidelines.';
            nextSteps = 'If you believe this was done in error, please contact our support team for assistance.';
            break;
        case 'archive':
            mainMessage = 'Your artwork has been archived.';
            actionDescription = 'Your artwork is no longer visible to the public but remains in your media library.';
            nextSteps = 'You can unarchive the artwork at any time from your media library.';
            break;
        default:
            mainMessage = `Your artwork status has been updated to ${status}.`;
            actionDescription = `The status change: ${actionLabel}`;
            nextSteps = 'You can check the updated status in your media library.';
    }

    return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>Artwork Status Update</title>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 10px 10px 0 0; }
                .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px; }
                .highlight { background: #e8f4fd; padding: 15px; border-left: 4px solid #2196F3; margin: 20px 0; }
                .artwork-list { background: white; padding: 15px; border-radius: 5px; margin: 15px 0; }
                .artwork-item { padding: 10px; border-bottom: 1px solid #eee; display: flex; align-items: center; gap: 15px; }
                .artwork-item:last-child { border-bottom: none; }
                .artwork-image { width: 120px; height: 120px; object-fit: cover; border-radius: 8px; border: 2px solid #e0e0e0; }
                .footer { text-align: center; margin-top: 30px; color: #666; font-size: 14px; }
                .btn { display: inline-block; background: #2196F3; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; margin: 10px 0; }
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>🎨 Artwork Status Update</h1>
                    <p>${actionLabel}</p>
                </div>
                <div class="content">
                    <h2>Hello ${escapeHtml(artistName)},</h2>
                    
                    
                    <p>${mainMessage}</p>
                    
                    <div class="highlight">
                        <h3>📋 Status Update Details</h3>
                        <p><strong>Action:</strong> ${actionLabel}</p>
                        <p><strong>Status:</strong> ${status.charAt(0).toUpperCase() + status.slice(1)}</p>
                        <p><strong>Artwork${isSingle ? '' : 's'}:</strong> ${escapeHtml(artworkTitle)}</p>
                    </div>
                    
                    <p>${actionDescription}</p>
                    
                    ${reason && ['reject', 'flag', 'remove', 'archive'].includes(action.toLowerCase()) ? `
                        <div class="highlight" style="background: #fff3cd; border-left-color: #ffc107; margin: 20px 0;">
                            <h3 style="color: #856404; margin-top: 0;">📝 Admin Reason</h3>
                            <p style="color: #856404; margin-bottom: 0; white-space: pre-wrap;">${escapeHtml(reason)}</p>
                        </div>
                    ` : ''}
                    
                    <p><strong>Next Steps:</strong> ${nextSteps}</p>
                    
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="${process.env.APP_URL || 'https://lucid-ai-phi.vercel.app'}/artist/media-library" class="btn">View My Media Library</a>
                       
                    </div>
                    
                    <p>If you have any questions or concerns about this status change, please don't hesitate to contact our support team.</p>
                    
                    <p>Best regards,<br>The Lucid Art Intelligence Team</p>
                </div>
                <div class="footer">
                    <p>© ${new Date().getFullYear()} Lucid Art Intelligence. All rights reserved.</p>
                    <p>This is an automated notification. Please do not reply to this email.</p>
                </div>
            </div>
        </body>
        </html>
    `;
};

/**
 * Generate notification message
 */
const generateNotificationMessage = (action: string, artworkCount: number, reason?: string): string => {
    const actionLabel = getActionLabel(action);
    let message = '';
    if (artworkCount === 1) {
        message = `Your artwork has been ${actionLabel.toLowerCase()}.`;
    } else {
        message = `${artworkCount} of your artworks have been ${actionLabel.toLowerCase()}.`;
    }

    // Append reason if provided for actions that require it
    if (reason && ['reject', 'flag', 'remove', 'archive'].includes(action.toLowerCase())) {
        message += ` Reason: ${reason}`;
    }

    return message;
};

/**
 * Send email and notification to artist when artwork status changes
 */
export const sendArtworkStatusChangeNotification = async (
    artistId: string,
    statusChangeInfo: StatusChangeInfo
): Promise<void> => {
    try {
        // Get user information
        const user = await User.findById(artistId).select('email username').lean();
        if (!user) {
            console.warn(`User not found for artistId: ${artistId}`);
            return;
        }

        const { email, username } = user;
        if (!email) {
            console.warn(`No email found for user: ${artistId}`);
            return;
        }

        // Create notification
        const notificationType = getNotificationType(statusChangeInfo.action);
        const notificationMessage = generateNotificationMessage(
            statusChangeInfo.action,
            statusChangeInfo.artworkCount,
            statusChangeInfo.reason
        );

        // Get the first artwork's image URL for the notification (if available)
        const notificationImageUrl = statusChangeInfo.artworks.length > 0
            ? statusChangeInfo.artworks[0].imageUrl
            : undefined;

        await Notification.create({
            userId: artistId,
            type: notificationType,
            message: notificationMessage,
            imageUrl: notificationImageUrl,
            read: false
        });

        // Determine email preference category based on notification type
        // 'flagged' notifications -> 'artworkFlagged', others -> 'systemUpdates'
        const emailCategory = notificationType === 'flagged' ? 'artworkFlagged' : 'systemUpdates';

        // Check if user has email notifications enabled for this category
        const shouldSendEmail = await shouldSendNotification(
            new Types.ObjectId(artistId),
            'email',
            emailCategory
        );

        // Send email only if user has enabled email notifications for this category
        if (shouldSendEmail) {
            const emailSubject = getEmailSubject(statusChangeInfo.action, statusChangeInfo.artworkCount);
            const emailContent = generateEmailContent(
                username || email,
                statusChangeInfo.action,
                statusChangeInfo.status,
                statusChangeInfo.artworks,
                statusChangeInfo.reason
            );

            await sendEmailViaBrevo({
                toEmail: email,
                toName: username || email,
                subject: emailSubject,
                htmlContent: emailContent
            });

            console.log(`Artwork status change email sent to ${email} for ${statusChangeInfo.artworkCount} artwork(s)`);
        } else {
            console.log(`Email notification skipped for ${email} - user has disabled ${emailCategory} email notifications`);
        }

        console.log(`Artwork status change notification sent to ${email} for ${statusChangeInfo.artworkCount} artwork(s)`);
    } catch (error) {
        console.error(`Failed to send artwork status change notification to artist ${artistId}:`, error);
        // Don't throw error to avoid breaking the main flow
        console.warn('Email/notification failed, but artwork status update will continue');
    }
};

/**
 * Send notifications for multiple artists (bulk operations)
 */
export const sendBulkArtworkStatusChangeNotifications = async (
    artistArtworksMap: Map<string, ArtworkInfo[]>,
    action: string,
    status: string,
    reason?: string
): Promise<void> => {
    const promises: Promise<void>[] = [];

    for (const [artistId, artworks] of artistArtworksMap.entries()) {
        const statusChangeInfo: StatusChangeInfo = {
            action,
            status,
            artworkCount: artworks.length,
            artworks,
            reason
        };
        promises.push(sendArtworkStatusChangeNotification(artistId, statusChangeInfo));
    }

    // Execute all notifications in parallel, but don't fail if one fails
    await Promise.allSettled(promises);
};


