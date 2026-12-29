import mongoose, { Schema, Document, Model } from 'mongoose';

/**
 * LuciMessage Model - Persistent conversation storage
 * Stores all chat messages for long-term memory and context retrieval
 */
interface ILuciMessage {
    userId: string;                                              // Required - links to User
    userRole: 'artist' | 'buyer' | 'admin' | 'visitor';         // Added 'admin' role
    threadId: string;                                            // Conversation thread identifier
    role: 'user' | 'assistant';                                  // Message sender
    content: string;                                             // Message content
    timestamp: Date;
    
    // Extended metadata for analytics and context
    metadata?: {
        toolsUsed?: string[];           // Tools used to generate response
        confidence?: number;            // Response confidence score
        currentPage?: string;           // Page user was on
        intent?: string;                // Classified intent
        emotion?: string;               // Detected user emotion
        tokensUsed?: number;            // Token count for cost tracking
        responseTime?: number;          // Response latency in ms
        ragContextUsed?: boolean;       // Whether RAG was used
        adminQueryType?: string;        // Admin-specific query classification
        sassinessLevel?: string;        // Sassiness level used
    };
    
    // Session linking
    sessionId?: string;                 // Link messages to sessions
    
    // Archival for memory management
    isArchived?: boolean;               // Soft archive for old messages
    summary?: string;                   // AI-generated summary (for archived batches)
}

interface ILuciMessageDocument extends ILuciMessage, Document { }

const LuciMessageSchema = new Schema<ILuciMessageDocument>({
    userId: { type: String, required: true },
    userRole: { 
        type: String, 
        enum: ['artist', 'buyer', 'admin', 'visitor'],
        required: true 
    },
    threadId: { type: String, required: true, index: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    timestamp: { type: Date, default: Date.now, index: true },
    
    metadata: {
        toolsUsed: [String],
        confidence: Number,
        currentPage: String,
        intent: String,
        emotion: String,
        tokensUsed: Number,
        responseTime: Number,
        ragContextUsed: Boolean,
        adminQueryType: String,
        sassinessLevel: String,
    },
    
    sessionId: { type: String, index: true },
    isArchived: { type: Boolean, default: false },
    summary: { type: String },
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

// Indexes for efficient queries
LuciMessageSchema.index({ threadId: 1, timestamp: 1 });
LuciMessageSchema.index({ userId: 1, timestamp: -1 });
LuciMessageSchema.index({ userId: 1, threadId: 1 });
LuciMessageSchema.index({ userId: 1, isArchived: 1, timestamp: -1 });
LuciMessageSchema.index({ sessionId: 1, timestamp: 1 });

// Text index for searching conversation content
LuciMessageSchema.index({ content: 'text' });

const LuciMessageModel: Model<ILuciMessageDocument> = mongoose.models.LuciMessage || mongoose.model<ILuciMessageDocument>('LuciMessage', LuciMessageSchema);

export default LuciMessageModel;
export type { ILuciMessage, ILuciMessageDocument };

