import mongoose, { Schema, Document, Model } from 'mongoose';

// User Behavior Tracking for Luci AI personalization
interface IUserBehavior {
  userId: string;
  role: 'artist' | 'buyer' | 'guest';

  // Behavioral Data
  artworkViews: Array<{
    artworkId: string;
    timestamp: Date;
    duration?: number; // seconds spent viewing
    source?: string; // where they came from
  }>;

  searches: Array<{
    query: string;
    filters?: Record<string, any>;
    resultsCount?: number;
    timestamp: Date;
  }>;

  clicks: Array<{
    type: 'artwork' | 'artist' | 'project' | 'category' | 'tag';
    targetId: string;
    timestamp: Date;
    context?: string; // where the click happened
  }>;

  cartActions: Array<{
    action: 'add' | 'remove' | 'update' | 'checkout_started' | 'checkout_completed';
    artworkId?: string;
    timestamp: Date;
    metadata?: Record<string, any>;
  }>;

  luciInteractions: Array<{
    intent: string;
    query: string;
    response?: string;
    satisfaction?: 'positive' | 'negative' | 'neutral';
    emotion?: string; // Detected user emotion
    toneUsed?: string; // Tone applied to response
    timestamp: Date;
  }>;

  // Preferences learned over time
  preferences: {
    favoriteCategories: string[];
    favoriteStyles: string[];
    favoriteMoods: string[];
    priceRange: {
      min: number;
      max: number;
    };
    preferredLicenseTypes: string[];
    interactionStyle: 'professional' | 'casual' | 'friendly' | 'sassy'; // Luci's tone preference
  };

  // Engagement metrics
  metrics: {
    totalVisits: number;
    totalTimeSpent: number; // in seconds
    averageSessionDuration: number;
    lastVisit: Date;
    visitFrequency: 'daily' | 'weekly' | 'monthly' | 'rare';
    engagementScore: number; // 0-100
  };

  // AI-generated insights
  insights: {
    userPersona?: 'explorer' | 'collector' | 'casual_browser' | 'power_buyer';
    buyingIntent?: 'high' | 'medium' | 'low';
    artPreferences?: string;
    predictedNextAction?: string;
    lastUpdated?: Date;
  };
}

export interface IUserBehaviorDocument extends IUserBehavior, Document {}

const UserBehaviorSchema = new Schema<IUserBehaviorDocument>({
  userId: { type: String, required: true },
  role: { type: String, enum: ['artist', 'buyer', 'guest'], required: true },

  artworkViews: [{
    artworkId: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    duration: { type: Number },
    source: { type: String }
  }],

  searches: [{
    query: { type: String, required: true },
    filters: { type: Schema.Types.Mixed },
    resultsCount: { type: Number },
    timestamp: { type: Date, default: Date.now }
  }],

  clicks: [{
    type: { type: String, enum: ['artwork', 'artist', 'project', 'category', 'tag'], required: true },
    targetId: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    context: { type: String }
  }],

  cartActions: [{
    action: { type: String, enum: ['add', 'remove', 'update', 'checkout_started', 'checkout_completed'], required: true },
    artworkId: { type: String },
    timestamp: { type: Date, default: Date.now },
    metadata: { type: Schema.Types.Mixed }
  }],

  luciInteractions: [{
    intent: { type: String },
    query: { type: String, required: true },
    response: { type: String },
    satisfaction: { type: String, enum: ['positive', 'negative', 'neutral'] },
    emotion: { type: String }, // Detected user emotion
    toneUsed: { type: String }, // Tone applied to response
    timestamp: { type: Date, default: Date.now }
  }],

  preferences: {
    favoriteCategories: { type: [String], default: [] },
    favoriteStyles: { type: [String], default: [] },
    favoriteMoods: { type: [String], default: [] },
    priceRange: {
      min: { type: Number, default: 0 },
      max: { type: Number, default: 10000 }
    },
    preferredLicenseTypes: { type: [String], default: [] },
    interactionStyle: { type: String, enum: ['professional', 'casual', 'friendly', 'sassy'], default: 'friendly' }
  },

  metrics: {
    totalVisits: { type: Number, default: 0 },
    totalTimeSpent: { type: Number, default: 0 },
    averageSessionDuration: { type: Number, default: 0 },
    lastVisit: { type: Date, default: Date.now },
    visitFrequency: { type: String, enum: ['daily', 'weekly', 'monthly', 'rare'], default: 'rare' },
    engagementScore: { type: Number, default: 0, min: 0, max: 100 }
  },

  insights: {
    userPersona: { type: String, enum: ['explorer', 'collector', 'casual_browser', 'power_buyer'] },
    buyingIntent: { type: String, enum: ['high', 'medium', 'low'] },
    artPreferences: { type: String },
    predictedNextAction: { type: String },
    lastUpdated: { type: Date }
  }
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
UserBehaviorSchema.index({ userId: 1 }, { unique: true });
UserBehaviorSchema.index({ role: 1 });
UserBehaviorSchema.index({ 'metrics.lastVisit': -1 });
UserBehaviorSchema.index({ 'metrics.engagementScore': -1 });
UserBehaviorSchema.index({ 'insights.userPersona': 1 });

const UserBehaviorModel: Model<IUserBehaviorDocument> =
  mongoose.models.UserBehavior || mongoose.model<IUserBehaviorDocument>('UserBehavior', UserBehaviorSchema);

export default UserBehaviorModel;
export type { IUserBehavior };
