import mongoose, { Schema, Document, Model } from 'mongoose';

/**
 * LuciSession Model - Persistent session storage
 * Stores session state for continuity across server restarts
 */
interface ILuciSession {
    userId: string;
    userRole: 'artist' | 'buyer' | 'admin' | 'visitor';
    threadId: string;                                    // Current active thread
    
    // Session state
    interactionCount: number;
    lastActive: Date;
    
    // User preferences for Luci
    preferences: {
        sassinessLevel?: 'minimal' | 'general' | 'max';
        interactionStyle?: 'professional' | 'casual' | 'friendly' | 'sassy';
    };
    
    // Context for continuity
    context: {
        artworksViewed: string[];                        // Last 10 artwork IDs viewed
        searches: string[];                              // Last 10 search queries
        lastImageDescription?: string;                   // Last analyzed image description
        lastImageUrl?: string;
        lastVideoDescription?: string;                   // Last analyzed video description
        lastVideoUrl?: string;
    };
    
    // Memory for long-term personalization
    memory: {
        lastSummary?: string;                           // Summary of last conversation
        keyFacts?: string[];                            // Extracted facts about user
        frequentTopics?: string[];                      // Topics user frequently asks about
        lastTopics?: string[];                          // Topics from last session
    };
    
    // Session lifecycle
    isActive: boolean;
    expiresAt?: Date;                                   // Optional expiration
}

interface ILuciSessionDocument extends ILuciSession, Document { }

const LuciSessionSchema = new Schema<ILuciSessionDocument>({
    userId: { type: String, required: true },
    userRole: { 
        type: String, 
        enum: ['artist', 'buyer', 'admin', 'visitor'],
        required: true 
    },
    threadId: { type: String, required: true, index: true },
    
    interactionCount: { type: Number, default: 0 },
    lastActive: { type: Date, default: Date.now },
    
    preferences: {
        sassinessLevel: { 
            type: String, 
            enum: ['minimal', 'general', 'max'],
            default: 'general'
        },
        interactionStyle: { 
            type: String, 
            enum: ['professional', 'casual', 'friendly', 'sassy'],
            default: 'friendly'
        },
    },
    
    context: {
        artworksViewed: { type: [String], default: [] },
        searches: { type: [String], default: [] },
        lastImageDescription: { type: String },
        lastImageUrl: { type: String },
        lastVideoDescription: { type: String },
        lastVideoUrl: { type: String },
    },
    
    memory: {
        lastSummary: { type: String },
        keyFacts: { type: [String], default: [] },
        frequentTopics: { type: [String], default: [] },
        lastTopics: { type: [String], default: [] },
    },
    
    isActive: { type: Boolean, default: true },
    expiresAt: { type: Date },
}, {
    timestamps: true,
    toJSON: {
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
    }
});

// Indexes
LuciSessionSchema.index({ userId: 1 }, { unique: true });
LuciSessionSchema.index({ lastActive: -1 });
LuciSessionSchema.index({ isActive: 1, lastActive: -1 });
LuciSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

const LuciSessionModel: Model<ILuciSessionDocument> = 
    mongoose.models.LuciSession || 
    mongoose.model<ILuciSessionDocument>('LuciSession', LuciSessionSchema);

export default LuciSessionModel;
export type { ILuciSession, ILuciSessionDocument };
