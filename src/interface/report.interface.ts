import { Types } from 'mongoose';

export type ReportStatus = 'pending' | 'reviewed' | 'resolved' | 'dismissed';
export type ReportReason = 'inappropriate' | 'copyright' | 'spam' | 'violence' | 'nudity' | 'hate_speech' | 'other';

export interface IReport {
    id: string; // mirror of _id
    reporterId: Types.ObjectId; // ref → Users (buyer who reported)
    artworkId: Types.ObjectId; // ref → Artwork
    reason: ReportReason;
    description?: string; // additional details
    status: ReportStatus;
    adminNotes?: string; // admin's response/notes
    reviewedBy?: Types.ObjectId; // ref → Users (admin who reviewed)
    reviewedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}