import { withPublicAssets } from '../artwork/publicAssets';
import mongoose from 'mongoose';
import ArtworkModel from '../../model/artwork.model';
import UserBehaviorModel from '../../model/userBehavior.model';
import CartModel from '../../model/cart.model';
import PaymentModel from '../../model/payment.model';

// ============================================================================
// RECOMMENDATION ENGINE - Hybrid (Content + Collaborative + Behavioral)
// ============================================================================

interface RecommendationResult {
  artworkId: string;
  score: number;
  reason: string;
  artwork?: any;
}

export const RecommendationEngine = {
  /**
   * Get personalized artwork recommendations for a user
   */
  async getRecommendations(
    userId: string,
    options?: {
      limit?: number;
      includeArtworkData?: boolean;
      excludeOwned?: boolean;
    }
  ): Promise<RecommendationResult[]> {
    const { limit = 10, includeArtworkData = true, excludeOwned = true } = options || {};

    try {
      // Get user behavior data
      const userBehavior = await UserBehaviorModel.findOne({ userId });

      if (!userBehavior) {
        // No behavior data - return trending/popular artworks
        return await this.getTrendingArtworks(limit, includeArtworkData);
      }

      // Combine multiple recommendation strategies
      const [
        contentBased,
        collaborativeBased,
        behavioralBased,
        trending
      ] = await Promise.all([
        this.getContentBasedRecommendations(userBehavior, limit),
        this.getCollaborativeRecommendations(userBehavior, limit),
        this.getBehavioralRecommendations(userBehavior, limit),
        this.getTrendingArtworks(Math.ceil(limit / 2), false)
      ]);

      // Merge and score all recommendations
      const allRecommendations = [
        ...contentBased.map(r => ({ ...r, weight: 0.4 })),
        ...collaborativeBased.map(r => ({ ...r, weight: 0.3 })),
        ...behavioralBased.map(r => ({ ...r, weight: 0.2 })),
        ...trending.map(r => ({ ...r, weight: 0.1 }))
      ];

      // Deduplicate and combine scores
      const scoreMap = new Map<string, { score: number; reasons: string[] }>();

      allRecommendations.forEach(rec => {
        const existing = scoreMap.get(rec.artworkId);
        const weightedScore = rec.score * rec.weight;

        if (existing) {
          existing.score += weightedScore;
          existing.reasons.push(rec.reason);
        } else {
          scoreMap.set(rec.artworkId, {
            score: weightedScore,
            reasons: [rec.reason]
          });
        }
      });

      // Convert to array and sort by score
      let recommendations = Array.from(scoreMap.entries())
        .map(([artworkId, data]) => ({
          artworkId,
          score: data.score,
          reason: data.reasons[0] // Use primary reason
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      // Exclude owned artworks if requested
      if (excludeOwned) {
        const ownedArtworkIds = await this.getUserOwnedArtworks(userId);
        recommendations = recommendations.filter(r => !ownedArtworkIds.includes(r.artworkId));
      }

      // Fetch artwork data if requested
      if (includeArtworkData) {
        const artworkIds = recommendations.map(r => new mongoose.Types.ObjectId(r.artworkId));
        const artworks = await ArtworkModel.find({ _id: { $in: artworkIds }, status: 'published' }).lean();

        const artworkMap = new Map(artworks.map(a => [a._id.toString(), withPublicAssets(a)]));

        recommendations = recommendations
          .map(r => ({
            ...r,
            artwork: artworkMap.get(r.artworkId)
          }))
          .filter(r => r.artwork); // Remove if artwork not found
      }

      return recommendations;
    } catch (error) {
      console.error('[Recommendation Engine Error]', error);
      return await this.getTrendingArtworks(limit, includeArtworkData);
    }
  },

  /**
   * Content-based recommendations (similar artworks based on metadata)
   */
  async getContentBasedRecommendations(
    userBehavior: any,
    limit: number
  ): Promise<RecommendationResult[]> {
    try {
      const { favoriteCategories, favoriteStyles, favoriteMoods } = userBehavior.preferences;

      const query: any = { status: 'published' };
      const orConditions: any[] = [];

      if (favoriteCategories?.length) {
        orConditions.push({ categories: { $in: favoriteCategories } });
      }
      if (favoriteStyles?.length) {
        orConditions.push({ style: { $in: favoriteStyles } });
      }
      if (favoriteMoods?.length) {
        orConditions.push({ mood: { $in: favoriteMoods } });
      }

      if (orConditions.length) {
        query.$or = orConditions;
      }

      const artworks = await ArtworkModel
        .find(query)
        .limit(limit * 2)
        .lean();

      return artworks.map(artwork => ({
        artworkId: artwork._id.toString(),
        score: this.calculateContentScore(artwork, userBehavior.preferences),
        reason: 'Matches your favorite styles and categories'
      }));
    } catch (error) {
      console.error('[Content-Based Error]', error);
      return [];
    }
  },

  /**
   * Collaborative filtering (what similar users liked)
   */
  async getCollaborativeRecommendations(
    userBehavior: any,
    limit: number
  ): Promise<RecommendationResult[]> {
    try {
      // Find similar users based on preferences
      const similarUsers = await UserBehaviorModel
        .find({
          userId: { $ne: userBehavior.userId },
          role: userBehavior.role,
          'preferences.favoriteCategories': { $in: userBehavior.preferences.favoriteCategories }
        })
        .limit(20)
        .lean();

      if (!similarUsers.length) return [];

      // Get artworks viewed by similar users
      const viewedArtworkIds = new Set<string>();
      similarUsers.forEach(user => {
        user.artworkViews?.forEach((view: any) => {
          viewedArtworkIds.add(view.artworkId);
        });
      });

      // Exclude artworks already viewed by current user
      const userViewedIds = new Set(
        userBehavior.artworkViews?.map((v: any) => v.artworkId) || []
      );

      const recommendedIds = Array.from(viewedArtworkIds)
        .filter(id => !userViewedIds.has(id))
        .slice(0, limit);

      return recommendedIds.map(artworkId => ({
        artworkId,
        score: 0.8,
        reason: 'Popular with users with similar tastes'
      }));
    } catch (error) {
      console.error('[Collaborative Error]', error);
      return [];
    }
  },

  /**
   * Behavioral recommendations (based on recent actions)
   */
  async getBehavioralRecommendations(
    userBehavior: any,
    limit: number
  ): Promise<RecommendationResult[]> {
    try {
      // Get recently viewed artwork IDs
      const recentViews = userBehavior.artworkViews
        ?.slice(-5)
        ?.map((v: any) => new mongoose.Types.ObjectId(v.artworkId)) || [];

      if (!recentViews.length) return [];

      // Find similar artworks
      const recentArtworks = await ArtworkModel.find({ _id: { $in: recentViews } }).lean();

      const categories = new Set<string>();
      const styles = new Set<string>();
      const moods = new Set<string>();

      recentArtworks.forEach(artwork => {
        artwork.categories?.forEach((c: string) => categories.add(c));
        artwork.style?.forEach((s: string) => styles.add(s));
        artwork.mood?.forEach((m: string) => moods.add(m));
      });

      // Find similar artworks
      const similarArtworks = await ArtworkModel
        .find({
          _id: { $nin: recentViews },
          status: 'published',
          $or: [
            { categories: { $in: Array.from(categories) } },
            { style: { $in: Array.from(styles) } },
            { mood: { $in: Array.from(moods) } }
          ]
        })
        .limit(limit)
        .lean();

      return similarArtworks.map(artwork => ({
        artworkId: artwork._id.toString(),
        score: 0.85,
        reason: 'Similar to artworks you recently viewed'
      }));
    } catch (error) {
      console.error('[Behavioral Error]', error);
      return [];
    }
  },

  /**
   * Get trending artworks (high views, recent, popular)
   */
  async getTrendingArtworks(
    limit: number,
    includeArtworkData: boolean
  ): Promise<RecommendationResult[]> {
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const artworks = await ArtworkModel
        .find({
          status: 'published',
          createdAt: { $gte: sevenDaysAgo }
        })
        .sort({ viewsCount: -1, savesCount: -1 })
        .limit(limit)
        .lean();

      return artworks.map(artwork => ({
        artworkId: artwork._id.toString(),
        score: 0.7,
        reason: 'Trending this week',
        ...(includeArtworkData && { artwork: withPublicAssets(artwork) })
      }));
    } catch (error) {
      console.error('[Trending Error]', error);
      return [];
    }
  },

  /**
   * Get user's owned/purchased artworks
   */
  async getUserOwnedArtworks(userId: string): Promise<string[]> {
    try {
      const payments = await PaymentModel
        .find({ buyerId: userId, status: 'completed' })
        .distinct('artworkId');

      return payments.map(id => id.toString());
    } catch (error) {
      return [];
    }
  },

  /**
   * Calculate content similarity score
   */
  calculateContentScore(artwork: any, preferences: any): number {
    let score = 0.5; // Base score

    // Category match
    const categoryMatch = artwork.categories?.some((c: string) =>
      preferences.favoriteCategories?.includes(c)
    );
    if (categoryMatch) score += 0.2;

    // Style match
    const styleMatch = artwork.style?.some((s: string) =>
      preferences.favoriteStyles?.includes(s)
    );
    if (styleMatch) score += 0.2;

    // Mood match
    const moodMatch = artwork.mood?.some((m: string) =>
      preferences.favoriteMoods?.includes(m)
    );
    if (moodMatch) score += 0.1;

    return Math.min(score, 1.0);
  },

  /**
   * Get artist recommendations (for buyers to follow)
   */
  async getArtistRecommendations(
    userId: string,
    limit: number = 5
  ): Promise<any[]> {
    try {
      const userBehavior = await UserBehaviorModel.findOne({ userId });
      if (!userBehavior) return [];

      // Get artists of artworks user viewed
      const viewedArtworkIds = userBehavior.artworkViews
        ?.map((v: any) => new mongoose.Types.ObjectId(v.artworkId)) || [];

      const viewedArtworks = await ArtworkModel
        .find({ _id: { $in: viewedArtworkIds } })
        .distinct('artistId');

      // Find similar artists based on their artwork styles
      const recommendedArtists = await ArtworkModel.aggregate([
        {
          $match: {
            status: 'published',
            artistId: { $nin: viewedArtworks }
          }
        },
        {
          $group: {
            _id: '$artistId',
            artworkCount: { $sum: 1 },
            totalViews: { $sum: '$viewsCount' },
            totalSaves: { $sum: '$savesCount' }
          }
        },
        {
          $sort: { totalViews: -1, artworkCount: -1 }
        },
        {
          $limit: limit
        }
      ]);

      return recommendedArtists;
    } catch (error) {
      console.error('[Artist Recommendation Error]', error);
      return [];
    }
  }
};

export default RecommendationEngine;
