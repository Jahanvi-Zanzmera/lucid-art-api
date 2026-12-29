import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import mongoose from 'mongoose';
import LicenseCustomizationRequest from '../../model/license-customization.model';
import User from '../../model/user.model';
import { UpdateLicenseCustomizationStatusBody } from '../../interface/license-customization.interface';
import { renameIdDeep } from '../../service/renameId';
import Notification from '../../model/notification.model';
import { sendEmailViaBrevo } from '../../service/email/brevo';

export const updateLicenseCustomizationRequestStatusController = async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ success: false, message: 'Validation failed', errors: errors.array() });
    }

    try {
        const authUser = (req as any).authUser;
        if (!authUser || authUser.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Only administrators can update license customization requests'
            });
        }

        const { id } = req.params;
        const updateData = req.body as UpdateLicenseCustomizationStatusBody;

        const request = await LicenseCustomizationRequest.findById(id)
            .populate('requesterId', 'email username')
            .lean();

        if (!request) {
            return res.status(404).json({
                success: false,
                message: 'License customization request not found'
            });
        }

        const oldStatus = request.status;
        const newStatus = updateData.status || oldStatus;

        // Update the request document
        const updatedRequest = await LicenseCustomizationRequest.findByIdAndUpdate(
            id,
            {
                ...(updateData.status && { status: updateData.status }),
                ...(updateData.adminNotes !== undefined && { adminNotes: updateData.adminNotes }),
                ...(updateData.requestType && { requestType: updateData.requestType }),
                ...(updateData.priority && { priority: updateData.priority }),
                ...(updateData.artworkId && { artworkId: new mongoose.Types.ObjectId(updateData.artworkId) }),
                ...(updateData.licenseConfigId && { licenseConfigId: new mongoose.Types.ObjectId(updateData.licenseConfigId) }),
                ...(updateData.currentLicenseId && { currentLicenseId: new mongoose.Types.ObjectId(updateData.currentLicenseId) }),
                ...(updateData.payload && {
                    payload: {
                        ...request.payload,
                        ...updateData.payload
                    }
                }),
                adminId: authUser._id,
                respondedAt: new Date()
            },
            { new: true }
        ).populate('requesterId', 'email username').lean();

        // Send notification
        const statusMessage = newStatus === 'approved' ? 'approved' :
            newStatus === 'rejected' ? 'rejected' :
                newStatus === 'completed' ? 'completed' :
                    newStatus === 'in_review' ? 'moved to review' : 'updated';

        await Notification.create({
            userId: request.requesterId,
            type: 'system',
            message: `Your license customization request has been ${statusMessage}.${updateData.adminNotes ? ` Admin notes: ${updateData.adminNotes}` : ''}`
        });

        // Send email if status changed
        if (oldStatus !== newStatus && (request.requesterId as any)?.email) {
            const requester = request.requesterId as any;
            const statusLabels: Record<string, string> = {
                approved: 'Approved',
                rejected: 'Rejected',
                completed: 'Completed',
                in_review: 'In Review',
                pending: 'Pending'
            };

            const emailSubject = `License Customization Request ${statusLabels[newStatus] || 'Updated'}`;
            const emailContent = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <h2>License Customization Request Update</h2>
                    <p>Hello ${requester.username || 'User'},</p>
                    <p>Your license customization request has been <strong>${statusLabels[newStatus] || newStatus}</strong>.</p>
                    ${updateData.adminNotes ? `<p><strong>Admin Notes:</strong><br>${updateData.adminNotes}</p>` : ''}
                    <p>You can view the full details of your request in your account.</p>
                    <p>Best regards,<br>Lucid Art Team</p>
                </div>
            `;

            sendEmailViaBrevo({
                toEmail: requester.email,
                toName: requester.username || requester.email,
                subject: emailSubject,
                htmlContent: emailContent
            }).catch((err) => {
                console.error(`Failed to send email to ${requester.email}:`, err);
            });
        }

        return res.status(200).json({
            success: true,
            message: 'License customization request updated successfully',
            data: renameIdDeep(updatedRequest)
        });
    } catch (error) {
        console.error('Error updating license customization request:', error);
        return res.status(500).json({
            success: false,
            message: 'INTERNAL_SERVER_ERROR'
        });
    }
};


