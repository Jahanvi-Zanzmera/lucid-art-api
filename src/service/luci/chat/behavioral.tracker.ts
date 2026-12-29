import UserBehaviorModel from "../../../model/userBehavior.model";
import { luciMessageService } from "../message.service";
import { SessionManager } from "./session.manager";
import { IntentResult } from "./types";

export const BehavioralTracker = {
  async trackInteraction(
    userId: string, 
    intent: IntentResult, 
    query: string, 
    response: string,
    emotion?: { detectedEmotion: string; confidence: number; suggestedTone: string },
    additionalMetadata?: {
      userRole?: string;
      threadId?: string;
      sassinessLevel?: string;
      ragContextUsed?: boolean;
      adminQueryType?: string;
    }
  ) {
    try {
      // Save to persistent message storage
      const session = SessionManager.sessions.get(userId);
      const userRole = (additionalMetadata?.userRole || session?.role || 'visitor') as 'artist' | 'buyer' | 'admin' | 'visitor';
      const threadId = additionalMetadata?.threadId || await luciMessageService.getOrCreateThread(userId);

      // Save user message
      await luciMessageService.saveMessage({
        userId,
        userRole,
        threadId,
        role: 'user',
        content: query,
        metadata: {
          intent: intent.intent,
        },
      });

      // Save assistant response
      await luciMessageService.saveMessage({
        userId,
        userRole,
        threadId,
        role: 'assistant',
        content: response,
        metadata: {
          intent: intent.intent,
          emotion: emotion?.detectedEmotion,
          sassinessLevel: additionalMetadata?.sassinessLevel,
          ragContextUsed: additionalMetadata?.ragContextUsed,
          adminQueryType: additionalMetadata?.adminQueryType,
        },
      });

      // Also persist session periodically
      if (session && session.interactionCount % 5 === 0) {
        await SessionManager.persistSession(userId);
      }

      // Original behavior tracking
      const update: any = {
        $push: {
          luciInteractions: {
            intent: intent.intent,
            query,
            response: response.substring(0, 500), // Truncate long responses
            timestamp: new Date(),
            ...(emotion && { emotion: emotion.detectedEmotion, toneUsed: emotion.suggestedTone })
          }
        },
        $inc: { 'metrics.totalVisits': 1 },
        $set: { 'metrics.lastVisit': new Date() }
      };

      // Track emotion patterns for tone preference learning
      if (emotion) {
        // Learn user's preferred interaction style based on their emotions
        // If user responds positively to certain tones, adapt
        update.$set = {
          ...update.$set,
          'lastEmotionDetected': emotion.detectedEmotion,
          'lastEmotionConfidence': emotion.confidence
        };
      }

      await UserBehaviorModel.findOneAndUpdate(
        { userId },
        update,
        { upsert: true }
      );
    } catch (error) {
      console.error('[Behavioral Tracker Error]', error);
    }
  },

  async updateTonePreference(userId: string, preferredStyle: 'professional' | 'casual' | 'friendly' | 'sassy') {
    try {
      await UserBehaviorModel.findOneAndUpdate(
        { userId },
        { $set: { 'preferences.interactionStyle': preferredStyle } },
        { upsert: true }
      );
    } catch (error) {
      console.error('[Tone Preference Update Error]', error);
    }
  },

  async trackSearch(userId: string, query: string, resultsCount?: number) {
    try {
      await UserBehaviorModel.findOneAndUpdate(
        { userId },
        {
          $push: {
            searches: {
              query,
              resultsCount,
              timestamp: new Date()
            }
          }
        },
        { upsert: true }
      );
    } catch (error) {
      console.error('[Search Tracking Error]', error);
    }
  },
  

  async updatePreferences(userId: string, updates: any) {
    try {
      await UserBehaviorModel.findOneAndUpdate(
        { userId },
        { $set: { preferences: updates } },
        { upsert: true }
      );
    } catch (error) {
      console.error('[Preference Update Error]', error);
    }
  },

  async getUserBehavior(userId: string) {
    try {
      return await UserBehaviorModel.findOne({ userId });
    } catch (error) {
      console.error('[Get Behavior Error]', error);
      return null;
    }
  }
};
