import mongoose, { Schema, Document, Model } from 'mongoose';
import { IProject, ProjectStatus } from '@interface/project.interface';

interface IProjectDocument extends Omit<IProject, 'id'>, Document { }

const ProjectSchema = new Schema<IProjectDocument>({
    artistId: { type: Schema.Types.ObjectId, ref: 'User', required: true } as any,
    title: { type: String, required: true, trim: true },
    description: { type: String },
    categories: { type: [String], default: [] },
    tags: { type: [String], default: [] },
    artworkIds: [{ type: Schema.Types.ObjectId, ref: 'Artwork', required: true }],
    coverArtworkId: { type: Schema.Types.ObjectId, ref: 'Artwork' },
    coverImage: {
        key: { type: String },
        url: { type: String },
        mimeType: { type: String },
        width: { type: Number },
        height: { type: Number },
        sizeBytes: { type: Number },
        originalFilename: { type: String }
    },
    status: { type: String, enum: ['draft', 'published', 'archived'] satisfies ProjectStatus[], default: 'draft', required: true },
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_doc: any, ret: any) => {
            if (ret && ret._id) {
                ret.id = ret._id.toString();
                delete ret._id;
            }
            if (ret && ('__v' in ret)) {
                delete ret.__v;
            }
            return ret;
        }
    },
    toObject: { virtuals: true }
});

// Indexes: avoid compound on array-array; single-field indexes only
ProjectSchema.index({ artistId: 1, status: 1 });
ProjectSchema.index({ status: 1 });
ProjectSchema.index({ categories: 1 });
ProjectSchema.index({ tags: 1 });
ProjectSchema.index({ createdAt: -1 });

try { (ProjectSchema as any).index({ title: 'text', description: 'text' }); } catch { }

const ProjectModel: Model<IProjectDocument> = mongoose.models.Project || mongoose.model<IProjectDocument>('Project', ProjectSchema);

export default ProjectModel;

