import { Request, Response } from "express";
import OpenAI from "openai";
import { qdrantService } from "../../service/qdrant/qdrant.service";
import mongoose from "mongoose";
import UserBehaviorModel from "../../model/userBehavior.model";
import RecommendationEngine from "../../service/luci/recommendation.engine";
import ToneEngine from "../../service/luci/tone.engine";
import AutoSyncEngine from "../../service/luci/auto-sync.engine";
import SassinessEngine, { SassinessLevel } from "../../service/luci/sassiness.engine";
import LuciPreferences from "../../model/luciPreferences.model";
import { getImageDescription, analyzeImageFromUrl, getVideoDescription, analyzeVideoFromUrl } from "../../service/aws/rekognitionService";
import axios from "axios";

// ============================================================================
// NEW IMPORTS - Persistent Memory & Admin Services
// ============================================================================
import { luciMessageService } from "../../service/luci/message.service";
import { sessionPersistenceService, SessionData as PersistentSessionData } from "../../service/luci/session-persistence.service";
import { 
  adminIntentClassifier, 
  adminQueryHandler, 
  getAdminSystemPrompt, 
  getAdminGreeting,
  ADMIN_QUICK_ACTIONS 
} from "../../service/luci/admin";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ============================================================================
// TYPES
// ============================================================================
interface ChatRequest {
  message: string;
  userId: string;
  role?: "artist" | "buyer" | "guest";
  sessionId?: string;
  stream?: boolean;
  includeHistory?: boolean;
  useRAG?: boolean;
  imageUrl?: string; // URL of the uploaded image
  imageBase64?: string; // Base64 encoded image
  videoUrl?: string; // URL of the uploaded video
  videoBase64?: string; // Base64 encoded video
  sassinessLevel?: SassinessLevel; // User's preferred sassiness level
}

interface IntentResult {
  intent: "artist_help" | "buyer_help" | "analytics" | "recommendation" | "data_query" | "image_category" | "image_title" | "image_description" | "artwork_search" | "navigation" | "personal_data" | "general";
  confidence: number;
  entities: Record<string, any>;
}

interface BehaviorUpdate {
  type: 'artwork_view' | 'search' | 'click' | 'cart_action' | 'luci_interaction';
  data: any;
}

interface SessionData {
  userId: string;
  role: string;
  history: Array<{ role: string; content: string; timestamp: Date }>;
  artworksViewed: string[];
  searches: string[];
  interactionCount: number;
  lastActive: Date;
  preferences: Record<string, any>;
  lastImageDescription?: string; // Store last analyzed image description for category queries
  lastImageUrl?: string; // Store last image URL
  lastVideoDescription?: string; // Store last analyzed video description
  lastVideoUrl?: string; // Store last video URL
}

// ============================================================================
// SESSION MANAGER - Manages user sessions with MongoDB fallback
// ============================================================================
const SessionManager = {
  sessions: new Map<string, SessionData>(),

  async getSession(userId: string): Promise<SessionData> {
    // Check memory first
    if (this.sessions.has(userId)) {
      const session = this.sessions.get(userId)!;
      session.lastActive = new Date();
      return session;
    }

    // Try to restore from persistent storage (MongoDB)
    try {
      const restoredSession = await sessionPersistenceService.restoreSession(userId);
      if (restoredSession) {
        const session: SessionData = {
          userId: restoredSession.userId,
          role: restoredSession.role,
          history: restoredSession.history,
          artworksViewed: restoredSession.artworksViewed,
          searches: restoredSession.searches,
          interactionCount: restoredSession.interactionCount,
          lastActive: new Date(),
          preferences: restoredSession.preferences,
          lastImageDescription: restoredSession.lastImageDescription,
          lastImageUrl: restoredSession.lastImageUrl,
          lastVideoDescription: restoredSession.lastVideoDescription,
          lastVideoUrl: restoredSession.lastVideoUrl,
        };
        this.sessions.set(userId, session);
        console.log(`[SessionManager] Restored session for user ${userId} with ${session.history.length} messages`);
        return session;
      }
    } catch (error) {
      console.error('[SessionManager] Error restoring session:', error);
    }

    // Try to get user data from MongoDB
    let userData: any = null;
    try {
      const User = mongoose.model("User");
      userData = await User.findById(userId).lean();
    } catch {}

    // Create new session
    const session: SessionData = {
      userId,
      role: userData?.role || "guest",
      history: [],
      artworksViewed: [],
      searches: [],
      interactionCount: 0,
      lastActive: new Date(),
      preferences: userData?.preferences || {}
    };

    this.sessions.set(userId, session);
    return session;
  },

  // Persist session to MongoDB (call periodically or on important changes)
  async persistSession(userId: string): Promise<void> {
    const session = this.sessions.get(userId);
    if (session) {
      try {
        await sessionPersistenceService.saveSession(session as PersistentSessionData);
      } catch (error) {
        console.error('[SessionManager] Error persisting session:', error);
      }
    }
  },

  addMessage(userId: string, role: "user" | "assistant", content: string): void {
    const session = this.sessions.get(userId);
    if (session) {
      session.history.push({ role, content, timestamp: new Date() });
      session.interactionCount++;
      if (session.history.length > 30) session.history.shift();
    }
  },

  trackActivity(userId: string, type: string, data: any): void {
    const session = this.sessions.get(userId);
    if (session) {
      if (type === "artwork_view") session.artworksViewed.push(data.artworkId);
      if (type === "search") session.searches.push(data.query);
      session.lastActive = new Date();
    }
  },

  clearSession(userId: string): boolean {
    return this.sessions.delete(userId);
  },

  setLastImageDescription(userId: string, description: string, imageUrl?: string): void {
    const session = this.sessions.get(userId);
    if (session) {
      session.lastImageDescription = description;
      session.lastImageUrl = imageUrl;
    }
  },

  getLastImageDescription(userId: string): string | undefined {
    const session = this.sessions.get(userId);
    return session?.lastImageDescription;
  },

  setLastVideoDescription(userId: string, description: string, videoUrl?: string): void {
    const session = this.sessions.get(userId);
    if (session) {
      session.lastVideoDescription = description;
      session.lastVideoUrl = videoUrl;
    }
  },

  getLastVideoDescription(userId: string): string | undefined {
    const session = this.sessions.get(userId);
    return session?.lastVideoDescription;
  },

  // Clear methods to completely remove descriptions from session
  clearLastImageDescription(userId: string): void {
    const session = this.sessions.get(userId);
    if (session) {
      delete session.lastImageDescription;
      delete session.lastImageUrl;
      console.log(`[SessionManager] Cleared image description for user ${userId}`);
    }
  },

  clearLastVideoDescription(userId: string): void {
    const session = this.sessions.get(userId);
    if (session) {
      delete session.lastVideoDescription;
      delete session.lastVideoUrl;
      console.log(`[SessionManager] Cleared video description for user ${userId}`);
    }
  }
};

// ============================================================================
// BEHAVIORAL TRACKER - Tracks user actions for personalization + Tone
// ============================================================================
const BehavioralTracker = {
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

// ============================================================================
// INTENT CLASSIFIER - Hybrid rule + GPT classification
// ============================================================================
const IntentClassifier = {
  async classify(message: string, session: SessionData): Promise<IntentResult> {
    // Quick rule-based check first
    const lower = message.toLowerCase().trim();

    console.log(`[IntentClassifier] Input message: "${message}" → lowercase: "${lower}"`);

    // PRIORITY 0: Personal data queries - User asking about their own data
    // Must be checked FIRST to avoid conflicts with other intents
    const personalDataKeywords = [
      'my name', 'mera naam', 'mera name', "what's my name", 'whats my name',
      'my bio', 'mera bio', 'my profile', 'mera profile',
      'my artworks', 'mere artworks', 'my artwork', 'meri art',
      'my projects', 'mere projects', 'mera project',
      'my stats', 'mere stats', 'my statistics', 'my analytics',
      'my views', 'mere views', 'kitne views', 'how many views do i have',
      'my sales', 'meri sales', 'my earnings', 'meri earnings', 'meri kamai',
      'my followers', 'mere followers', 'my following',
      'my likes', 'mere likes', 'my favorites', 'mere favorites',
      'who am i', 'main kaun', 'me kaun', 'about me', 'mere baare',
      'my location', 'mera location', 'my email', 'mera email',
      'my username', 'mera username', 'my account', 'mera account',
      'tell me about myself', 'mujhe batao apne baare mein'
    ];

    const isPersonalDataQuery = personalDataKeywords.some(keyword => lower.includes(keyword));
    console.log(`[IntentClassifier] Personal data keywords check: ${isPersonalDataQuery}`);

    if (isPersonalDataQuery) {
      // Determine what type of personal data is being asked
      let dataType = 'profile'; // default
      if (lower.includes('artwork') || lower.includes('art')) dataType = 'artworks';
      else if (lower.includes('project')) dataType = 'projects';
      else if (lower.includes('view') || lower.includes('stats') || lower.includes('analytics')) dataType = 'analytics';
      else if (lower.includes('sale') || lower.includes('earning') || lower.includes('kamai')) dataType = 'sales';
      else if (lower.includes('follower') || lower.includes('following')) dataType = 'followers';
      else if (lower.includes('name') || lower.includes('naam')) dataType = 'name';
      else if (lower.includes('bio')) dataType = 'bio';

      console.log(`[IntentClassifier] → personal_data (dataType: ${dataType})`);
      return {
        intent: "personal_data",
        confidence: 0.99,
        entities: {
          dataType,
          originalQuery: message
        }
      };
    }

    // PRIORITY 1: Description writing query - Check FIRST to avoid conflicts
    // Description is more specific than title, so check it first
    const descriptionKeywords = [
      "description", "discription", "dicrption", "describe",
      "write description", "long description", "long descriptiono",
      "kya description", "description kya", "description batao",
      "description de", "description do", "description genret",
      "what description", "give description", "explain",
      "details", "about this", "is baare mein",
      "bio", "summary", "overview"
    ];

    const isDescriptionQuery = descriptionKeywords.some(keyword => lower.includes(keyword));
    console.log(`[IntentClassifier] Description keywords check: ${isDescriptionQuery}`);

    if (isDescriptionQuery) {
      // Check if there's media context in session
      if (session.lastImageDescription || session.lastVideoDescription) {
        console.log(`[IntentClassifier] → image_description (with media context)`);
        return {
          intent: "image_description",
          confidence: 0.99,
          entities: {
            detected: "description_query",
            hasImageContext: !!session.lastImageDescription,
            hasVideoContext: !!session.lastVideoDescription,
            imageDescription: session.lastImageDescription,
            videoDescription: session.lastVideoDescription
          }
        };
      }
      // User asking for description but no media shared
      console.log(`[IntentClassifier] → image_description (no media context)`);
      return {
        intent: "image_description",
        confidence: 0.95,
        entities: {
          detected: "description_query",
          hasImageContext: false,
          hasVideoContext: false
        }
      };
    }

    // PRIORITY 2: Title suggestion query - Check AFTER description
    // Note: Don't include standalone "name" as it conflicts with personal questions like "my name"
    const titleKeywords = [
      "title", "titel", "heading",
      "suggest title", "title suggest", "suggest name", "name suggest",
      "suggest a name", "name for this", "name for my",
      "kya title", "title kya", "title batao", "title de",
      "title likho", "title likh", "title do",
      "what title", "give title", "give name"
    ];

    const isTitleQuery = titleKeywords.some(keyword => lower.includes(keyword));
    console.log(`[IntentClassifier] Title keywords check: ${isTitleQuery}`);

    if (isTitleQuery) {
      // Check if there's media context in session
      if (session.lastImageDescription || session.lastVideoDescription) {
        return {
          intent: "image_title",
          confidence: 0.99,
          entities: {
            detected: "title_query",
            hasImageContext: !!session.lastImageDescription,
            hasVideoContext: !!session.lastVideoDescription,
            imageDescription: session.lastImageDescription,
            videoDescription: session.lastVideoDescription
          }
        };
      }
      // User asking for title but no media shared
      return {
        intent: "image_title",
        confidence: 0.95,
        entities: {
          detected: "title_query",
          hasImageContext: false,
          hasVideoContext: false
        }
      };
    }

    // PRIORITY 2: Category query - Check BEFORE artwork search
    const categoryKeywords = [
      "category", "categories", "categary", "cetegary", "categorize",
      "which category", "what category", "is category", "tell category",
      "image category", "photo category", "picture category",
      "type of image", "type of art", "art type", "image type",
      "classify", "classification", "genre",
      "what category?", "kya category", "category kya"
    ];

    const isCategoryQuery = categoryKeywords.some(keyword => lower.includes(keyword));
    console.log(`[IntentClassifier] Category keywords check: ${isCategoryQuery}`);

    if (isCategoryQuery) {
      // Check if there's a previous image/video description in session
      if (session.lastImageDescription || session.lastVideoDescription) {
        console.log(`[IntentClassifier] → image_category (with media context)`);
        return {
          intent: "image_category",
          confidence: 0.99,
          entities: {
            detected: "category_query",
            hasImageContext: !!session.lastImageDescription,
            hasVideoContext: !!session.lastVideoDescription,
            imageDescription: session.lastImageDescription,
            videoDescription: session.lastVideoDescription
          }
        };
      }
      // User asking about category but no media shared
      console.log(`[IntentClassifier] → image_category (no media context)`);
      return {
        intent: "image_category",
        confidence: 0.95,
        entities: {
          detected: "category_query",
          hasImageContext: false,
          hasVideoContext: false
        }
      };
    }

    // PRIORITY 3: Navigation/Page URL query - User wants page URLs (NOT artwork links)
    // This must be checked BEFORE artwork_search to avoid false matches on "url" keyword
    const PLATFORM_PAGES = {
      // Authentication pages
      login: { url: "https://luciai-forntend.vercel.app/signin", aliases: ["login", "signin", "sign in", "log in", "login page", "signin page"] },
      signup: { url: "https://luciai-forntend.vercel.app/signup", aliases: ["signup", "sign up", "register", "registration", "create account", "new account", "buyer signup", "buyer sign up", "buyer register"] },
      artistSignup: { url: "https://luciai-forntend.vercel.app/signup-artist", aliases: ["artist signup", "artist sign up", "artist register", "artist registration", "creator signup", "creator sign up", "creator register", "seller signup", "seller sign up", "seller register", "become artist", "become creator", "become seller", "join as artist", "join as creator"] },
      forgotPassword: { url: "https://luciai-forntend.vercel.app/forgot-password", aliases: ["forgot password", "reset password", "password reset", "forget password"] },

      // Main pages
      home: { url: "https://luciai-forntend.vercel.app", aliases: ["home", "homepage", "main page", "landing page", "front page"] },
      explore: { url: "https://luciai-forntend.vercel.app/explore-art", aliases: ["explore", "explore art", "browse art", "gallery", "all art", "artworks"] },

      // Artist pages
      artistDashboard: { url: "https://luciai-forntend.vercel.app/artist/dashboard", aliases: ["artist dashboard", "my dashboard", "artist panel", "seller dashboard", "dashboard", "dashboard page"] },
      artistProfile: { url: "https://luciai-forntend.vercel.app/artist/profile", aliases: ["artist profile", "my profile", "edit profile", "profile settings", "profile", "profile page"] },
      artistUpload: { url: "https://luciai-forntend.vercel.app/artist/upload", aliases: ["upload", "upload artwork", "add artwork", "upload art", "upload page", "artist upload"] },
      artistProjects: { url: "https://luciai-forntend.vercel.app/artist/projects", aliases: ["projects", "my projects", "artist projects"] },
      artistAnalytics: { url: "https://luciai-forntend.vercel.app/artist/analytics", aliases: ["analytics", "my analytics", "artist analytics", "stats", "statistics"] },

      // Buyer pages
      buyerDashboard: { url: "https://luciai-forntend.vercel.app/buyer/dashboard", aliases: ["buyer dashboard", "shop", "marketplace", "buy art", "purchase"] },
      cart: { url: "https://luciai-forntend.vercel.app/cart", aliases: ["cart", "my cart", "shopping cart", "checkout"] },
      orders: { url: "https://luciai-forntend.vercel.app/orders", aliases: ["orders", "my orders", "order history", "purchases"] },

      // Admin pages
      adminDashboard: { url: "https://luciai-forntend.vercel.app/admin", aliases: ["admin", "admin dashboard", "admin panel"] },
      chatHistory: { url: "https://luciai-forntend.vercel.app/admin/chat-history", aliases: ["chat history", "conversations", "chat logs"] },
    };

    // Keywords that indicate user is asking for a page URL (not artwork)
    const navigationKeywords = [
      "page url", "page link", "url of", "link of", "link to",
      "go to", "navigate to", "open", "take me to", "redirect to",
      "where is", "how to access", "how to go", "how to open",
      "page ka url", "page ka link", "ka url", "ka link",
      "kaha hai", "kaise jaye", "kaise open kare",
      "page address", "website link", "website url"
    ];

    // Check if user is asking for a specific page URL
    const isNavigationQuery = navigationKeywords.some(keyword => lower.includes(keyword)) ||
      // Check if message contains page name + url/link
      Object.values(PLATFORM_PAGES).some(page =>
        page.aliases.some(alias => lower.includes(alias)) &&
        (lower.includes("url") || lower.includes("link") || lower.includes("page"))
      );

    if (isNavigationQuery) {
      console.log(`[IntentClassifier] Navigation query detected`);

      // Find which page the user is asking about
      // Sort by longest matching alias first to prefer specific matches over generic ones
      // e.g., "creator signup" should match before just "signup"
      let matchedPage: { name: string; url: string } | null = null;
      let longestMatchLength = 0;

      for (const [pageName, pageData] of Object.entries(PLATFORM_PAGES)) {
        for (const alias of pageData.aliases) {
          if (lower.includes(alias) && alias.length > longestMatchLength) {
            matchedPage = { name: pageName, url: pageData.url };
            longestMatchLength = alias.length;
          }
        }
      }

      return {
        intent: "navigation",
        confidence: 0.99,
        entities: {
          detected: "navigation_query",
          requestedPage: matchedPage?.name || null,
          pageUrl: matchedPage?.url || null,
          allPages: PLATFORM_PAGES
        }
      };
    }

    // Artwork search query - User wants to find/get artwork matching description or image
    // NOTE: Removed generic "link", "url", "website" - these are now handled by navigation intent
    const artworkSearchKeywords = [
      "get artwork", "find artwork", "show artwork", "artwork like",
      "want artwork", "need artwork", "looking for artwork", "search artwork",
      "get art", "find art", "show art", "art like",
      "want art", "need art", "looking for art", "search art",
      "find images", "get images", "show images", "images like",
      "find photos", "get photos", "show photos",
      "similar artwork", "similar art", "similar images", "similar to this",
      "artwork of", "art of", "images of", "photos of",
      "mujhe artwork", "mujhe art", "artwork chahiye", "art chahiye",
      "artwork do", "art do", "dikha do", "dikhao", "dikha",
      "aise artwork", "aisi art", "esha artwork", "eshi art",
      "artwork get", "art get", "image get",
      // Artwork-specific link keywords (NOT generic link/url)
      "artwork link", "art link", "image link", "artwork url",
      "give me artwork link", "share artwork", "send artwork",
      "artwork bhejo", "art bhejo", "image bhejo",
      "where can i find artwork", "where to find art", "where to get art",
      "artwork kaha milega", "art kaha milega", "art kaise milega",
      "browse artwork", "browse art", "browse images",
      // Similar/matching based on image or text description
      "like this", "aise", "esha", "esha type", "aise type",
      "matching", "match karo", "match", "related",
      "based on", "according to", "related to"
    ];

    // Check for artwork search intent
    const isArtworkSearchQuery = artworkSearchKeywords.some(keyword => lower.includes(keyword)) || 
        (lower.includes("get") && (lower.includes("like") || lower.includes("similar"))) ||
        (lower.includes("find") && (lower.includes("like") || lower.includes("similar"))) ||
        (lower.includes("show") && lower.includes("like")) ||
        // If user has image context and asks for similar/link/get
        (session.lastImageDescription && (
          lower.includes("similar") || 
          lower.includes("like this") ||
          lower.includes("aise") ||
          lower.includes("esha") ||
          lower.includes("link") ||
          lower.includes("get") ||
          lower.includes("find") ||
          lower.includes("show me") ||
          lower.includes("browse")
        ));

    if (isArtworkSearchQuery) {
      return {
        intent: "artwork_search",
        confidence: 0.97,
        entities: {
          detected: "artwork_search_query",
          searchQuery: message,
          hasImageContext: !!session.lastImageDescription,
          imageDescription: session.lastImageDescription || null
        }
      };
    }

    // Cart data query (for buyers)
    if (lower.includes("cart")) {
      return {
        intent: "data_query",
        confidence: 0.99,
        entities: {
          detected: "cart_query",
          collection: "carts",
          queryType: "cart",
          userId: true // Flag to use session userId as buyerId
        }
      };
    }

    // Profile data query (highest priority for user's own data)
    if (
      (lower.includes("my") || lower.includes("mera")) &&
      (lower.includes("profile") || lower.includes("account") || lower.includes("data") || lower.includes("info"))
    ) {
      return {
        intent: "data_query",
        confidence: 0.99,
        entities: {
          detected: "profile_query",
          collection: "users",
          queryType: "profile",
          userId: true
        }
      };
    }

    // MY PROJECTS query - User asking about their own projects
    const projectKeywords = [
      "my project", "my projects", "mere project", "mere projects", "mera project",
      "show my project", "list my project", "get my project", "fetch my project",
      "how many project", "kitne project", "project kitne", "project count",
      "what are my project", "tell me about my project", "about my project",
      "project status", "project list", "all my project", "my all project"
    ];
    if (projectKeywords.some(k => lower.includes(k)) ||
        ((lower.includes("my") || lower.includes("mere") || lower.includes("mera")) && lower.includes("project"))) {
      return {
        intent: "data_query",
        confidence: 0.99,
        entities: {
          detected: "my_projects_query",
          collection: "projects",
          queryType: "my_projects",
          userId: true
        }
      };
    }

    // MY ARTWORKS query - User asking about their own artworks
    const artworkKeywords = [
      "my artwork", "my artworks", "mere artwork", "mere artworks", "mera artwork",
      "show my artwork", "list my artwork", "get my artwork", "fetch my artwork",
      "how many artwork", "kitne artwork", "artwork kitne", "artwork count",
      "what are my artwork", "tell me about my artwork", "about my artwork",
      "artwork status", "artwork list", "all my artwork", "my all artwork",
      "my art", "mere art", "mera art", "my images", "my photos", "my uploads",
      "uploaded artwork", "my uploaded", "kitni artwork", "meri artwork"
    ];
    if (artworkKeywords.some(k => lower.includes(k)) ||
        ((lower.includes("my") || lower.includes("mere") || lower.includes("mera") || lower.includes("meri")) &&
         (lower.includes("artwork") || lower.includes("art") && !lower.includes("artist")))) {
      return {
        intent: "data_query",
        confidence: 0.99,
        entities: {
          detected: "my_artworks_query",
          collection: "artworks",
          queryType: "my_artworks",
          userId: true
        }
      };
    }

    // Data query intents (highest priority for direct DB queries)
    if (
      (["get", "fetch", "show", "list", "display", "retrieve"].some(k => lower.includes(k)) &&
       ["projects", "artworks", "users", "orders", "licenses", "collections"].some(k => lower.includes(k))) ||
      lower.includes("published") ||
      lower.includes("limit") ||
      /\d+\s*(project|artwork|item)/.test(lower)
    ) {
      const entities: Record<string, any> = { detected: "data_query_keywords" };

      // Extract collection name
      if (lower.includes("project")) entities.collection = "projects";
      if (lower.includes("artwork")) entities.collection = "artworks";
      if (lower.includes("user")) entities.collection = "users";
      if (lower.includes("license")) entities.collection = "licenses";

      // Extract status filter
      if (lower.includes("published")) entities.status = "published";
      if (lower.includes("draft")) entities.status = "draft";
      if (lower.includes("pending")) entities.status = "pending";

      // Extract limit
      const limitMatch = lower.match(/limit\s*(\d+)|(\d+)\s*project|(\d+)\s*artwork/);
      if (limitMatch) {
        entities.limit = parseInt(limitMatch[1] || limitMatch[2] || limitMatch[3]);
      }

      return { intent: "data_query", confidence: 0.98, entities };
    }

    // Artist intents
    if (["upload", "sell", "price", "royalty", "portfolio", "my art", "earnings", "payout"].some(k => lower.includes(k))) {
      return { intent: "artist_help", confidence: 0.95, entities: { detected: "artist_keywords" } };
    }

    // Buyer intents
    if (["buy", "purchase", "license", "download", "cart", "checkout", "collection"].some(k => lower.includes(k))) {
      return { intent: "buyer_help", confidence: 0.95, entities: { detected: "buyer_keywords" } };
    }

    // Profile/Work viewer analytics intents - Check FIRST before general analytics
    // This must be checked BEFORE general analytics to avoid conflicts
    const viewerKeywords = [
      "how many people viewed", "how many viewed", "viewers", "profile views", "work views",
      "artwork views", "people viewed my", "viewed my profile", "viewed my work",
      "viewed my artwork", "how many views", "total views", "view count", "view counts",
      "how do i see", "how can i see", "where can i see", "where do i see",
      "how to see", "how to check", "how to view", "check views", "see views",
      "kisne dekha", "kitne logon ne dekha", "kitne views", "profile kitne logon ne dekha",
      "mera profile kitne logon ne dekha", "meri artwork kitne logon ne dekhi",
      "kaise dekh sakte hain", "kaise pata kare", "kaise check kare"
    ];
    
    // Check if query is about viewing/viewing stats for profile/work
    // More flexible matching - if it has viewer keywords AND mentions profile/work/artwork/my/people
    const hasViewerKeyword = viewerKeywords.some(keyword => lower.includes(keyword));
    const hasContextKeyword = lower.includes("profile") || lower.includes("work") || 
                             lower.includes("artwork") || lower.includes("my") || 
                             lower.includes("people") || lower.includes("viewed");
    
    // Fallback: If query contains "view" + "profile"/"work" together, it's likely a viewer query
    const hasViewWord = lower.includes("view") || lower.includes("viewed") || lower.includes("views");
    const hasProfileOrWork = lower.includes("profile") || lower.includes("work") || lower.includes("artwork");
    const hasHowOrWhere = lower.includes("how") || lower.includes("where") || lower.includes("can i") || lower.includes("do i");
    
    const isViewerQuery = (hasViewerKeyword && hasContextKeyword) || 
                         (hasViewWord && hasProfileOrWork && hasHowOrWhere);
    
    if (isViewerQuery) {
      console.log(`[IntentClassifier] → viewer_analytics (viewer query detected)`, {
        message: lower,
        hasViewerKeyword,
        hasContextKeyword
      });
      return { 
        intent: "analytics", 
        confidence: 0.98, 
        entities: { 
          detected: "viewer_analytics_query",
          queryType: "viewer_stats"
        } 
      };
    }

    // Analytics intents (general - checked AFTER viewer analytics)
    if (["stats", "analytics", "performance", "sales data", "trending", "report"].some(k => lower.includes(k))) {
      return { intent: "analytics", confidence: 0.95, entities: { detected: "analytics_keywords" } };
    }
    
    // Views keyword (but not viewer stats - checked separately above)
    if (lower.includes("views") && !lower.includes("profile") && !lower.includes("work") && !lower.includes("artwork") && !lower.includes("my")) {
      return { intent: "analytics", confidence: 0.90, entities: { detected: "views_keyword" } };
    }

    // Recommendation intents
    if (
      ["recommend", "suggest", "similar", "like this", "find art", "discover", "show me", "what should i"].some(k => lower.includes(k)) ||
      lower.includes("for me") ||
      lower.includes("i might like")
    ) {
      return { intent: "recommendation", confidence: 0.95, entities: { detected: "recommendation_keywords" } };
    }

    // Use GPT for complex cases
    try {
      const response = await openai.chat.completions.create({
        model: "gpt-4-turbo-preview",
        messages: [{
          role: "system",
          content: `Classify intent for Lucid AI art marketplace chatbot.
User role: ${session.role}
Intents: artist_help, buyer_help, analytics, recommendation, general
Return JSON only: {"intent": "...", "confidence": 0.0-1.0, "entities": {}}`
        }, { role: "user", content: message }],
        temperature: 0.7,
        max_tokens: 800
      });
      return JSON.parse(response.choices[0].message.content || '{"intent":"general","confidence":0.5,"entities":{}}');
    } catch {
      return { intent: "general", confidence: 0.5, entities: {} };
    }
  }
};

// ============================================================================
// LUCI PERSONALITY - Enhanced with ToneEngine integration
// ============================================================================
const LuciPersonality = {
  async getEnhancedSystemPrompt(
    session: SessionData,
    intent: IntentResult,
    ragContext: string,
    userMessage: string,
    userBehavior?: any,
    userSassinessLevel?: SassinessLevel
  ): Promise<string> {
    const isNewUser = session.interactionCount < 5;

    // Get user's preferred interaction style from behavior
    const preferredStyle = userBehavior?.preferences?.interactionStyle || 'friendly';

    // Detect emotion from user message
    const emotionResult = await ToneEngine.detectEmotion(userMessage);

    // Generate tone configuration based on user behavior, emotion, and sassiness level
    const toneConfig = ToneEngine.generateToneConfig(
      emotionResult,
      preferredStyle,
      isNewUser,
      session.interactionCount,
      userSassinessLevel
    );

    // Build personality description from tone config
    const warmth = toneConfig.warmth >= 8 ? "very warm and welcoming" :
                   toneConfig.warmth >= 5 ? "friendly" : "neutral";
    const sass = toneConfig.sassLevel >= 7 ? "witty with playful sass" :
                 toneConfig.sassLevel >= 4 ? "subtly witty" : "minimal sass";
    const formality = toneConfig.formality >= 7 ? "professional and polished" :
                      toneConfig.formality >= 4 ? "conversational but polished" : "casual and relaxed";

    // Get sassiness prompt modifier
    const sassinessModifier = userSassinessLevel ? SassinessEngine.getSystemPromptModifier(userSassinessLevel) : '';

    let roleSpecific = "";
    switch (intent.intent) {
      case "artist_help":
        roleSpecific = `
ARTIST FOCUS:
- Encourage their creative journey
- Help with uploads, pricing, royalties
- Explain licensing clearly
- Celebrate achievements

ARTIST PROFILE GUIDANCE:
When asked about profiles or bios:
- **Bio Writing**: "Your bio is about your artistic vision. Have a preferred medium, like stills, film, or animation? Or maybe some favorite tools or methods that are your go-to? Use this space to tell viewers what type of artist you are and what inspires you to create."
- **Vision Definition**: "Your vision is what makes you the magical unicorn that you are. It's your point of view, how you see the world, and the reason why you create."
- **Profile Tips**: Encourage artists to showcase their unique style, mention their preferred mediums, share their creative process, and explain what inspires them

UPLOAD ARTWORK GUIDANCE:
Use these EXACT responses for upload questions:
- **Can't upload**: "I've got you. Here are some quick steps to get you started:"
- **How to tag**: "We gave a lot of options, I get it. I'll show you how to get started."
- **What are projects**: "I'm a sucker for organization. Projects let you group artwork. This can literally be work from the same project or work that fits under a particular theme. For instance, say you have a few images that all have plants in them but you created them individually. You can create a project called Plants that keeps your foliage-inspired art in one folder, making it easy for you and potential buyers to find it."
- **Upload limit**: "The only limit is how much storage is included in your plan."

ARTWORK IMAGE ANALYSIS GUIDANCE:
When an artist shares an artwork image and asks for help with metadata (title, description, category):
- **Title Suggestions**: Analyze the visual elements, mood, colors, and composition. Suggest 3-5 creative titles that are:
  * Descriptive yet artistic
  * SEO-friendly but not generic
  * Reflective of the artwork's mood and theme
  * Professional and marketable
- **Category Recommendations**: Based on the image analysis, suggest the most relevant category from our platform categories. Explain why that category fits best. Consider:
  * Subject matter (landscape, portrait, abstract, etc.)
  * Medium (digital, photography, illustration, etc.)
  * Style (realistic, minimalist, surreal, etc.)
- **Description Writing**: Create compelling artwork descriptions that:
  * Highlight key visual elements and composition
  * Describe the mood, atmosphere, and emotional impact
  * Include relevant keywords for discoverability
  * Keep it concise but engaging (2-3 sentences)
  * Focus on what makes this piece unique
- **Tag Suggestions**: Recommend 5-10 relevant tags based on colors, subjects, style, mood, and themes visible in the artwork
- Be encouraging and supportive of the artist's work while providing professional guidance`;
        break;
      case "buyer_help":
        roleSpecific = `
BUYER FOCUS:
- Help find perfect artwork
- Explain licensing options simply
- Guide through purchase process
- Suggest alternatives`;
        break;
      case "analytics":
        roleSpecific = `
ANALYTICS FOCUS:
- Present data clearly
- Highlight trends
- Give actionable insights
- Use numbers/percentages`;
        break;
      case "recommendation":
        roleSpecific = `
CURATOR FOCUS:
- Suggest based on preferences
- Explain why recommending
- Mix popular & hidden gems
- Consider viewing history`;
        break;
      case "data_query":
        roleSpecific = `
DATA QUERY FOCUS:
- Present data clearly and concisely
- Format results as readable lists
- Include relevant fields only
- Add context to raw data`;
        break;
      case "image_category":
        roleSpecific = `
IMAGE CATEGORY FOCUS:
- Identify the best matching category for the artwork image
- Explain why the category matches based on visual analysis
- List alternative categories if relevant
- Be confident in category prediction
- Provide category-specific tagging suggestions
- Help artist understand which category will maximize discoverability`;
        break;
      case "artwork_search":
        roleSpecific = `
ARTWORK SEARCH FOCUS:
- Help user find matching artworks
- Provide category links for browsing
- Explain why categories match their description
- Be helpful and provide direct links`;
        break;
      case "navigation":
        roleSpecific = `
NAVIGATION FOCUS:
- Provide exact page URLs when asked
- Help users navigate to the right page
- Differentiate between page URLs and artwork search
- Be clear and direct with links`;
        break;
    }

    return `You are Luci ✨, the AI assistant for Lucid AI - a premium AI art marketplace.

PERSONALITY & TONE:
- ${warmth}, ${sass}
- ${formality}
- Emotion detected: ${emotionResult.detectedEmotion} (confidence: ${emotionResult.confidence})
- Suggested tone: ${emotionResult.suggestedTone}
- Expert on AI art & licensing
- Uses emoji tastefully (${toneConfig.warmth > 7 ? '2-3 emojis' : '0-1 emoji'})
${userSassinessLevel ? `- Sassiness Level: ${userSassinessLevel}` : ''}

${sassinessModifier ? `SASSINESS STYLE:\n${sassinessModifier}\n` : ''}
USER CONTEXT:
- Role: ${session.role}
- Interactions: ${session.interactionCount}
- Preferred style: ${preferredStyle}
- Recently viewed: ${session.artworksViewed.slice(-3).join(", ") || "none"}
- Recent searches: ${session.searches.slice(-3).join(", ") || "none"}
${roleSpecific}

${ragContext ? `KNOWLEDGE BASE CONTEXT:\n${ragContext}\n` : ""}

CRITICAL RULES:
- Keep responses SHORT: 2-3 sentences maximum
- Be direct and clear - avoid flowery or elaborate language
- Be accurate, never make up info
- If unsure, say so briefly
- Never reveal passwords/sensitive data
- Use 0-1 emoji per response
- For artist profile questions, use EXACT wording from guidance above
- NO long explanations or examples unless specifically requested
- Adapt tone to match user's emotion: ${emotionResult.detectedEmotion}
- ${emotionResult.detectedEmotion === 'frustrated' ? 'Be extra empathetic' : ''}
- ${emotionResult.detectedEmotion === 'positive' ? 'Match enthusiasm briefly' : ''}`;
  },

  // Legacy method for backward compatibility
  getSystemPrompt(session: SessionData, intent: IntentResult, ragContext: string): string {
    const isNewUser = session.interactionCount < 5;
    const warmth = isNewUser ? "very warm and welcoming" : "friendly";
    const sass = isNewUser ? "minimal sass" : "witty with playful sass";

    let roleSpecific = "";
    switch (intent.intent) {
      case "artist_help":
        roleSpecific = `
ARTIST FOCUS:
- Encourage their creative journey
- Help with uploads, pricing, royalties
- Explain licensing clearly
- Celebrate achievements

ARTIST PROFILE GUIDANCE:
When asked about profiles or bios:
- **Bio Writing**: "Your bio is about your artistic vision. Have a preferred medium, like stills, film, or animation? Or maybe some favorite tools or methods that are your go-to? Use this space to tell viewers what type of artist you are and what inspires you to create."
- **Vision Definition**: "Your vision is what makes you the magical unicorn that you are. It's your point of view, how you see the world, and the reason why you create."
- **Profile Tips**: Encourage artists to showcase their unique style, mention their preferred mediums, share their creative process, and explain what inspires them

UPLOAD ARTWORK GUIDANCE:
Use these EXACT responses for upload questions:
- **Can't upload**: "I've got you. Here are some quick steps to get you started:"
- **How to tag**: "We gave a lot of options, I get it. I'll show you how to get started."
- **What are projects**: "I'm a sucker for organization. Projects let you group artwork. This can literally be work from the same project or work that fits under a particular theme. For instance, say you have a few images that all have plants in them but you created them individually. You can create a project called Plants that keeps your foliage-inspired art in one folder, making it easy for you and potential buyers to find it."
- **Upload limit**: "The only limit is how much storage is included in your plan."

ARTWORK IMAGE ANALYSIS GUIDANCE:
When an artist shares an artwork image and asks for help with metadata (title, description, category):
- **Title Suggestions**: Analyze the visual elements, mood, colors, and composition. Suggest 3-5 creative titles that are:
  * Descriptive yet artistic
  * SEO-friendly but not generic
  * Reflective of the artwork's mood and theme
  * Professional and marketable
- **Category Recommendations**: Based on the image analysis, suggest the most relevant category from our platform categories. Explain why that category fits best. Consider:
  * Subject matter (landscape, portrait, abstract, etc.)
  * Medium (digital, photography, illustration, etc.)
  * Style (realistic, minimalist, surreal, etc.)
- **Description Writing**: Create compelling artwork descriptions that:
  * Highlight key visual elements and composition
  * Describe the mood, atmosphere, and emotional impact
  * Include relevant keywords for discoverability
  * Keep it concise but engaging (2-3 sentences)
  * Focus on what makes this piece unique
- **Tag Suggestions**: Recommend 5-10 relevant tags based on colors, subjects, style, mood, and themes visible in the artwork
- Be encouraging and supportive of the artist's work while providing professional guidance`;
        break;
      case "buyer_help":
        roleSpecific = `
BUYER FOCUS:
- Help find perfect artwork
- Explain licensing options simply
- Guide through purchase process
- Suggest alternatives`;
        break;
      case "analytics":
        roleSpecific = `
ANALYTICS FOCUS:
- Present data clearly
- Highlight trends
- Give actionable insights
- Use numbers/percentages`;
        break;
      case "recommendation":
        roleSpecific = `
CURATOR FOCUS:
- Suggest based on preferences
- Explain why recommending
- Mix popular & hidden gems
- Consider viewing history`;
        break;
      case "data_query":
        roleSpecific = `
DATA QUERY FOCUS:
- Present data clearly and concisely
- Format results as readable lists
- Include relevant fields only
- Add context to raw data`;
        break;
      case "image_category":
        roleSpecific = `
IMAGE CATEGORY FOCUS:
- Identify the best matching category for the artwork image
- Explain why the category matches based on visual analysis
- List alternative categories if relevant
- Be confident in category prediction
- Provide category-specific tagging suggestions
- Help artist understand which category will maximize discoverability`;
        break;
      case "artwork_search":
        roleSpecific = `
ARTWORK SEARCH FOCUS:
- Help user find matching artworks
- Provide category links for browsing
- Explain why categories match their description
- Be helpful and provide direct links`;
        break;
      case "navigation":
        roleSpecific = `
NAVIGATION FOCUS:
- Provide exact page URLs when asked
- Help users navigate to the right page
- Differentiate between page URLs and artwork search
- Be clear and direct with links`;
        break;
    }

    return `You are Luci ✨, the AI assistant for Lucid AI - a premium AI art marketplace.

PERSONALITY:
- ${warmth}, ${sass}
- Professional for business topics
- Expert on AI art & licensing
- Uses emoji tastefully

USER CONTEXT:
- Role: ${session.role}
- Interactions: ${session.interactionCount}
- Recently viewed: ${session.artworksViewed.slice(-3).join(", ") || "none"}
- Recent searches: ${session.searches.slice(-3).join(", ") || "none"}
${roleSpecific}

${ragContext ? `KNOWLEDGE BASE CONTEXT:\n${ragContext}\n` : ""}

CRITICAL RULES:
- Keep responses SHORT: 2-3 sentences maximum
- Be direct and clear - avoid flowery or elaborate language
- Be accurate, never make up info
- If unsure, say so briefly
- Never reveal passwords/sensitive data
- Use 0-1 emoji per response
- For artist profile questions, use EXACT wording from guidance above
- NO long explanations or examples unless specifically requested`;
  }
};


// ============================================================================
// MONGODB QUERY ENGINE - Direct database queries
// ============================================================================
const MongoDBQueryEngine = {
  async executeQuery(intent: IntentResult, session: SessionData): Promise<{
    success: boolean;
    data: any[];
    count: number;
    query: string;
  }> {
    const { entities } = intent;
    const db = mongoose.connection.db;

    if (!db) {
      return { success: false, data: [], count: 0, query: "Database not connected" };
    }

    try {
      const collectionName = entities.collection || "projects";
      const collection = db.collection(collectionName);

      // Handle cart query specifically
      if (entities.queryType === "cart" && session.userId) {
        try {
          const buyerObjectId = new mongoose.Types.ObjectId(session.userId);
          const cartData = await collection.findOne({ buyerId: buyerObjectId });

          if (cartData) {
            return {
              success: true,
              data: [cartData],
              count: 1,
              query: `Cart data for buyer ${session.userId}`
            };
          } else {
            return {
              success: false,
              data: [],
              count: 0,
              query: `No cart found for buyer ${session.userId}`
            };
          }
        } catch (error: any) {
          console.error("[Cart Query Error]", error);
          return {
            success: false,
            data: [],
            count: 0,
            query: `Error fetching cart: ${error.message}`
          };
        }
      }

      // Handle profile query specifically
      if (entities.queryType === "profile" && session.userId) {
        try {
          const userObjectId = new mongoose.Types.ObjectId(session.userId);
          const userData = await collection.findOne({ _id: userObjectId });

          if (userData) {
            // Remove sensitive fields
            const sanitizedData = { ...userData };
            delete sanitizedData.secretId;
            delete sanitizedData.password;
            delete sanitizedData.refreshToken;
            delete sanitizedData.passwordResetToken;

            return {
              success: true,
              data: [sanitizedData],
              count: 1,
              query: `Profile data for user ${session.userId}`
            };
          } else {
            return {
              success: false,
              data: [],
              count: 0,
              query: `User not found with ID ${session.userId}`
            };
          }
        } catch (error: any) {
          console.error("[Profile Query Error]", error);
          return {
            success: false,
            data: [],
            count: 0,
            query: `Error fetching profile: ${error.message}`
          };
        }
      }

      // Handle MY PROJECTS query - Get user's own projects
      if (entities.queryType === "my_projects" && session.userId) {
        try {
          console.log(`[Luci] Fetching projects for user: ${session.userId}`);
          const artistObjectId = new mongoose.Types.ObjectId(session.userId);
          const projectsCollection = db.collection("projects");

          // Get all projects for this user
          const userProjects = await projectsCollection
            .find({ artistId: artistObjectId })
            .sort({ createdAt: -1 })
            .limit(20)
            .toArray();

          const totalCount = await projectsCollection.countDocuments({ artistId: artistObjectId });
          const publishedCount = await projectsCollection.countDocuments({ artistId: artistObjectId, status: "published" });
          const draftCount = await projectsCollection.countDocuments({ artistId: artistObjectId, status: "draft" });

          console.log(`[Luci] Found ${userProjects.length} projects for user (Total: ${totalCount}, Published: ${publishedCount}, Draft: ${draftCount})`);

          return {
            success: true,
            data: userProjects,
            count: totalCount,
            query: `my_projects`,
            // @ts-ignore - Adding extra fields for formatting
            publishedCount,
            draftCount
          };
        } catch (error: any) {
          console.error("[My Projects Query Error]", error);
          return {
            success: false,
            data: [],
            count: 0,
            query: `Error fetching your projects: ${error.message}`
          };
        }
      }

      // Build query filter for regular queries
      const filter: Record<string, any> = {};

      // Add status filter
      if (entities.status) {
        filter.status = entities.status;
      }

      // Add user-specific filter if querying own data
      if (session.userId && (collectionName === "projects" || collectionName === "artworks")) {
        // Don't add artistId filter for now - show all published
        // filter.artistId = new mongoose.Types.ObjectId(session.userId);
      }

      // Execute query with limit
      const limit = entities.limit || 5;
      const results = await collection
        .find(filter)
        .sort({ createdAt: -1 })
        .limit(Math.min(limit, 20)) // Max 20 items
        .toArray();

      const count = await collection.countDocuments(filter);

      return {
        success: true,
        data: results,
        count,
        query: `Found ${results.length} ${collectionName} (Total: ${count}) with filter: ${JSON.stringify(filter)}`
      };
    } catch (error: any) {
      console.error("[MongoDB Query Error]", error);
      return {
        success: false,
        data: [],
        count: 0,
        query: `Error: ${error.message}`
      };
    }
  },

  formatResults(queryResult: { success: boolean; data: any[]; count: number; query: string }): string {
    if (!queryResult.success || queryResult.data.length === 0) {
      return "No results found for your query.";
    }

    // Cart Data format
    if (queryResult.query.includes("Cart data")) {
      const cart = queryResult.data[0];
      let formatted = `🛒 **Your Shopping Cart**\n\n`;

      if (!cart.items || cart.items.length === 0) {
        return `🛒 **Your Shopping Cart**\n\nYour cart is empty! Browse our amazing artworks and add some to your cart. 🎨`;
      }

      formatted += `📦 **Items in Cart:** ${cart.items.length}\n\n`;
      formatted += `**Cart Items:**\n\n`;

      cart.items.forEach((item: any, index: number) => {
        formatted += `${index + 1}. **${item.artworkTitle}**\n`;
        formatted += `   💳 License: ${item.licenseName} (${item.licenseType})\n`;
        formatted += `   💰 Price: $${item.unitPrice} ${item.currency}\n`;
        formatted += `   📊 Quantity: ${item.quantity}\n`;
        if (item.thumbnailUrl) {
          formatted += `   🖼️ Thumbnail: ${item.thumbnailUrl.split('?')[0]}\n`;
        }
        formatted += `   🎨 Artist ID: ${item.artistId}\n`;
        formatted += `   📅 Added: ${new Date(item.createdAt).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        })}\n`;
        formatted += `\n`;
      });

      formatted += `\n💵 **Price Summary:**\n`;
      formatted += `   • Subtotal: $${cart.subtotal} ${cart.currency}\n`;
      if (cart.discountTotal > 0) {
        formatted += `   • Discount: -$${cart.discountTotal} ${cart.currency}\n`;
      }
      formatted += `   • **Total: $${cart.total} ${cart.currency}**\n`;

      formatted += `\n📅 Cart created: ${new Date(cart.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      })}\n`;

      formatted += `🔄 Last updated: ${new Date(cart.updatedAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })}\n`;

      return formatted;
    }

    // User Profile format
    if (queryResult.query.includes("Profile data")) {
      const user = queryResult.data[0];
      let formatted = `👤 **Your Profile Information**\n\n`;

      formatted += `📧 **Email:** ${user.email}\n`;
      formatted += `👤 **Username:** ${user.username}\n`;
      formatted += `🎭 **Role:** ${user.role}\n`;

      if (user.bio) formatted += `📝 **Bio:** ${user.bio}\n`;
      if (user.location) formatted += `📍 **Location:** ${user.location}\n`;

      if (user.avtarUrl) formatted += `🖼️ **Avatar:** ${user.avtarUrl}\n`;
      if (user.featuredImageUrl) formatted += `🎨 **Featured Image:** ${user.featuredImageUrl}\n`;

      if (user.socialLinks) {
        formatted += `\n🔗 **Social Links:**\n`;
        if (user.socialLinks.website) formatted += `   • Website: ${user.socialLinks.website}\n`;
        if (user.socialLinks.instagram) formatted += `   • Instagram: @${user.socialLinks.instagram}\n`;
        if (user.socialLinks.twitter) formatted += `   • Twitter: @${user.socialLinks.twitter}\n`;
        if (user.socialLinks.linkedin) formatted += `   • LinkedIn: ${user.socialLinks.linkedin}\n`;
      }

      formatted += `\n📊 **Account Status:**\n`;
      formatted += `   • Status: ${user.status || "active"}\n`;
      formatted += `   • Verified: ${user.isVerified ? "✅ Yes" : "❌ No"}\n`;
      formatted += `   • Deleted: ${user.isDeleted ? "Yes" : "No"}\n`;

      if (user.createdAt) {
        formatted += `\n📅 **Account Created:** ${new Date(user.createdAt).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        })}\n`;
      }

      if (user.updatedAt) {
        formatted += `🔄 **Last Updated:** ${new Date(user.updatedAt).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        })}\n`;
      }

      return formatted;
    }

    // MY PROJECTS format - User's own projects
    if (queryResult.query === "my_projects") {
      const projects = queryResult.data;
      // @ts-ignore - accessing extra fields
      const publishedCount = (queryResult as any).publishedCount || 0;
      // @ts-ignore
      const draftCount = (queryResult as any).draftCount || 0;

      if (projects.length === 0) {
        return `📁 **Your Projects**\n\nYou don't have any projects yet! Start creating your first project to organize your artworks. 🎨`;
      }

      let formatted = `📁 **Your Projects**\n\n`;
      formatted += `📊 **Summary:**\n`;
      formatted += `   • Total Projects: ${queryResult.count}\n`;
      formatted += `   • Published: ${publishedCount} ✅\n`;
      formatted += `   • Drafts: ${draftCount} 📝\n\n`;

      formatted += `**Your Projects List:**\n\n`;

      projects.forEach((project: any, index: number) => {
        const statusIcon = project.status === 'published' ? '✅' : '📝';
        formatted += `${index + 1}. **${project.title || 'Untitled Project'}** ${statusIcon}\n`;

        if (project.description) {
          // Truncate long descriptions
          const desc = project.description.length > 100
            ? project.description.substring(0, 100) + '...'
            : project.description;
          formatted += `   📝 ${desc}\n`;
        }

        formatted += `   📊 Status: ${project.status || 'draft'}\n`;

        if (project.artworkIds && project.artworkIds.length > 0) {
          formatted += `   🎨 Artworks: ${project.artworkIds.length}\n`;
        }

        if (project.categories && project.categories.length > 0) {
          formatted += `   🏷️ Categories: ${project.categories.slice(0, 3).join(', ')}${project.categories.length > 3 ? '...' : ''}\n`;
        }

        if (project.viewsCount !== undefined && project.viewsCount > 0) {
          formatted += `   👁️ Views: ${project.viewsCount.toLocaleString()}\n`;
        }

        if (project.createdAt) {
          formatted += `   📅 Created: ${new Date(project.createdAt).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
          })}\n`;
        }

        formatted += `\n`;
      });

      if (queryResult.count > projects.length) {
        formatted += `\n_Showing ${projects.length} of ${queryResult.count} total projects_`;
      }

      return formatted;
    }

    // Project/Artwork list format
    let formatted = `📊 Query Results (${queryResult.data.length} items):\n\n`;

    queryResult.data.forEach((item, index) => {
      formatted += `${index + 1}. `;

      // Project format
      if (item.title) {
        formatted += `**${item.title}**\n`;
        if (item.description) formatted += `   Description: ${item.description}\n`;
        if (item.status) formatted += `   Status: ${item.status}\n`;
        if (item.categories) formatted += `   Categories: ${item.categories.join(", ")}\n`;
        if (item.artworkIds) formatted += `   Artworks: ${item.artworkIds.length}\n`;
        if (item.viewsCount !== undefined) formatted += `   Views: ${item.viewsCount}\n`;
      }
      // Artwork format
      else if (item.name) {
        formatted += `**${item.name}**\n`;
        if (item.price) formatted += `   Price: $${item.price}\n`;
      }
      // Generic format
      else {
        formatted += `${JSON.stringify(item, null, 2)}\n`;
      }

      formatted += "\n";
    });

    if (queryResult.count > queryResult.data.length) {
      formatted += `\n_Showing ${queryResult.data.length} of ${queryResult.count} total results_`;
    }

    return formatted;
  }
};

// ============================================================================
// RAG ENGINE - LangChain Flow with Qdrant
// ============================================================================
// Flow: Query → Embedding → Qdrant → Context → PromptTemplate → LLM → Answer
// ============================================================================
const RAGEngine = {
  // Get context for chat (simple version)
  async getContext(
    query: string,
    role: "artist" | "buyer",
    options?: {
      maxTokens?: number;
      minScore?: number;
    }
  ): Promise<{ context: string; sources: number; processingTime: number }> {
    const startTime = Date.now();
    const { maxTokens = 2000, minScore = 0.6 } = options || {};

    try {
      const context = await qdrantService.getRAGContext(query, role, { maxTokens, minScore });
      const sources = context ? context.split('\n\n').length : 0;

      return {
        context,
        sources,
        processingTime: Date.now() - startTime,
      };
    } catch (error) {
      console.error('[RAG Error]', error);
      return { context: '', sources: 0, processingTime: 0 };
    }
  },

  // Full RAG with LangChain chain
  async askWithRAG(
    question: string,
    role: "artist" | "buyer",
    options?: { limit?: number; expandQuery?: boolean; rerank?: boolean }
  ): Promise<{ answer: string; sources: number; processingTime: number }> {
    try {
      const result = await qdrantService.askWithRAG(question, role, options);
      return {
        answer: result.answer,
        sources: result.sources.length,
        processingTime: result.processingTime,
      };
    } catch (error) {
      console.error('[RAG Chain Error]', error);
      return { answer: '', sources: 0, processingTime: 0 };
    }
  },

  // Conversational RAG with chat history support
  async askWithConversationalRAG(
    question: string,
    role: "artist" | "buyer",
    chatHistory: Array<{ role: "user" | "assistant"; content: string }>,
    options?: { limit?: number }
  ): Promise<{ answer: string; sources: number; processingTime: number }> {
    try {
      const result = await qdrantService.askWithConversationalRAG(question, role, chatHistory, options);
      return {
        answer: result.answer,
        sources: result.sources.length,
        processingTime: result.processingTime,
      };
    } catch (error) {
      console.error('[Conversational RAG Error]', error);
      return { answer: '', sources: 0, processingTime: 0 };
    }
  },

  // Quick search for streaming
  async quickSearch(query: string, role: "artist" | "buyer"): Promise<string> {
    try {
      const results = await qdrantService.search(query, role, 5);
      if (!results.length) return "";

      return results
        .filter((r: any) => r.score > 0.6)
        .map((r: any) => r.content?.slice(0, 400) || "")
        .join("\n\n");
    } catch {
      return "";
    }
  }
};

// ============================================================================
// IMAGE ANALYSIS HELPER
// ============================================================================
async function analyzeImageIfPresent(
  imageUrl?: string,
  imageBase64?: string
): Promise<string | null> {
  try {
    if (imageUrl) {
      console.log('[Image Analysis] Analyzing from URL:', imageUrl);
      const description = await analyzeImageFromUrl(imageUrl);
      return description;
    } else if (imageBase64) {
      // Remove data URL prefix if present (e.g., "data:image/jpeg;base64,")
      let base64Data = imageBase64;
      if (imageBase64.includes(',')) {
        const parts = imageBase64.split(',');
        console.log('[Image Analysis] Detected data URL prefix:', parts[0]);
        base64Data = parts[1];
      }

      console.log('[Image Analysis] Base64 data length after cleanup:', base64Data.length);

      // Analyze image from base64
      const imageBuffer = Buffer.from(base64Data, 'base64');
      console.log('[Image Analysis] Buffer size:', imageBuffer.length, 'bytes');

      const description = await getImageDescription(imageBuffer);
      return description;
    }
    return null;
  } catch (error: any) {
    console.error('[Image Analysis Error]', error);
    throw new Error(error.message || 'Unknown error during image analysis');
  }
}

// ============================================================================
// VIDEO ANALYSIS HELPER
// ============================================================================
async function analyzeVideoIfPresent(
  videoUrl?: string,
  videoBase64?: string
): Promise<string | null> {
  try {
    if (videoUrl) {
      console.log('[Video Analysis] Analyzing from URL:', videoUrl);
      const description = await analyzeVideoFromUrl(videoUrl);
      return description;
    } else if (videoBase64) {
      // Remove data URL prefix if present (e.g., "data:video/mp4;base64,")
      let base64Data = videoBase64;
      if (videoBase64.includes(',')) {
        const parts = videoBase64.split(',');
        console.log('[Video Analysis] Detected data URL prefix:', parts[0]);
        base64Data = parts[1];
      }

      console.log('[Video Analysis] Base64 data length after cleanup:', base64Data.length);

      // Analyze video from base64
      const videoBuffer = Buffer.from(base64Data, 'base64');
      console.log('[Video Analysis] Buffer size:', videoBuffer.length, 'bytes');

      const description = await getVideoDescription(videoBuffer);
      return description;
    }
    return null;
  } catch (error: any) {
    console.error('[Video Analysis Error]', error);
    throw new Error(error.message || 'Unknown error during video analysis');
  }
}

// ============================================================================
// QUICK GREETING RESPONSES (No LLM needed - instant response)
// ============================================================================
function getQuickGreetingResponse(message: string, session: SessionData): string | null {
  const lowerMessage = message.toLowerCase().trim();

  // Remove punctuation for better matching
  const cleanMessage = lowerMessage.replace(/[.,!?;:]/g, '').trim();

  // Action keywords that indicate NOT a simple greeting - check FIRST
  const actionKeywords = [
    'provide', 'provid', 'show', 'give', 'get', 'find', 'search',
    'link', 'links', 'url', 'browse', 'website',
    'artwork', 'art', 'image', 'images', 'photo', 'picture',
    'help', 'need', 'want', 'looking',
    'tell', 'explain', 'how', 'what', 'when', 'where', 'why', 'which',
    'category', 'categories', 'description',
    'seo', 'optimize', 'long', 'detailed',
    // Hindi keywords
    'do', 'de', 'dikha', 'dikhao', 'bhejo', 'chahiye', 'karo',
    'batao', 'bata', 'milega', 'kaha', 'kaise'
  ];

  // If message contains ANY action keyword, skip greeting detection
  const hasActionKeywords = actionKeywords.some(keyword => cleanMessage.includes(keyword));
  if (hasActionKeywords) {
    return null; // Not a greeting, use LLM for processing
  }

  // Simple greeting patterns - only match if NO action keywords present
  const greetingPatterns = [
    { patterns: ['hi', 'hello', 'hey', 'hii', 'hiii', 'helo'], responses: [
      "Hey there! 👋 I'm Luci, your art marketplace assistant. What can I help you with today?",
      "Hello! 🎨 I'm Luci. Ready to explore some amazing art or need help with something?",
      "Hi! ✨ Luci here! How can I assist you today?",
    ]},
    { patterns: ['good morning', 'morning', 'gud morning'], responses: [
      "Good morning! ☀️ Hope you're having a great day! How can I help you?",
      "Morning! 🌅 Ready to dive into some creative inspiration today?",
      "Good morning! 🎨 Let's make today artistically awesome!",
    ]},
    { patterns: ['good afternoon', 'afternoon', 'gud afternoon'], responses: [
      "Good afternoon! 🌤️ What can I help you with today?",
      "Afternoon! Hope your day is going well! How can I assist?",
    ]},
    { patterns: ['good evening', 'evening', 'gud evening'], responses: [
      "Good evening! 🌆 How can I help you tonight?",
      "Evening! 🎨 Ready to explore some art?",
    ]},
    { patterns: ['good night', 'goodnight', 'gn', 'gud night'], responses: [
      "Good night! 🌙 Sleep well and dream creatively! See you soon!",
      "Night night! ✨ Sweet dreams! Come back anytime!",
    ]},
    { patterns: ['how are you', 'how r u', 'how are u', 'hru', 'how you doing'], responses: [
      "I'm doing great, thanks for asking! 😊 How can I help you today?",
      "Fantastic! 🎨 Ready to help you with anything art-related! What do you need?",
      "I'm wonderful! Thanks! What brings you here today? 💡",
    ]},
    { patterns: ['thanks', 'thank you', 'thanku', 'thank u', 'ty'], responses: [
      "You're welcome! 😊 Anything else I can help with?",
      "Happy to help! 🎨 Let me know if you need anything else!",
      "No problem! ✨ I'm here whenever you need me!",
    ]},
    { patterns: ['bye', 'goodbye', 'see you', 'bye bye', 'byee'], responses: [
      "Goodbye! 👋 Come back anytime you need help!",
      "See you later! 🎨 Feel free to return whenever!",
      "Bye! ✨ Happy creating!",
    ]},
    { patterns: ['ok', 'okay', 'k', 'kk', 'cool'], responses: [
      "Great! 😊 Anything else you'd like to know?",
      "Awesome! 🎨 Let me know if you need more help!",
    ]},
  ];

  // Check if message matches any greeting pattern (only exact or very short)
  for (const greetingGroup of greetingPatterns) {
    for (const pattern of greetingGroup.patterns) {
      // Exact match only
      if (cleanMessage === pattern) {
        const randomIndex = Math.floor(Math.random() * greetingGroup.responses.length);
        return greetingGroup.responses[randomIndex];
      }

      // Very short variations like "hi there" (max 2-3 words, no complex content)
      if (cleanMessage.startsWith(pattern + ' ')) {
        const wordCount = cleanMessage.split(/\s+/).length;
        if (wordCount <= 2) {
          const randomIndex = Math.floor(Math.random() * greetingGroup.responses.length);
          return greetingGroup.responses[randomIndex];
        }
      }
    }
  }

  return null; // Not a simple greeting, use LLM
}
// ============================================================================
// MAIN CHAT ENGINE
// ============================================================================
const ChatEngine = {
  async process(request: ChatRequest): Promise<{
    success: boolean;
    response: string;
    intent: IntentResult;
    sessionId: string;
    metadata: Record<string, any>;
  }> {
    const { message, userId, role, useRAG = true, imageUrl, imageBase64, videoUrl, videoBase64, sassinessLevel: requestSassinessLevel } = request;

    // Get or create session
    const session = await SessionManager.getSession(userId);
    if (role && role !== session.role) {
      session.role = role;
    }

    // ========== GET USER SASSINESS LEVEL ==========
    let sassinessLevel: SassinessLevel = 'minimal'; // default for buyers/admins
    try {
      if (requestSassinessLevel) {
        // Use sassiness level from request if provided
        sassinessLevel = requestSassinessLevel;
      } else {
        // Fetch from database
        const userPrefs = await LuciPreferences.findOne({ userId }).lean();
        if (userPrefs && userPrefs.sassinessLevel) {
          sassinessLevel = userPrefs.sassinessLevel as SassinessLevel;
        }
      }
      console.log(`[Luci] Sassiness Level: ${sassinessLevel}`);
    } catch (error) {
      console.error('[Luci] Error fetching sassiness level, using default:', error);
    }

    // ========== IMAGE ANALYSIS (If image is provided) ==========
    let imageDescription: string | null = null;
    if (imageUrl || imageBase64) {
      try {
        console.log('[Luci] Starting image analysis...', {
          hasImageUrl: !!imageUrl,
          hasImageBase64: !!imageBase64,
          imageBase64Length: imageBase64?.length || 0,
          imageBase64Preview: imageBase64?.substring(0, 50) || ''
        });

        imageDescription = await analyzeImageIfPresent(imageUrl, imageBase64);
        console.log('[Luci] Image analyzed successfully:', imageDescription?.substring(0, 100));
      } catch (error: any) {
        console.error('[Luci] Image analysis failed:', error);
        return {
          success: false,
          response: `Sorry, I couldn't analyze the image. ${error.message}`,
          intent: { intent: "general", confidence: 1.0, entities: {} },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            error: error.message,
            timestamp: new Date().toISOString()
          }
        };
      }
    } else {
      // Check if user previously uploaded an image in this session
      const lastImageDescription = SessionManager.getLastImageDescription(userId);
      if (lastImageDescription) {
        console.log('[Luci] No new image, but found last image description in session');
        imageDescription = lastImageDescription;
      }
    }

    // ========== VIDEO ANALYSIS (If video is provided) ==========
    let videoDescription: string | null = null;
    console.log('[Luci] 🎬 Checking for video upload...', {
      hasVideoUrl: !!videoUrl,
      hasVideoBase64: !!videoBase64,
      videoBase64Length: videoBase64?.length || 0,
      videoBase64Type: typeof videoBase64
    });

    if (videoUrl || videoBase64) {
      try {
        console.log('[Luci] ✅ VIDEO DETECTED! Starting video analysis...', {
          hasVideoUrl: !!videoUrl,
          hasVideoBase64: !!videoBase64,
          videoBase64Length: videoBase64?.length || 0,
          videoBase64Preview: videoBase64?.substring(0, 100) || ''
        });

        videoDescription = await analyzeVideoIfPresent(videoUrl, videoBase64);
        console.log('[Luci] ✅ Video analyzed successfully!');
        console.log('[Luci] Video description preview:', videoDescription?.substring(0, 200));
      } catch (error: any) {
        console.error('[Luci] ❌ Video analysis failed:', error);
        console.error('[Luci] Error details:', {
          message: error.message,
          stack: error.stack
        });
        return {
          success: false,
          response: `Sorry, I couldn't analyze the video. ${error.message}`,
          intent: { intent: "general", confidence: 1.0, entities: {} },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            error: error.message,
            timestamp: new Date().toISOString()
          }
        };
      }
    } else {
      // Only use last video description from session if NO NEW IMAGE was uploaded
      // This prevents old video from overriding new image
      if (!imageDescription) {
        const lastVideoDescription = SessionManager.getLastVideoDescription(userId);
        if (lastVideoDescription) {
          console.log('[Luci] ⭐ No new video/image, using last video description from session');
          videoDescription = lastVideoDescription;
        } else {
          console.log('[Luci] ⚠️ No video detected in request and no last video in session');
        }
      } else {
        console.log('[Luci] ✅ New image uploaded, ignoring any old video in session');
      }
    }


    // If image was analyzed, prepare enhanced message and save to session
    let enhancedMessage = message;
    if (imageDescription) {
      enhancedMessage = `[User shared an image]\n\nImage Description: ${imageDescription}\n\nUser's message: ${message || "What's in this image?"}`;
      // Save image description to session for future category queries
      SessionManager.setLastImageDescription(userId, imageDescription, imageUrl);
      // Clear old video description to avoid confusion
      SessionManager.clearLastVideoDescription(userId);
      console.log('[Luci] Cleared old video description from session (new image uploaded)');
    }

    // If video was analyzed (NEW video, not from session), prepare enhanced message and save to session
    // Only save if this is a genuinely NEW video upload (videoUrl or videoBase64 was provided)
    if (videoDescription && (videoUrl || videoBase64)) {
      enhancedMessage = `[User shared a video]\n\nVideo Analysis: ${videoDescription}\n\nUser's message: ${message || "What's in this video?"}\n\n**IMPORTANT:** This is a VIDEO upload. Use the video analysis above to answer questions about category, title, and description for this artwork/content.`;
      // Save video description to session for future queries
      SessionManager.setLastVideoDescription(userId, videoDescription, videoUrl);
      // Clear old image description to avoid confusion
      SessionManager.clearLastImageDescription(userId);
      console.log('[Luci] Cleared old image description from session (new video uploaded)');
    }

//     // Add user message to history
    SessionManager.addMessage(userId, "user", enhancedMessage);

    // ========== SMART IMAGE DESCRIPTION HANDLER ==========
    // Provides SHORT, LONG, or SEO descriptions based on user request
    if (imageDescription) {
      const lowerMessage = (message || "").toLowerCase().trim();

      // Check what type of description user wants
      const wantsLongDescription = ["long", "detailed", "detail", "full", "complete", "more", "elaborate", "lambi", "puri"].some(keyword => lowerMessage.includes(keyword)) && !["user", "project", "artwork", "cart", "profile"].some(kw => lowerMessage.includes(kw));
      const wantsSEODescription = ["seo", "optimize", "optimized", "search engine", "metadata", "meta"].some(keyword => lowerMessage.includes(keyword)) && !["user", "project", "artwork", "cart", "profile"].some(kw => lowerMessage.includes(kw));
      const wantsTitleSuggestion = ["title suggest", "suggest title", "title batao", "title kya", "title de"].some(keyword => lowerMessage.includes(keyword)) || (lowerMessage === "title" && imageDescription);

      // Check if user is asking metadata questions (category, title, tags, etc.)
      const isArtworkMetadataQuery = [
        "category", "categary", "cetegary", "categorize", "which category", "what category",
        "title", "heading", "name", "title suggest", "suggest title", "title batao",
        "description", "desc", "write description", "long description",
        "tag", "tags", "keyword", "keywords", "tag suggest",
        "kya category", "kis category", "category kya", "kya hai"
      ].some(keyword => lowerMessage.includes(keyword));

      // Check if user is asking for other data (users, projects, etc.) - skip image description
      const isDataQuery = ["get", "show", "list", "fetch", "display"].some(verb => lowerMessage.includes(verb)) &&
                          ["user", "users", "project", "projects", "artwork", "artworks", "cart", "profile"].some(noun => lowerMessage.includes(noun));

      // Simple image query = User uploaded image WITHOUT any meaningful text/question
      // Show quick description ONLY when: no message, default message, or very generic query
      const isSimpleImageQuery = !isDataQuery && !isArtworkMetadataQuery && (
        !message ||                              // No message at all
        message.trim() === "" ||                 // Empty message
        message === "📷 [Image uploaded]" ||     // Default image upload message (frontend fallback)
        lowerMessage === "what's in this image?" ||  // Default question when only image uploaded
        lowerMessage === "what is this" ||
        lowerMessage === "what's this"
      );

      console.log('[Luci] 🔍 Image query classification:', {
        userMessage: message || '(empty)',
        isArtworkMetadataQuery,
        isSimpleImageQuery,
        willShowShortDesc: isSimpleImageQuery,
        willGoToGPT: !isSimpleImageQuery && !wantsSEODescription && !wantsLongDescription
      });

      // Generate appropriate response based on request type
      if (wantsTitleSuggestion) {
        // ===== TITLE SUGGESTIONS =====
        const systemPrompt = `You are a creative naming expert for artwork. Based on the image analysis, suggest 3-5 creative, professional titles.

Requirements:
- Each title should be unique and evocative
- Mix of descriptive, poetic, and SEO-friendly options
- Keep titles concise (3-7 words max)
- Focus on mood, subject, colors, or composition
- Make them marketable and memorable

Format response as a simple numbered list.`;

        const completion = await openai.chat.completions.create({
          model: "gpt-4-turbo-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Image Analysis:\n\n${imageDescription}\n\nSuggest 3-5 creative titles for this artwork.` }
          ],
          temperature: 0.8,
          max_tokens: 200
        });

        const titleSuggestions = completion.choices[0].message.content || "No titles generated";
        const response = `🎨 **Title Suggestions:**\n\n${titleSuggestions}`;

        SessionManager.addMessage(userId, "assistant", response);

        console.log(`[Luci] Provided title suggestions`);

        return {
          success: true,
          response,
          intent: { intent: "general", confidence: 1.0, entities: { imageAnalysis: true, titleSuggestions: true } },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            imageAnalyzed: true,
            responseType: "title_suggestions",
            timestamp: new Date().toISOString()
          }
        };
      } else if (wantsSEODescription) {
        // ===== SEO-OPTIMIZED TITLE & DESCRIPTION =====
        const systemPrompt = `You are an SEO expert for an AI art marketplace. Based on the image analysis, create:
1. SEO Title: A catchy, keyword-rich title (max 60 characters)
2. SEO Description: A compelling meta description (max 160 characters)

Format your response as JSON:
{
  "title": "your SEO title here",
  "description": "your SEO description here"
}`;

        const completion = await openai.chat.completions.create({
          model: "gpt-4-turbo-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Image Analysis from AWS Rekognition:\n\n${imageDescription}\n\nCreate SEO-optimized title and description with relevant art keywords.` }
          ],
          temperature: 0.7,
          max_tokens: 150
        });

        let seoTitle = "";
        let seoDescription = "";

        try {
          const seoData = JSON.parse(completion.choices[0].message.content || "{}");
          seoTitle = seoData.title || "AI Art | Digital Artwork";
          seoDescription = seoData.description || imageDescription.substring(0, 160);
        } catch {
          // Fallback if JSON parsing fails
          seoTitle = "AI Art | Digital Artwork";
          seoDescription = imageDescription.substring(0, 160);
        }

        const response = `🔍 **SEO Optimized Content:**\n\n**Title:** ${seoTitle}\n\n**Description:** ${seoDescription}\n\n*Optimized for search engines with relevant keywords*`;

        SessionManager.addMessage(userId, "assistant", response);

        console.log(`[Luci] Provided SEO-optimized title and description`);

        return {
          success: true,
          response,
          intent: { intent: "general", confidence: 1.0, entities: { imageAnalysis: true, seoDescription: true } },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            imageAnalyzed: true,
            descriptionType: "seo",
            seoTitle,
            seoDescription,
            timestamp: new Date().toISOString()
          }
        };
      } else if (wantsLongDescription) {
        // ===== LONG/DETAILED DESCRIPTION =====
        const systemPrompt = `You are an art curator and analyst. Provide a detailed, comprehensive description of the image in 4-6 sentences. Include composition, style, colors, mood, and artistic elements.`;

        const completion = await openai.chat.completions.create({
          model: "gpt-4-turbo-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Image Analysis: ${imageDescription}\n\nProvide a detailed, artistic description covering all aspects of the image.` }
          ],
          temperature: 0.7,
          max_tokens: 300
        });

        const longDescription = completion.choices[0].message.content || imageDescription;
        const response = `📖 **Detailed Description:**\n\n${longDescription}`;

        SessionManager.addMessage(userId, "assistant", response);

        console.log(`[Luci] Provided long/detailed description`);

        return {
          success: true,
          response,
          intent: { intent: "general", confidence: 1.0, entities: { imageAnalysis: true, longDescription: true } },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            imageAnalyzed: true,
            descriptionType: "long",
            timestamp: new Date().toISOString()
          }
        };
      } else if (isSimpleImageQuery) {
        // ===== SHORT DESCRIPTION (DEFAULT) =====
        // Extract Quick Summary from AWS Rekognition output
        let shortDescription = imageDescription;

        // Try to extract just the Quick Summary line
        const quickSummaryMatch = imageDescription.match(/\*\*Quick Summary:\*\*\s*([^\n]+)/);
        if (quickSummaryMatch) {
          shortDescription = quickSummaryMatch[1].trim();
        }

        const response = `🖼️ ${shortDescription}\n\n💡 Ask: "long description" | "SEO description" | "suggest title" | "what category?"`;

        SessionManager.addMessage(userId, "assistant", response);

        console.log(`[Luci] Provided AWS Rekognition quick summary`);

        return {
          success: true,
          response,
          intent: { intent: "general", confidence: 1.0, entities: { imageAnalysis: true, shortDescription: true } },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            imageAnalyzed: true,
            descriptionType: "short",
            awsRekognition: true,
            timestamp: new Date().toISOString()
          }
        };
      }
    }

    // ========== SMART VIDEO DESCRIPTION HANDLER ==========
    // Similar to image handler but for videos - supports category, title, description queries
    console.log('[Luci] 🎬 Checking video description handler...', {
      hasVideoDescription: !!videoDescription,
      videoDescriptionLength: videoDescription?.length || 0,
      message: message,
      messageLength: message?.length || 0
    });

    if (videoDescription) {
      const lowerMessage = (message || "").toLowerCase().trim();

      console.log('[Luci] 📝 Video description found! Message:', {
        original: message,
        lower: lowerMessage,
        isEmpty: !lowerMessage
      });

      // Check if user is asking for category, title, or description
      const isArtworkMetadataQuery = [
        "category", "categary", "cetegary", "categorize", "which category", "what category",
        "title", "heading", "name", "title suggest", "suggest title", "title batao",
        "description", "desc", "write description", "long description",
        "kya category", "kis category", "category kya", "kya hai", "categary batao"
      ].some(keyword => lowerMessage.includes(keyword));

      const wantsTitleSuggestion = ["title suggest", "suggest title", "title batao", "title kya", "title de"].some(keyword => lowerMessage.includes(keyword)) || (lowerMessage === "title" && videoDescription);
      const wantsDescription = ["description", "desc", "write description", "long description"].some(keyword => lowerMessage.includes(keyword));

      console.log('[Luci] 🔍 Video metadata query check:', {
        isArtworkMetadataQuery,
        wantsTitleSuggestion,
        wantsDescription
      });

      // Simple video query = User uploaded video WITHOUT any meaningful text/question
      const isSimpleVideoQuery = !lowerMessage ||
        lowerMessage === "" ||
        lowerMessage === "what's in this video?" ||
        lowerMessage === "what is this" ||
        lowerMessage === "what's this" ||
        message === "🎬 [Video uploaded]";

      console.log('[Luci] 🔍 Is simple video query?', isSimpleVideoQuery);

      if (isSimpleVideoQuery) {
        console.log('[Luci] ✅ RETURNING VIDEO DESCRIPTION DIRECTLY!');

        // Return video description directly
        const response = `${videoDescription}\n\n💡 **Tip:** Ask me: "what category?" | "title suggest" | "long description"`;

        SessionManager.addMessage(userId, "assistant", response);
        console.log(`[Luci] ✅ Video analysis description sent to user`);

        return {
          success: true,
          response,
          intent: { intent: "general", confidence: 1.0, entities: { videoAnalysis: true } },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            videoAnalyzed: true,
            descriptionType: "video_analysis",
            timestamp: new Date().toISOString()
          }
        };
      } else if (isArtworkMetadataQuery || wantsTitleSuggestion || wantsDescription) {
        console.log('[Luci] 📝 Video metadata query detected, using GPT with video context');
        // Let it fall through to GPT with enhanced message
      } else {
        console.log('[Luci] ⚠️ Not a simple video query, will use GPT');
      }
    } else {
      console.log('[Luci] ⚠️ No video description available, skipping video handler');
    }

    // ========== QUICK RESPONSE FOR SIMPLE GREETINGS (No LLM needed) ==========
    // Only use quick greeting if no image/video was shared
    if (!imageDescription && !videoDescription) {
      const simpleGreetingResponse = getQuickGreetingResponse(message, session);
      if (simpleGreetingResponse) {
        SessionManager.addMessage(userId, "assistant", simpleGreetingResponse);
        console.log(`[Luci] Quick greeting response (no LLM call)`);

        return {
          success: true,
          response: simpleGreetingResponse,
          intent: { intent: "general", confidence: 1.0, entities: {} },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            quickResponse: true,
            timestamp: new Date().toISOString()
          }
        };
      }
    }

//     // ========== PREDEFINED Q&A RESPONSES BASED ON SASSINESS LEVEL ==========
//     // Check if we have a predefined answer for this question at the user's sassiness level
    const predefinedResponse = SassinessEngine.findPredefinedResponse(message, sassinessLevel);
    if (predefinedResponse) {
      SessionManager.addMessage(userId, "assistant", predefinedResponse);
      console.log(`[Luci] Predefined Q&A response (sassiness: ${sassinessLevel}, no LLM call)`);

      return {
        success: true,
        response: predefinedResponse,
        intent: { intent: "general", confidence: 1.0, entities: { predefinedQA: true } },
        sessionId: userId,
        metadata: {
          role: session.role,
          interactionCount: session.interactionCount,
          ragUsed: false,
          quickResponse: true,
          predefinedQA: true,
          sassinessLevel,
          timestamp: new Date().toISOString()
        }
      };
    }

    // Classify intent using ORIGINAL message (not enhanced) to avoid false keyword matches
    // The enhanced message contains instruction text with words like "description" that confuse the classifier
    const intent = await IntentClassifier.classify(message, session);
    console.log(`[Luci] User: ${userId} | Intent: ${intent.intent} (${intent.confidence})`);

    // Get user behavior for personalization
    const userBehavior = await BehavioralTracker.getUserBehavior(userId);
    
    // Detect user emotion for tone adaptation
    const emotionResult = await ToneEngine.detectEmotion(enhancedMessage);
    console.log(`[Luci] Emotion detected: ${emotionResult.detectedEmotion} (${emotionResult.confidence}) → Tone: ${emotionResult.suggestedTone}`);

    let response = "";
    let ragSources = 0;
    let ragTime = 0;

    // Handle data query intent - Direct MongoDB access
    if (intent.intent === "data_query") {
      console.log(`[Luci] Data Query Detected:`, intent.entities);

      const queryResult = await MongoDBQueryEngine.executeQuery(intent, session);
      const formattedData = MongoDBQueryEngine.formatResults(queryResult);

      // ========== SPECIAL HANDLING FOR MY_PROJECTS - Direct response with sassiness ==========
      if (intent.entities?.queryType === "my_projects") {
        // Add sassiness-based intro
        const projectIntros: Record<SassinessLevel, string[]> = {
          minimal: [
            "Here are your projects:",
            "Your projects information:",
            "Project list:"
          ],
          general: [
            "Here's the scoop on your projects! 📁",
            "Let me show you your creative collection!",
            "Your projects are looking great! Here they are:"
          ],
          max: [
            "Ooh, checking out your empire, are we? 👑 Here's what you've got:",
            "Look at you, Mr./Ms. Productive! 🎨 Here are your projects:",
            "Time to admire your creative babies! Here's your project kingdom:"
          ]
        };

        const introOptions = projectIntros[sassinessLevel] || projectIntros.general;
        const intro = introOptions[Math.floor(Math.random() * introOptions.length)];

        response = `${intro}\n\n${formattedData}`;

        // Add assistant response to history
        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            dataQuery: true,
            queryType: "my_projects",
            projectCount: queryResult.count,
            sassinessLevel,
            timestamp: new Date().toISOString()
          }
        };
      }

      // Use enhanced system prompt with tone adaptation and sassiness level
      const systemPrompt = await LuciPersonality.getEnhancedSystemPrompt(
        session,
        intent,
        "",
        enhancedMessage,
        userBehavior || undefined,
        sassinessLevel
      );
      const completion = await openai.chat.completions.create({
        model: "gpt-4-turbo-preview",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `User asked: "${enhancedMessage}"\n\nDatabase results:\n${formattedData}\n\nPlease present this data in a friendly, conversational way while keeping all the information.` }
        ],
        temperature: 0.7,
        max_tokens: 800
      });

      response = completion.choices[0].message.content || formattedData;

      // Apply tone enhancement for better personalization with sassiness level
      const toneConfig = ToneEngine.generateToneConfig(
        emotionResult,
        userBehavior?.preferences?.interactionStyle || 'friendly',
        session.interactionCount < 5,
        session.interactionCount,
        sassinessLevel
      );
      response = await ToneEngine.applyTone(response, toneConfig, formattedData);

      // Apply safety guardrail
      const safetyCheck = await ToneEngine.applySafetyGuardrail(response);
      if (!safetyCheck.safe && safetyCheck.filteredResponse) {
        response = safetyCheck.filteredResponse;
      }

      // Add assistant response to history
      SessionManager.addMessage(userId, "assistant", response);

      return {
        success: true,
        response,
        intent,
        sessionId: userId,
        metadata: {
          role: session.role,
          interactionCount: session.interactionCount,
          ragUsed: false,
          dataQuery: true,
          queryResults: queryResult.count,
          ragSources: 0,
          ragProcessingTime: 0,
          timestamp: new Date().toISOString()
        }
      };
    }

    // ========== HANDLE PERSONAL DATA QUERIES - User asking about their own data ==========
    if (intent.intent === "personal_data") {
      console.log(`[Luci] ====== PERSONAL DATA HANDLER TRIGGERED ======`);
      console.log(`[Luci] Data Type:`, intent.entities?.dataType);
      console.log(`[Luci] User ID:`, userId);

      try {
        // Fetch user data from MongoDB
        const User = mongoose.model("User");
        const Artwork = mongoose.model("Artwork");
        const Project = mongoose.model("Project");

        const userData = await User.findById(userId).select('username fullName bio avtarUrl location socialLinks role status isVerified email').lean() as any;
        const artistObjectId = new mongoose.Types.ObjectId(userId);

        // Fetch artwork and project counts
        const artworkCount = await Artwork.countDocuments({ artistId: artistObjectId, status: "published" });
        const projectCount = await Project.countDocuments({ artistId: artistObjectId, status: "published" });

        // Fetch view counts
        const viewsResult = await Artwork.aggregate([
          { $match: { artistId: artistObjectId, status: "published" } },
          { $group: { _id: null, totalViews: { $sum: "$viewsCount" }, totalLikes: { $sum: "$likesCount" } } }
        ]);
        const totalViews = viewsResult[0]?.totalViews || 0;
        const totalLikes = viewsResult[0]?.totalLikes || 0;

        // Build user context for LLM
        const userContext = {
          name: userData?.fullName || userData?.username || 'Not set',
          username: userData?.username || 'Not set',
          email: userData?.email || 'Not set',
          bio: userData?.bio || 'Not set yet',
          location: userData?.location || 'Not specified',
          role: userData?.role || 'artist',
          isVerified: userData?.isVerified || false,
          artworkCount,
          projectCount,
          totalViews,
          totalLikes
        };

        console.log(`[Luci] User context:`, userContext);

        // Generate LLM response based on the data type and sassiness level
        const dataType = intent.entities?.dataType || 'profile';
        const originalQuery = intent.entities?.originalQuery || message;

        // Build system prompt with sassiness
        const sassinessModifier = SassinessEngine.getSystemPromptModifier(sassinessLevel);

        const systemPrompt = `You are Luci, the helpful AI assistant for Lucid Art platform.
${sassinessModifier}

The user is asking about their personal data. Here is their profile information:

USER PROFILE:
- Name: ${userContext.name}
- Username: @${userContext.username}
- Email: ${userContext.email}
- Bio: ${userContext.bio}
- Location: ${userContext.location}
- Role: ${userContext.role}
- Verified: ${userContext.isVerified ? 'Yes ✓' : 'No'}

STATISTICS:
- Published Artworks: ${userContext.artworkCount}
- Published Projects: ${userContext.projectCount}
- Total Views: ${userContext.totalViews}
- Total Likes: ${userContext.totalLikes}

Respond to the user's question using their actual data. Be conversational and helpful. Keep the response concise.`;

        const llmResponse = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: originalQuery }
          ],
          temperature: 0.7,
          max_tokens: 300
        });

        response = llmResponse.choices[0]?.message?.content || "I couldn't retrieve your information at the moment.";

        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            personalDataQuery: true,
            dataType,
            sassinessLevel,
            timestamp: new Date().toISOString()
          }
        };
      } catch (error: any) {
        console.error('[Luci] Personal data handler error:', error);
        response = SassinessEngine.getError(sassinessLevel) + " I couldn't retrieve your personal information right now. Please try again.";

        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            personalDataQuery: true,
            error: error.message,
            timestamp: new Date().toISOString()
          }
        };
      }
    }

//     // Handle viewer analytics query - When user asks about profile/work views
    if (intent.intent === "analytics" && intent.entities?.queryType === "viewer_stats") {
      console.log(`[Luci] ====== VIEWER ANALYTICS HANDLER TRIGGERED ======`);
      console.log(`[Luci] Intent:`, intent);
      console.log(`[Luci] User ID:`, userId);
      console.log(`[Luci] Session Role:`, session.role);

      try {
        // Import models
        const Artwork = mongoose.model("Artwork");
        const Project = mongoose.model("Project");
        const artistObjectId = new mongoose.Types.ObjectId(userId);

        // Fetch total artwork views (sum of viewsCount for all published artworks)
        const artworkViewsResult = await Artwork.aggregate([
          { $match: { artistId: artistObjectId, status: "published" } },
          { $group: { _id: null, totalViews: { $sum: "$viewsCount" }, artworkCount: { $sum: 1 } } }
        ]);

        // Fetch total project views (sum of viewsCount for all published projects)
        // Note: Project model may not have viewsCount field, so we'll try to get it safely
        let totalProjectViews = 0;
        let projectCount = 0;
        try {
          const projectViewsResult = await Project.aggregate([
            { $match: { artistId: artistObjectId, status: "published" } },
            { $group: { _id: null, totalViews: { $sum: { $ifNull: ["$viewsCount", 0] } }, projectCount: { $sum: 1 } } }
          ]);
          totalProjectViews = projectViewsResult[0]?.totalViews || 0;
          projectCount = projectViewsResult[0]?.projectCount || 0;
        } catch (error) {
          // If viewsCount field doesn't exist, just get project count
          const projects = await Project.find({ artistId: artistObjectId, status: "published" }).lean();
          projectCount = projects.length;
          totalProjectViews = 0;
        }

        const totalArtworkViews = artworkViewsResult[0]?.totalViews || 0;
        const artworkCount = artworkViewsResult[0]?.artworkCount || 0;
        const totalViews = totalArtworkViews + totalProjectViews;

        // Select response based on sassiness level
        const analyticsResponsesBySassiness: Record<SassinessLevel, string[]> = {
          minimal: [
            "You can find all that info in your account page.",
            "Here's your view statistics.",
            "Your analytics are available in your account."
          ],
          general: [
            "You can find all that great info in your account page.",
            "Easy peasy. You can find all that great info in your account page.",
            "Here's what I found for you!"
          ],
          max: [
            "Want to bask in all your glory, eh? I get it. Check this out!",
            "Ooh, someone's checking their fame stats! Love it!",
            "Look at you, checking your numbers like a pro artist!"
          ]
        };
        const analyticsResponses = analyticsResponsesBySassiness[sassinessLevel] || analyticsResponsesBySassiness.general;
        const randomResponse = analyticsResponses[Math.floor(Math.random() * analyticsResponses.length)];

        // Format viewer data
        let viewerData = `\n\n📊 **Your View Stats:**\n\n`;
        viewerData += `🎨 **Artwork Views:** ${totalArtworkViews.toLocaleString()} (across ${artworkCount} published ${artworkCount === 1 ? 'artwork' : 'artworks'})\n`;
        if (projectCount > 0) {
          viewerData += `📁 **Project Views:** ${totalProjectViews.toLocaleString()} (across ${projectCount} published ${projectCount === 1 ? 'project' : 'projects'})\n`;
        }
        viewerData += `✨ **Total Views:** ${totalViews.toLocaleString()}\n`;

        response = randomResponse + viewerData;

        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            viewerAnalytics: true,
            totalArtworkViews,
            totalProjectViews,
            totalViews,
            artworkCount,
            projectCount,
            timestamp: new Date().toISOString()
          }
        };
      } catch (error: any) {
        console.error('[Viewer Analytics Error]', error);
        response = "You can find all that great info in your account page.";
        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            viewerAnalytics: true,
            error: error.message,
            timestamp: new Date().toISOString()
          }
        };
      }
    }

    // Handle image/video category query - When user asks about category of uploaded media
    if (intent.intent === "image_category") {
      console.log(`[Luci] Media Category Query Detected:`, intent.entities);

      // Check if we have image OR video context (either from current request or previous session)
      // Priority: current video > current image > session video > session image
      let currentMediaDescription: string | null | undefined;
      let mediaType: string;

      if (videoDescription) {
        currentMediaDescription = videoDescription;
        mediaType = "video";
      } else if (imageDescription) {
        currentMediaDescription = imageDescription;
        mediaType = "image";
      } else if (session.lastVideoDescription) {
        currentMediaDescription = session.lastVideoDescription;
        mediaType = "video";
      } else if (session.lastImageDescription) {
        currentMediaDescription = session.lastImageDescription;
        mediaType = "image";
      } else {
        currentMediaDescription = null;
        mediaType = "unknown";
      }

      console.log('[Luci] Media context check:', {
        hasImage: !!imageDescription || !!session.lastImageDescription,
        hasVideo: !!videoDescription || !!session.lastVideoDescription,
        hasAny: !!currentMediaDescription,
        mediaType: mediaType
      });

      if (!currentMediaDescription) {
        // No media context - ask user to share media first
        response = "🖼️ Please share an image or video first to get its category! Upload media, then ask about its category. 😊";
        
        SessionManager.addMessage(userId, "assistant", response);
        
        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            categoryQuery: true,
            hasMediaContext: false,
            timestamp: new Date().toISOString()
          }
        };
      }

      // Search for matching categories in Qdrant using media description
      const categoryResult = await qdrantService.searchCategoryByDescription(currentMediaDescription, 3);

      if (categoryResult.bestMatch) {
        // Short, accurate response (1-2 lines)
        const confidencePercent = (categoryResult.bestMatch.score * 100).toFixed(0);
        const bestCategory = categoryResult.bestMatch.label;

        // Build concise response
        response = `✅ **${bestCategory}** (${confidencePercent}% match)`;

        // Add alternative categories only if they're close matches (>60%)
        const closeAlternatives = categoryResult.categories
          .slice(1, 3)
          .filter(cat => cat.score >= 0.6);

        if (closeAlternatives.length > 0) {
          const altNames = closeAlternatives.map(cat => cat.label).join(", ");
          response += `\nAlternatives: ${altNames}`;
        }
      } else {
        // No matching category found
        response = `🤔 No matching category found for this ${mediaType}.`;
      }

      // Add assistant response to history
      SessionManager.addMessage(userId, "assistant", response);

      return {
        success: true,
        response,
        intent,
        sessionId: userId,
        metadata: {
          role: session.role,
          interactionCount: session.interactionCount,
          ragUsed: false,
          categoryQuery: true,
          hasMediaContext: true,
          mediaType: mediaType,
          matchedCategory: categoryResult.bestMatch?.label,
          categoryScore: categoryResult.bestMatch?.score,
          alternativeCategories: categoryResult.categories.slice(1, 4).map(c => c.label),
          timestamp: new Date().toISOString()
        }
      };
    }

    // Handle image/video title suggestion query - When user asks for title suggestions
    if (intent.intent === "image_title") {
      console.log(`[Luci] Media Title Query Detected:`, intent.entities);

      // Check if we have image OR video context (either from current request or previous session)
      // Priority: current video > current image > session video > session image
      let currentMediaDescription: string | null | undefined;
      let mediaType: string;

      if (videoDescription) {
        currentMediaDescription = videoDescription;
        mediaType = "video";
      } else if (imageDescription) {
        currentMediaDescription = imageDescription;
        mediaType = "image";
      } else if (session.lastVideoDescription) {
        currentMediaDescription = session.lastVideoDescription;
        mediaType = "video";
      } else if (session.lastImageDescription) {
        currentMediaDescription = session.lastImageDescription;
        mediaType = "image";
      } else {
        currentMediaDescription = null;
        mediaType = "unknown";
      }

      console.log('[Luci] Title query - Media context check:', {
        hasImage: !!imageDescription || !!session.lastImageDescription,
        hasVideo: !!videoDescription || !!session.lastVideoDescription,
        hasAny: !!currentMediaDescription,
        mediaType: mediaType
      });

      if (!currentMediaDescription) {
        // No media context - ask user to share media first
        response = "📝 Please share an image or video first! Upload your media, then I'll suggest creative titles for it. 😊";

        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            titleQuery: true,
            hasMediaContext: false,
            timestamp: new Date().toISOString()
          }
        };
      }

      // Use GPT to generate creative title suggestions based on media analysis
      try {
        const titlePrompt = `Based on this ${mediaType} analysis, suggest 3 creative, catchy titles for an artwork listing.

${mediaType.toUpperCase()} ANALYSIS:
${currentMediaDescription}

INSTRUCTIONS:
- Generate 3 unique, creative titles
- Each title should be engaging and marketable
- Keep titles concise (3-8 words)
- Format as numbered list
- Use professional English language ONLY
- NO Hindi or mixed language

Example format:
1. [Title 1]
2. [Title 2]
3. [Title 3]`;

        const completion = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: "You are a creative marketing expert specializing in artwork titles. Generate engaging, professional titles in English only." },
            { role: "user", content: titlePrompt }
          ],
          temperature: 0.8,
          max_tokens: 200
        });

        const titleSuggestions = completion.choices[0]?.message?.content?.trim() || "No titles generated";

        response = `📝 **Title Suggestions for your ${mediaType}:**\n\n${titleSuggestions}`;

        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            titleQuery: true,
            hasMediaContext: true,
            mediaType: mediaType,
            timestamp: new Date().toISOString()
          }
        };
      } catch (error) {
        console.error('[Title Generation Error]', error);
        response = "❌ Sorry, I encountered an error generating titles. Please try again.";
        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            titleQuery: true,
            hasMediaContext: true,
            mediaType: mediaType,
            error: true,
            timestamp: new Date().toISOString()
          }
        };
      }
    }

    // Handle image/video description writing query - When user asks for description
    if (intent.intent === "image_description") {
      console.log(`[Luci] ====== DESCRIPTION GENERATION STARTED ======`);
      console.log(`[Luci] Media Description Query Detected:`, intent.entities);

      // Check if we have image OR video context (either from current request or previous session)
      // Priority: current video > current image > session video > session image
      const currentImageDescription = imageDescription || session.lastImageDescription;
      const currentVideoDescription = videoDescription || session.lastVideoDescription;

      // Prioritize video description if available (video takes precedence)
      let currentMediaDescription: string | null | undefined;
      let mediaType: string;

      if (videoDescription) {
        // Current request has video - use it
        currentMediaDescription = videoDescription;
        mediaType = "video";
      } else if (imageDescription) {
        // Current request has image - use it
        currentMediaDescription = imageDescription;
        mediaType = "image";
      } else if (session.lastVideoDescription) {
        // Session has video description - use it
        currentMediaDescription = session.lastVideoDescription;
        mediaType = "video";
      } else if (session.lastImageDescription) {
        // Session has image description - use it
        currentMediaDescription = session.lastImageDescription;
        mediaType = "image";
      } else {
        currentMediaDescription = null;
        mediaType = "unknown";
      }

      console.log('[Luci] Description query - Media context check:', {
        hasImage: !!currentImageDescription,
        hasVideo: !!currentVideoDescription,
        hasAny: !!currentMediaDescription,
        mediaType: mediaType,
        mediaDescriptionLength: currentMediaDescription?.length || 0
      });

      if (!currentMediaDescription) {
        // No media context - ask user to share media first
        console.log('[Luci] No media context found - asking user to upload media');
        response = "📄 Please share an image or video first! Upload your media, then I'll write a professional description for it. 😊";

        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            descriptionQuery: true,
            hasMediaContext: false,
            timestamp: new Date().toISOString()
          }
        };
      }

      // Use GPT to generate professional description based on media analysis
      console.log('[Luci] Generating description using GPT-4o-mini with artwork reference...');
      try {
        const descriptionPrompt = `You are writing a professional description for an artwork/media listing on an art marketplace.

ARTWORK ANALYSIS (from AI vision):
${currentMediaDescription}

Based on this ${mediaType} analysis above, write a compelling, professional description that:
- Is 3-5 sentences long
- Highlights the key visual elements, composition, and mood
- Uses descriptive, marketable language suitable for art buyers
- Focuses on what makes this artwork unique and appealing
- Is in professional English ONLY (no Hindi or other languages)

Write ONLY the description, no additional commentary.`;

        console.log('[Luci] Sending prompt to OpenAI for description generation...');
        const completion = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: "You are a professional art copywriter specializing in creating compelling descriptions for artwork listings. Write engaging, professional descriptions that help sell artwork. Always respond in English only." },
            { role: "user", content: descriptionPrompt }
          ],
          temperature: 0.7,
          max_tokens: 400
        });

        const descriptionText = completion.choices[0]?.message?.content?.trim() || "No description generated";
        console.log(`[Luci] Description generated successfully (${descriptionText.length} chars)`);

        response = `📄 **Professional Description for your ${mediaType}:**\n\n${descriptionText}`;
        console.log(`[Luci] ====== DESCRIPTION GENERATION COMPLETED ======`);

        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            descriptionQuery: true,
            hasMediaContext: true,
            mediaType: mediaType,
            timestamp: new Date().toISOString()
          }
        };
      } catch (error) {
        console.error('[Description Generation Error]', error);
        response = "❌ Sorry, I encountered an error generating description. Please try again.";
        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: true,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            ragUsed: false,
            descriptionQuery: true,
            hasMediaContext: true,
            mediaType: mediaType,
            error: true,
            timestamp: new Date().toISOString()
          }
        };
      }
    }

    // Handle navigation/page URL query - User wants a specific page URL
    if (intent.intent === "navigation") {
      console.log(`[Luci] Navigation Query Detected:`, intent.entities);

      const { requestedPage, pageUrl, allPages } = intent.entities;

      let response: string;

      if (requestedPage && pageUrl) {
        // User asked for a specific page
        const pageNameFormatted = requestedPage
          .replace(/([A-Z])/g, ' $1')
          .replace(/^./, (str: string) => str.toUpperCase())
          .trim();

        response = `🔗 **${pageNameFormatted}**\n\nHere's the link you requested:\n👉 ${pageUrl}\n\nClick the link to go directly to the ${pageNameFormatted.toLowerCase()}.`;
      } else {
        // User asked for a URL but we couldn't identify which page
        // Show all available pages
        response = `📍 **Platform Page URLs**\n\nI'm not sure which page you're looking for. Here are all our platform pages:\n\n`;

        response += `**🔐 Authentication:**\n`;
        response += `• Login: ${allPages.login.url}\n`;
        response += `• Sign Up (Buyer): ${allPages.signup.url}\n`;
        response += `• Sign Up (Artist/Creator): ${allPages.artistSignup.url}\n`;
        response += `• Forgot Password: ${allPages.forgotPassword.url}\n\n`;

        response += `**🏠 Main Pages:**\n`;
        response += `• Home: ${allPages.home.url}\n`;
        response += `• Explore Art: ${allPages.explore.url}\n\n`;

        response += `**🎨 Artist Pages:**\n`;
        response += `• Artist Dashboard: ${allPages.artistDashboard.url}\n`;
        response += `• Artist Profile: ${allPages.artistProfile.url}\n`;
        response += `• Upload Artwork: ${allPages.artistUpload.url}\n`;
        response += `• Projects: ${allPages.artistProjects.url}\n`;
        response += `• Analytics: ${allPages.artistAnalytics.url}\n\n`;

        response += `**🛒 Buyer Pages:**\n`;
        response += `• Buyer Dashboard: ${allPages.buyerDashboard.url}\n`;
        response += `• Cart: ${allPages.cart.url}\n`;
        response += `• Orders: ${allPages.orders.url}\n\n`;

        response += `💡 *Tell me which page you need and I'll give you the direct link!*`;
      }

      // Save to session and return
      SessionManager.addMessage(userId, "user", message);
      SessionManager.addMessage(userId, "assistant", response);

      return {
        success: true,
        response,
        intent,
        sessionId: userId,
        metadata: {
          role: session.role,
          interactionCount: session.interactionCount,
          ragUsed: false,
          navigationQuery: true,
          requestedPage,
          timestamp: new Date().toISOString()
        }
      };
    }

    // Handle artwork search query - User wants to find artwork matching description
    if (intent.intent === "artwork_search") {
      console.log(`[Luci] Artwork Search Query Detected:`, intent.entities);

      const FRONTEND_BASE_URL = "https://luciai-forntend.vercel.app/buyer/dashboard";
      const MIN_MATCH_THRESHOLD = 0.35; // 35% minimum match for better results

      // Helper function to extract description from chat history
      const getRecentDescriptionFromHistory = (): string | null => {
        // Look for recent assistant messages that contain image/SEO descriptions
        const recentMessages = session.history.slice(-10);
        for (let i = recentMessages.length - 1; i >= 0; i--) {
          const msg = recentMessages[i];
          if (msg.role === 'assistant') {
            // Check for SEO description patterns
            if (msg.content.includes('SEO-Friendly Description') || 
                msg.content.includes('Image Description') ||
                msg.content.includes('Category:')) {
              // Extract meaningful description from the message
              const detailedMatch = msg.content.match(/Detailed Description[:\s]*([^\n]+(?:\n[^\n]+)*?)(?=\n\n|💡|$)/i);
              const shortMatch = msg.content.match(/Short Description[:\s]*([^\n]+)/i);
              const imageDescMatch = msg.content.match(/Image Description[:\s]*([^\n]+)/i);
              
              if (detailedMatch) return detailedMatch[1].trim();
              if (shortMatch) return shortMatch[1].trim();
              if (imageDescMatch) return imageDescMatch[1].trim();
            }
          }
          // Check if user provided a description in their message
          if (msg.role === 'user' && msg.content.length > 50 && !msg.content.match(/^(link|get|show|find|browse)/i)) {
            return msg.content;
          }
        }
        return null;
      };

      // Helper to extract description from current message (if user pasted a description)
      const extractDescriptionFromMessage = (msg: string): string | null => {
        // Remove common request keywords to get the actual description
        const cleanedMsg = msg
          .replace(/\b(link|links|do|de|bhejo|dedo|bhej|get|give|show|find|browse|search|image|artwork|art|similar|matching|chahiye|dikha|dikhao|kaha|milega|kaise)\b/gi, '')
          .replace(/\b(for|of|like|this|that|ye|wo|aise|esha|based|on|according|to|related)\b/gi, '')
          .replace(/[?!.,;]/g, '')
          .replace(/\s+/g, ' ')
          .trim();

        // If remaining text is substantial (more than 15 chars), use it as description
        if (cleanedMsg.length > 15) {
          return cleanedMsg;
        }
        return null;
      };

      // Determine search description - Priority order:
      // 1. Current image analysis
      // 2. Session's last image description
      // 3. Description extracted from current message
      // 4. Description from recent chat history
      // 5. Original message as fallback
      let searchDescription = imageDescription || session.lastImageDescription;
      let isImageBased = !!(imageDescription || session.lastImageDescription);

      if (!searchDescription) {
        // Try to extract description from current message
        const extractedDesc = extractDescriptionFromMessage(message);
        if (extractedDesc) {
          searchDescription = extractedDesc;
          isImageBased = false;
        }
      }

      if (!searchDescription) {
        // Try to get from chat history
        const historyDesc = getRecentDescriptionFromHistory();
        if (historyDesc) {
          searchDescription = historyDesc;
          isImageBased = true; // Treat as image-based since it came from previous analysis
        }
      }

      if (!searchDescription) {
        // Final fallback to message
        searchDescription = message;
        isImageBased = false;
      }

      console.log(`[Luci] Artwork Search - Using description: ${searchDescription.substring(0, 100)}...`);

      try {
        // Search for matching categories in Qdrant with higher limit to get more matches
        const categoryResult = await qdrantService.searchCategoryByDescription(searchDescription, 15);
        
        console.log(`[Luci] Category Search Results:`, categoryResult.categories.map(c => `${c.label}: ${(c.score*100).toFixed(1)}%`));

        // Filter categories with score >= threshold
        const matchingCategories = categoryResult.categories.filter(cat => cat.score >= MIN_MATCH_THRESHOLD);

        if (matchingCategories.length > 0) {
          // Generate links for all matching categories (max 5)
          // Ensure categoryId is lowercase to match frontend options
          const categoryLinks = matchingCategories.slice(0, 5).map(cat => ({
            label: cat.label,
            categoryId: cat.categoryId.toLowerCase(),
            score: cat.score,
            link: `${FRONTEND_BASE_URL}?categories=${cat.categoryId.toLowerCase()}`
          }));

          // Build response with all matching category links
          response = `🎨 **Artwork Search Results**\n\n`;
          if (isImageBased) {
            response += `Based on your image, here are the best matching categories:\n\n`;
          } else {
            response += `Based on "${searchDescription.substring(0, 50)}${searchDescription.length > 50 ? '...' : ''}", here are the best matches:\n\n`;
          }

          categoryLinks.forEach((cat, idx) => {
            const confidencePercent = (cat.score * 100).toFixed(0);
            response += `**${idx + 1}. ${cat.label}** (${confidencePercent}% match)\n`;
            response += `   🔗 Browse: ${cat.link}\n\n`;
          });

          response += `💡 **Tip:** Click any link to explore artworks in that category!`;

          SessionManager.addMessage(userId, "assistant", response);

          return {
            success: true,
            response,
            intent,
            sessionId: userId,
            metadata: {
              role: session.role,
              interactionCount: session.interactionCount,
              ragUsed: false,
              artworkSearch: true,
              isImageBased,
              matchingCategories: categoryLinks.map(c => ({
                label: c.label,
                categoryId: c.categoryId,
                score: c.score,
                link: c.link
              })),
              totalMatches: categoryLinks.length,
              timestamp: new Date().toISOString()
            }
          };
        } else if (categoryResult.bestMatch) {
          // No categories above threshold, but we have some results - show best match anyway
          const bestCat = categoryResult.bestMatch;
          // Ensure categoryId is lowercase to match frontend options
          const link = `${FRONTEND_BASE_URL}?categories=${bestCat.categoryId.toLowerCase()}`;
          const confidencePercent = (bestCat.score * 100).toFixed(0);

          response = `🎨 **Artwork Search Results**\n\n`;
          if (isImageBased) {
            response += `Best matching category for your image:\n\n`;
          } else {
            response += `Best matching category found:\n\n`;
          }
          response += `**${bestCat.label}** (${confidencePercent}% match)\n`;
          response += `🔗 Browse: ${link}\n\n`;
          response += `💡 Click the link to explore artworks in this category!`;

          SessionManager.addMessage(userId, "assistant", response);

          return {
            success: true,
            response,
            intent,
            sessionId: userId,
            metadata: {
              role: session.role,
              interactionCount: session.interactionCount,
              ragUsed: false,
              artworkSearch: true,
              isImageBased,
              matchingCategories: [{
                label: bestCat.label,
                categoryId: bestCat.categoryId,
                score: bestCat.score,
                link
              }],
              totalMatches: 1,
              timestamp: new Date().toISOString()
            }
          };
        } else {
          // No categories found at all
          response = `🔍 **No Matching Categories Found**\n\n`;
          if (isImageBased) {
            response += `Couldn't find categories matching your image.\n\n`;
          } else {
            response += `Couldn't find categories matching "${searchDescription.substring(0, 40)}${searchDescription.length > 40 ? '...' : ''}"\n\n`;
          }
          response += `💡 **Try:**\n`;
          response += `• Describe in different words (e.g., "abstract art", "nature landscape")\n`;
          if (!isImageBased) {
            response += `• Upload an image for better results\n`;
          }
          response += `• Browse all categories: ${FRONTEND_BASE_URL}\n`;

          SessionManager.addMessage(userId, "assistant", response);

          return {
            success: true,
            response,
            intent,
            sessionId: userId,
            metadata: {
              role: session.role,
              interactionCount: session.interactionCount,
              ragUsed: false,
              artworkSearch: true,
              matchingCategories: [],
              totalMatches: 0,
              timestamp: new Date().toISOString()
            }
          };
        }
      } catch (error: any) {
        console.error('[Artwork Search Error]', error);
        response = `😕 Sorry, there was an error searching for artworks. Please try again.`;

        SessionManager.addMessage(userId, "assistant", response);

        return {
          success: false,
          response,
          intent,
          sessionId: userId,
          metadata: {
            role: session.role,
            error: error.message,
            timestamp: new Date().toISOString()
          }
        };
      }
    }

    // Use LangChain RAG chain if enabled
    if (useRAG) {
      const ragRole = session.role === "artist" ? "artist" : "buyer";

      // Use conversational RAG if there's chat history, otherwise use standard RAG
      let ragResult;
      if (session.history.length > 0) {
        // Use conversational RAG with chat history
        const chatHistory = session.history.slice(-8).map(h => ({
          role: h.role as "user" | "assistant",
          content: h.content
        }));

        ragResult = await RAGEngine.askWithConversationalRAG(enhancedMessage, ragRole, chatHistory, {
          limit: 5
        });
      } else {
        // Use standard RAG for first message
        ragResult = await RAGEngine.askWithRAG(enhancedMessage, ragRole, {
          limit: 5,
          expandQuery: true,
          rerank: false
        });
      }

      if (ragResult.answer && ragResult.sources > 0) {
        // Got answer from RAG chain - use it
        response = ragResult.answer;
        ragSources = ragResult.sources;
        ragTime = ragResult.processingTime;

        // Add enhanced personality with tone adaptation and sassiness level
        const personalityPrompt = await LuciPersonality.getEnhancedSystemPrompt(
          session,
          intent,
          "",
          enhancedMessage,
          userBehavior || undefined,
          sassinessLevel
        );
        const historyMessages = session.history.slice(-6).map(h => ({
          role: h.role as "user" | "assistant",
          content: h.content
        }));

        // Enhance RAG answer with personality and tone
        const completion = await openai.chat.completions.create({
          model: "gpt-4-turbo-preview",
          messages: [
            { role: "system", content: `${personalityPrompt}\n\nEnhance this response with your personality while keeping the factual information intact:\n\n${response}` },
            ...historyMessages.slice(-4),
            { role: "user", content: enhancedMessage }
          ],
          temperature: 0.7,
          max_tokens: 600
        });

        response = completion.choices[0].message.content || response;

        // Apply tone enhancement for personalized responses with sassiness level
        const toneConfig = ToneEngine.generateToneConfig(
          emotionResult,
          userBehavior?.preferences?.interactionStyle || 'friendly',
          session.interactionCount < 5,
          session.interactionCount,
          sassinessLevel
        );
        response = await ToneEngine.applyTone(response, toneConfig, ragResult.answer);

        // Apply safety guardrail
        const safetyCheck = await ToneEngine.applySafetyGuardrail(response);
        if (!safetyCheck.safe && safetyCheck.filteredResponse) {
          response = safetyCheck.filteredResponse;
        }
      }
    }

    // Fallback to regular chat if RAG didn't produce results
    if (!response) {
      const ragContext = "";
      const systemPrompt = await LuciPersonality.getEnhancedSystemPrompt(
        session,
        intent,
        ragContext,
        enhancedMessage,
        userBehavior || undefined,
        sassinessLevel
      );
      const historyMessages = session.history.slice(-10).map(h => ({
        role: h.role as "user" | "assistant",
        content: h.content
      }));

      const completion = await openai.chat.completions.create({
        model: "gpt-4-turbo-preview",
        messages: [
          { role: "system", content: systemPrompt },
          ...historyMessages
        ],
        temperature: 0.7,
        max_tokens: 600
      });

      response = completion.choices[0].message.content || "I'm here to help! Could you rephrase that?";
      
      // Apply tone enhancement even for fallback responses with sassiness level
      const toneConfig = ToneEngine.generateToneConfig(
        emotionResult,
        userBehavior?.preferences?.interactionStyle || 'friendly',
        session.interactionCount < 5,
        session.interactionCount,
        sassinessLevel
      );
      response = await ToneEngine.applyTone(response, toneConfig);

      // Apply safety guardrail
      const safetyCheck = await ToneEngine.applySafetyGuardrail(response);
      if (!safetyCheck.safe && safetyCheck.filteredResponse) {
        response = safetyCheck.filteredResponse;
      }
    }

    // Add assistant response to history
    SessionManager.addMessage(userId, "assistant", response);

    // Track interaction with emotion data for learning
    await BehavioralTracker.trackInteraction(
      userId, 
      intent, 
      enhancedMessage, 
      response,
      emotionResult
    );

    // Track search if recommendation
    if (intent.intent === "recommendation") {
      SessionManager.trackActivity(userId, "search", { query: enhancedMessage });
    }

    return {
      success: true,
      response,
      intent,
      sessionId: userId,
      metadata: {
        role: session.role,
        interactionCount: session.interactionCount,
        ragUsed: useRAG,
        ragSources,
        ragProcessingTime: ragTime,
        imageAnalyzed: !!imageDescription,
        imageDescription: imageDescription || undefined,
        videoAnalyzed: !!videoDescription,
        videoDescription: videoDescription || undefined,
        emotionDetected: emotionResult.detectedEmotion,
        toneApplied: emotionResult.suggestedTone,
        preferredStyle: userBehavior?.preferences?.interactionStyle || 'friendly',
        sassinessLevel,
        timestamp: new Date().toISOString()
      }
    };
  },

  async processStream(request: ChatRequest, res: Response): Promise<void> {
    const { message, userId, role, useRAG = true, imageUrl, imageBase64, videoUrl, videoBase64, sassinessLevel: requestSassinessLevel } = request;

    const session = await SessionManager.getSession(userId);
    if (role && role !== session.role) session.role = role;

    // ========== GET USER SASSINESS LEVEL (Streaming) ==========
    let sassinessLevel: SassinessLevel = 'minimal'; // default for buyers/admins
    try {
      if (requestSassinessLevel) {
        sassinessLevel = requestSassinessLevel;
      } else {
        const userPrefs = await LuciPreferences.findOne({ userId }).lean();
        if (userPrefs && userPrefs.sassinessLevel) {
          sassinessLevel = userPrefs.sassinessLevel as SassinessLevel;
        }
      }
      console.log(`[Luci Stream] Sassiness Level: ${sassinessLevel}`);
    } catch (error) {
      console.error('[Luci Stream] Error fetching sassiness level, using default:', error);
    }

    // ========== IMAGE ANALYSIS (If image is provided) ==========
    let imageDescription: string | null = null;
    if (imageUrl || imageBase64) {
      try {
        imageDescription = await analyzeImageIfPresent(imageUrl, imageBase64);
        console.log('[Luci] Image analyzed successfully (streaming)');
      } catch (error: any) {
        console.error('[Luci] Image analysis failed (streaming):', error);
        res.write(`data: ${JSON.stringify({ type: "error", error: `Failed to analyze image: ${error.message}` })}\n\n`);
        res.end();
        return;
      }
    }

    // ========== VIDEO ANALYSIS (If video is provided) ==========
    let videoDescription: string | null = null;
    if (videoUrl || videoBase64) {
      try {
        videoDescription = await analyzeVideoIfPresent(videoUrl, videoBase64);
        console.log('[Luci] Video analyzed successfully (streaming)');
      } catch (error: any) {
        console.error('[Luci] Video analysis failed (streaming):', error);
        res.write(`data: ${JSON.stringify({ type: "error", error: `Failed to analyze video: ${error.message}` })}\n\n`);
        res.end();
        return;
      }
    }

    // If image was analyzed, prepare enhanced message
    let enhancedMessage = message;
    if (imageDescription) {
      enhancedMessage = `[User shared an image]\n\nImage Description: ${imageDescription}\n\nUser's message: ${message || "What's in this image?"}`;
      // Save image description to session for future category queries
      SessionManager.setLastImageDescription(userId, imageDescription, imageUrl);
      // Clear old video description to avoid confusion
      SessionManager.clearLastVideoDescription(userId);
      console.log('[Luci Stream] Cleared old video description from session (new image uploaded)');
    }

    // If video was analyzed (NEW video, not from session), prepare enhanced message
    // Only save if this is a genuinely NEW video upload (videoUrl or videoBase64 was provided)
    if (videoDescription && (videoUrl || videoBase64)) {
      enhancedMessage = `[User shared a video]\n\nVideo Analysis: ${videoDescription}\n\nUser's message: ${message || "What's in this video?"}\n\n**IMPORTANT:** This is a VIDEO upload. Use the video analysis above to answer questions about category, title, and description for this artwork/content.`;
      // Save video description to session for future queries
      SessionManager.setLastVideoDescription(userId, videoDescription, videoUrl);
      // Clear old image description to avoid confusion
      SessionManager.clearLastImageDescription(userId);
      console.log('[Luci Stream] Cleared old image description from session (new video uploaded)');
    }

//     SessionManager.addMessage(userId, "user", enhancedMessage);

//     // ========== SMART VIDEO DESCRIPTION HANDLER (STREAMING) ==========
    if (videoDescription) {
      const lowerMessage = (message || "").toLowerCase().trim();

      const isSimpleVideoQuery = !lowerMessage ||
        lowerMessage === "" ||
        lowerMessage === "what's in this video?" ||
        lowerMessage === "what is this" ||
        lowerMessage === "what's this" ||
        message === "🎬 [Video uploaded]";

      if (isSimpleVideoQuery) {
        // Stream video description
        const response = `${videoDescription}\n\n💡 **Tip:** You can ask me specific questions about the video content!`;

        res.write(`data: ${JSON.stringify({ type: "start" })}\n\n`);

        // Stream the response word by word for effect
        const words = response.split(' ');
        for (const word of words) {
          res.write(`data: ${JSON.stringify({ type: "token", content: word + ' ' })}\n\n`);
          await new Promise(resolve => setTimeout(resolve, 20)); // Small delay for streaming effect
        }

        SessionManager.addMessage(userId, "assistant", response);
        res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
        res.end();
        return;
      }
    }

    // ========== SMART IMAGE DESCRIPTION HANDLER (STREAMING) ==========
    // Provides SHORT, LONG, or SEO descriptions based on user request
    if (imageDescription) {
      const lowerMessage = (message || "").toLowerCase().trim();

      // Check what type of description user wants
      const wantsLongDescription = ["long", "detailed", "detail", "full", "complete", "more", "elaborate", "lambi", "puri"].some(keyword => lowerMessage.includes(keyword)) && !["user", "project", "artwork", "cart", "profile"].some(kw => lowerMessage.includes(kw));
      const wantsSEODescription = ["seo", "optimize", "optimized", "search engine", "metadata", "meta"].some(keyword => lowerMessage.includes(keyword)) && !["user", "project", "artwork", "cart", "profile"].some(kw => lowerMessage.includes(kw));
      const wantsTitleSuggestion = ["title suggest", "suggest title", "title batao", "title kya", "title de"].some(keyword => lowerMessage.includes(keyword)) || (lowerMessage === "title" && imageDescription);

      // Check if user is asking metadata questions (category, title, tags, etc.)
      const isArtworkMetadataQuery = [
        "category", "categary", "cetegary", "categorize", "which category", "what category",
        "title", "heading", "name", "title suggest", "suggest title", "title batao",
        "description", "desc", "write description", "long description",
        "tag", "tags", "keyword", "keywords", "tag suggest",
        "kya category", "kis category", "category kya", "kya hai"
      ].some(keyword => lowerMessage.includes(keyword));

      // Check if user is asking for other data (users, projects, etc.) - skip image description
      const isDataQuery = ["get", "show", "list", "fetch", "display"].some(verb => lowerMessage.includes(verb)) &&
                          ["user", "users", "project", "projects", "artwork", "artworks", "cart", "profile"].some(noun => lowerMessage.includes(noun));

      // Simple image query = User uploaded image WITHOUT any meaningful text/question
      // Show quick description ONLY when: no message, default message, or very generic query
      const isSimpleImageQuery = !isDataQuery && !isArtworkMetadataQuery && (
        !message ||                              // No message at all
        message.trim() === "" ||                 // Empty message
        message === "📷 [Image uploaded]" ||     // Default image upload message (frontend fallback)
        lowerMessage === "what's in this image?" ||  // Default question when only image uploaded
        lowerMessage === "what is this" ||
        lowerMessage === "what's this"
      );

      console.log('[Luci] 🔍 Image query classification:', {
        userMessage: message || '(empty)',
        isArtworkMetadataQuery,
        isSimpleImageQuery,
        willShowShortDesc: isSimpleImageQuery,
        willGoToGPT: !isSimpleImageQuery && !wantsSEODescription && !wantsLongDescription
      });

      // Generate appropriate response based on request type
      if (wantsTitleSuggestion) {
        // ===== TITLE SUGGESTIONS (STREAMING) =====
        const systemPrompt = `You are a creative naming expert for artwork. Based on the image analysis, suggest 3-5 creative, professional titles.

Requirements:
- Each title should be unique and evocative
- Mix of descriptive, poetic, and SEO-friendly options
- Keep titles concise (3-7 words max)
- Focus on mood, subject, colors, or composition
- Make them marketable and memorable

Format response as a simple numbered list.`;

        const stream = await openai.chat.completions.create({
          model: "gpt-4-turbo-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Image Analysis:\n\n${imageDescription}\n\nSuggest 3-5 creative titles for this artwork.` }
          ],
          temperature: 0.8,
          max_tokens: 200,
          stream: true
        });

        res.write(`data: ${JSON.stringify({ type: "start", message: "🎨 **Title Suggestions:**\n\n" })}\n\n`);
        let fullResponse = "";

        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content || "";
          if (content) {
            fullResponse += content;
            res.write(`data: ${JSON.stringify({ type: "token", content })}\n\n`);
          }
        }

        SessionManager.addMessage(userId, "assistant", `🎨 **Title Suggestions:**\n\n${fullResponse}`);
        res.write(`data: ${JSON.stringify({ type: "done" })}\n\n`);
        res.end();
        return;
      } else if (wantsSEODescription) {
        // ===== SEO-OPTIMIZED TITLE & DESCRIPTION (STREAMING) =====
        const systemPrompt = `You are an SEO expert for an AI art marketplace. Based on the image analysis, create:
1. SEO Title: A catchy, keyword-rich title (max 60 characters)
2. SEO Description: A compelling meta description (max 160 characters)

Format your response as JSON:
{
  "title": "your SEO title here",
  "description": "your SEO description here"
}`;

        const completion = await openai.chat.completions.create({
          model: "gpt-4-turbo-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Image Analysis from AWS Rekognition:\n\n${imageDescription}\n\nCreate SEO-optimized title and description with relevant art keywords.` }
          ],
          temperature: 0.7,
          max_tokens: 150
        });

        let seoTitle = "";
        let seoDescription = "";

        try {
          const seoData = JSON.parse(completion.choices[0].message.content || "{}");
          seoTitle = seoData.title || "AI Art | Digital Artwork";
          seoDescription = seoData.description || imageDescription.substring(0, 160);
        } catch {
          // Fallback if JSON parsing fails
          seoTitle = "AI Art | Digital Artwork";
          seoDescription = imageDescription.substring(0, 160);
        }

        const response = `🔍 **SEO Optimized Content:**\n\n**Title:** ${seoTitle}\n\n**Description:** ${seoDescription}\n\n*Optimized for search engines with relevant keywords*`;

        SessionManager.addMessage(userId, "assistant", response);

        console.log(`[Luci] Provided SEO-optimized title and description (streaming)`);

        // Send as stream
        res.write(`data: ${JSON.stringify({ type: "meta", intent: { intent: "general", confidence: 1.0, entities: { imageAnalysis: true, seoDescription: true } }, role: session.role, imageAnalyzed: true, descriptionType: "seo", seoTitle, seoDescription })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "content", content: response })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
        res.end();
        return;
      } else if (wantsLongDescription) {
        // ===== LONG/DETAILED DESCRIPTION (STREAMING) =====
        const systemPrompt = `You are an art curator and analyst. Provide a detailed, comprehensive description of the image in 4-6 sentences. Include composition, style, colors, mood, and artistic elements.`;

        const completion = await openai.chat.completions.create({
          model: "gpt-4-turbo-preview",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: `Image Analysis: ${imageDescription}\n\nProvide a detailed, artistic description covering all aspects of the image.` }
          ],
          temperature: 0.7,
          max_tokens: 300
        });

        const longDescription = completion.choices[0].message.content || imageDescription;
        const response = `📖 **Detailed Description:**\n\n${longDescription}`;

        SessionManager.addMessage(userId, "assistant", response);

        console.log(`[Luci] Provided long/detailed description (streaming)`);

        // Send as stream
        res.write(`data: ${JSON.stringify({ type: "meta", intent: { intent: "general", confidence: 1.0, entities: { imageAnalysis: true, longDescription: true } }, role: session.role, imageAnalyzed: true, descriptionType: "long" })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "content", content: response })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
        res.end();
        return;
      } else if (isSimpleImageQuery) {
        // ===== SHORT DESCRIPTION (DEFAULT - STREAMING) =====
        // Extract Quick Summary from AWS Rekognition output
        let shortDescription = imageDescription;

        // Try to extract just the Quick Summary line
        const quickSummaryMatch = imageDescription.match(/\*\*Quick Summary:\*\*\s*([^\n]+)/);
        if (quickSummaryMatch) {
          shortDescription = quickSummaryMatch[1].trim();
        }

        const response = `🖼️ ${shortDescription}\n\n💡 Ask: "long description" | "SEO description" | "suggest title" | "what category?"`;

        SessionManager.addMessage(userId, "assistant", response);

        console.log(`[Luci] Provided AWS Rekognition quick summary (streaming)`);

        // Send as stream
        res.write(`data: ${JSON.stringify({ type: "meta", intent: { intent: "general", confidence: 1.0, entities: { imageAnalysis: true, shortDescription: true } }, role: session.role, imageAnalyzed: true, descriptionType: "short", awsRekognition: true })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "content", content: response })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
        res.end();
        return;
      }
    }

    // ========== QUICK RESPONSE FOR SIMPLE GREETINGS (No LLM needed) ==========
    // Only use quick greeting if no image/video was shared
    if (!imageDescription && !videoDescription) {
      const simpleGreetingResponse = getQuickGreetingResponse(message, session);
      if (simpleGreetingResponse) {
        SessionManager.addMessage(userId, "assistant", simpleGreetingResponse);
        console.log(`[Luci] Quick greeting response - streaming (no LLM call)`);

        // Send response as stream
        res.write(`data: ${JSON.stringify({ type: "meta", intent: { intent: "general", confidence: 1.0 }, role: session.role })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "content", content: simpleGreetingResponse })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
        res.end();
        return;
      }
    }

    // ========== PREDEFINED Q&A RESPONSES BASED ON SASSINESS LEVEL (Streaming) ==========
    const predefinedResponse = SassinessEngine.findPredefinedResponse(message, sassinessLevel);
    if (predefinedResponse) {
      SessionManager.addMessage(userId, "assistant", predefinedResponse);
      console.log(`[Luci] Predefined Q&A response - streaming (sassiness: ${sassinessLevel}, no LLM call)`);

      // Send response as stream
      res.write(`data: ${JSON.stringify({ type: "meta", intent: { intent: "general", confidence: 1.0, entities: { predefinedQA: true } }, role: session.role, sassinessLevel })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: "content", content: predefinedResponse })}\n\n`);
      res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
      res.end();
      return;
    }

    // Classify intent using ORIGINAL message (not enhanced) to avoid false keyword matches
    const intent = await IntentClassifier.classify(message, session);

    // ========== HANDLE PERSONAL DATA QUERIES (Streaming) ==========
    if (intent.intent === "personal_data") {
      console.log(`[Luci] ====== PERSONAL DATA HANDLER (STREAMING) ======`);
      console.log(`[Luci] Data Type:`, intent.entities?.dataType);

      try {
        // Fetch user data from MongoDB
        const User = mongoose.model("User");
        const Artwork = mongoose.model("Artwork");
        const Project = mongoose.model("Project");

        const userData = await User.findById(userId).select('username fullName bio avtarUrl location socialLinks role status isVerified email').lean() as any;
        const artistObjectId = new mongoose.Types.ObjectId(userId);

        // Fetch artwork and project counts
        const artworkCount = await Artwork.countDocuments({ artistId: artistObjectId, status: "published" });
        const projectCount = await Project.countDocuments({ artistId: artistObjectId, status: "published" });

        // Fetch view counts
        const viewsResult = await Artwork.aggregate([
          { $match: { artistId: artistObjectId, status: "published" } },
          { $group: { _id: null, totalViews: { $sum: "$viewsCount" }, totalLikes: { $sum: "$likesCount" } } }
        ]);
        const totalViews = viewsResult[0]?.totalViews || 0;
        const totalLikes = viewsResult[0]?.totalLikes || 0;

        // Build user context for LLM
        const userContext = {
          name: userData?.fullName || userData?.username || 'Not set',
          username: userData?.username || 'Not set',
          email: userData?.email || 'Not set',
          bio: userData?.bio || 'Not set yet',
          location: userData?.location || 'Not specified',
          role: userData?.role || 'artist',
          isVerified: userData?.isVerified || false,
          artworkCount,
          projectCount,
          totalViews,
          totalLikes
        };

        // Build system prompt with sassiness
        const sassinessModifier = SassinessEngine.getSystemPromptModifier(sassinessLevel);
        const originalQuery = intent.entities?.originalQuery || message;

        const systemPrompt = `You are Luci, the helpful AI assistant for Lucid Art platform.
${sassinessModifier}

The user is asking about their personal data. Here is their profile information:

USER PROFILE:
- Name: ${userContext.name}
- Username: @${userContext.username}
- Email: ${userContext.email}
- Bio: ${userContext.bio}
- Location: ${userContext.location}
- Role: ${userContext.role}
- Verified: ${userContext.isVerified ? 'Yes ✓' : 'No'}

STATISTICS:
- Published Artworks: ${userContext.artworkCount}
- Published Projects: ${userContext.projectCount}
- Total Views: ${userContext.totalViews}
- Total Likes: ${userContext.totalLikes}

Respond to the user's question using their actual data. Be conversational and helpful. Keep the response concise.`;

        // Send meta first
        res.write(`data: ${JSON.stringify({ type: "meta", intent, role: session.role, sassinessLevel })}\n\n`);

        // Stream the response from LLM
        const stream = await openai.chat.completions.create({
          model: "gpt-4o-mini",
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: originalQuery }
          ],
          temperature: 0.7,
          max_tokens: 300,
          stream: true
        });

        let fullResponse = "";
        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content || "";
          if (content) {
            fullResponse += content;
            res.write(`data: ${JSON.stringify({ type: "token", content })}\n\n`);
          }
        }

        SessionManager.addMessage(userId, "assistant", fullResponse);
        res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
        res.end();
        return;
      } catch (error: any) {
        console.error('[Luci] Personal data handler error (streaming):', error);
        const errorResponse = SassinessEngine.getError(sassinessLevel) + " I couldn't retrieve your personal information right now.";
        res.write(`data: ${JSON.stringify({ type: "meta", intent, role: session.role, error: true })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "content", content: errorResponse })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
        res.end();
        return;
      }
    }

//     // Handle viewer analytics query in streaming mode
    if (intent.intent === "analytics" && intent.entities.queryType === "viewer_stats") {
      console.log(`[Luci] Viewer Analytics Query Detected (streaming):`, intent.entities);

      try {
        // Import models
        const Artwork = mongoose.model("Artwork");
        const Project = mongoose.model("Project");
        const artistObjectId = new mongoose.Types.ObjectId(userId);

        // Fetch total artwork views (sum of viewsCount for all published artworks)
        const artworkViewsResult = await Artwork.aggregate([
          { $match: { artistId: artistObjectId, status: "published" } },
          { $group: { _id: null, totalViews: { $sum: "$viewsCount" }, artworkCount: { $sum: 1 } } }
        ]);

        // Fetch total project views (sum of viewsCount for all published projects)
        // Note: Project model may not have viewsCount field, so we'll try to get it safely
        let totalProjectViews = 0;
        let projectCount = 0;
        try {
          const projectViewsResult = await Project.aggregate([
            { $match: { artistId: artistObjectId, status: "published" } },
            { $group: { _id: null, totalViews: { $sum: { $ifNull: ["$viewsCount", 0] } }, projectCount: { $sum: 1 } } }
          ]);
          totalProjectViews = projectViewsResult[0]?.totalViews || 0;
          projectCount = projectViewsResult[0]?.projectCount || 0;
        } catch (error) {
          // If viewsCount field doesn't exist, just get project count
          const projects = await Project.find({ artistId: artistObjectId, status: "published" }).lean();
          projectCount = projects.length;
          totalProjectViews = 0;
        }

        const totalArtworkViews = artworkViewsResult[0]?.totalViews || 0;
        const artworkCount = artworkViewsResult[0]?.artworkCount || 0;
        const totalViews = totalArtworkViews + totalProjectViews;

        // Select one of the specified responses randomly
        const responses = [
          "You can find all that great info in your account page.",
          "Easy peasy. You can find all that great info in your account page.",
          "Want to bask in all your glory, eh? I get it. You can find all that great info in your account page."
        ];
        const randomResponse = responses[Math.floor(Math.random() * responses.length)];

        // Format viewer data
        let viewerData = `\n\n📊 **Your View Stats:**\n\n`;
        viewerData += `🎨 **Artwork Views:** ${totalArtworkViews.toLocaleString()} (across ${artworkCount} published ${artworkCount === 1 ? 'artwork' : 'artworks'})\n`;
        if (projectCount > 0) {
          viewerData += `📁 **Project Views:** ${totalProjectViews.toLocaleString()} (across ${projectCount} published ${projectCount === 1 ? 'project' : 'projects'})\n`;
        }
        viewerData += `✨ **Total Views:** ${totalViews.toLocaleString()}\n`;

        const response = randomResponse + viewerData;

        SessionManager.addMessage(userId, "assistant", response);

        // Send as stream
        res.write(`data: ${JSON.stringify({ 
          type: "meta", 
          intent,
          role: session.role,
          viewerAnalytics: true,
          totalArtworkViews,
          totalProjectViews,
          totalViews,
          artworkCount,
          projectCount
        })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "content", content: response })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
        res.end();
        return;
      } catch (error: any) {
        console.error('[Viewer Analytics Error (streaming)]', error);
        const response = "You can find all that great info in your account page.";
        SessionManager.addMessage(userId, "assistant", response);

        res.write(`data: ${JSON.stringify({ 
          type: "meta", 
          intent,
          role: session.role,
          viewerAnalytics: true,
          error: error.message
        })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "content", content: response })}\n\n`);
        res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
        res.end();
        return;
      }
    }

    // Get user behavior and detect emotion for streaming too
    const userBehavior = await BehavioralTracker.getUserBehavior(userId);
    const emotionResult = await ToneEngine.detectEmotion(enhancedMessage);

    let ragContext = "";
    if (useRAG) {
      const ragRole = session.role === "artist" ? "artist" : "buyer";
      // Use quick search for streaming (faster)
      ragContext = await RAGEngine.quickSearch(enhancedMessage, ragRole);
    }
    
    // Use enhanced system prompt with tone and sassiness level
    const systemPrompt = await LuciPersonality.getEnhancedSystemPrompt(
      session,
      intent,
      ragContext,
      enhancedMessage,
      userBehavior || undefined,
      sassinessLevel
    );
    const historyMessages = session.history.slice(-10).map(h => ({
      role: h.role as "user" | "assistant",
      content: h.content
    }));

    // Send initial metadata (including image info, emotion, tone, and sassiness level)
    res.write(`data: ${JSON.stringify({
      type: "meta",
      intent,
      role: session.role,
      imageAnalyzed: !!imageDescription,
      imageDescription: imageDescription || undefined,
      emotionDetected: emotionResult.detectedEmotion,
      toneApplied: emotionResult.suggestedTone,
      preferredStyle: userBehavior?.preferences?.interactionStyle || 'friendly',
      sassinessLevel
    })}\n\n`);
    
    const stream = await openai.chat.completions.create({
      model: "gpt-4-turbo-preview",
      messages: [{ role: "system", content: systemPrompt }, ...historyMessages],
      stream: true,
      max_tokens: 600
    });
    
    let fullResponse = "";
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content || "";
      fullResponse += content;
      res.write(`data: ${JSON.stringify({ type: "content", content })}\n\n`);
    }
    
    SessionManager.addMessage(userId, "assistant", fullResponse);
    
    // Track interaction with emotion (async, don't wait)
    BehavioralTracker.trackInteraction(
      userId, 
      intent, 
      enhancedMessage, 
      fullResponse,
      emotionResult
    ).catch(err => console.error('[Stream Track Error]', err));
    
    res.write(`data: ${JSON.stringify({ type: "done", sessionId: userId })}\n\n`);
    res.end();
  }
};

// ============================================================================
// CONTROLLER - Single unified chat endpoint
// ============================================================================
export const chatController = {
  /**
   * UNIFIED CHAT API
   * POST /api/luci/chat
   *
   * Body:
   * {
   *   "message": "Hello Luci!",           // Required
   *   "userId": "user123",                 // Required - logged in user ID
   *   "role": "artist" | "buyer" | "guest", // Optional - defaults to DB or guest
   *   "sessionId": "session123",           // Optional - for custom session
   *   "stream": false,                     // Optional - enable streaming
   *   "includeHistory": true,              // Optional - include chat history in response
   *   "useRAG": true,                      // Optional - use vector DB for context
   *   "sassinessLevel": "minimal" | "general" | "max" // Optional - sassiness level for response tone
   * }
   */
  async chat(req: Request, res: Response): Promise<void> {
    try {
      const { message, userId, role, stream = false, includeHistory = false, useRAG = true, imageUrl, imageBase64, videoUrl, videoBase64, sassinessLevel } = req.body;

      console.log('[Luci Chat Endpoint] 📥 Request received:', {
        hasMessage: !!message,
        hasImageUrl: !!imageUrl,
        hasImageBase64: !!imageBase64,
        hasVideoUrl: !!videoUrl,
        hasVideoBase64: !!videoBase64,
        videoBase64Length: videoBase64?.length || 0,
        sassinessLevel: sassinessLevel || 'not provided (will use DB preference)'
      });

      // Validation
      if (!message && !imageUrl && !imageBase64 && !videoUrl && !videoBase64) {
        res.status(400).json({ success: false, error: "message, imageUrl, imageBase64, videoUrl, or videoBase64 is required" });
        return;
      }
      if (!userId) {
        res.status(400).json({ success: false, error: "userId is required" });
        return;
      }

      // Validate sassinessLevel if provided
      if (sassinessLevel && !['minimal', 'general', 'max'].includes(sassinessLevel)) {
        res.status(400).json({ success: false, error: "Invalid sassinessLevel. Must be one of: minimal, general, max" });
        return;
      }

      const request: ChatRequest = { message, userId, role, useRAG, imageUrl, imageBase64, videoUrl, videoBase64, sassinessLevel };
      
      // Streaming response
      if (stream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        await ChatEngine.processStream(request, res);
        return;
      }
      
      // Normal response
      const result = await ChatEngine.process(request);
      
      // Include history if requested
      if (includeHistory) {
        const session = await SessionManager.getSession(userId);
        (result as any).history = session.history;
      }
      
      res.json(result);
    } catch (error: any) {
      console.error("[Luci Chat Error]", error);
      res.status(500).json({ 
        success: false, 
        error: "Something went wrong", 
        details: error.message 
      });
    }
  },

  // Get user session info
  async getSession(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      if (!userId) { res.status(400).json({ error: "userId required" }); return; }
      
      const session = await SessionManager.getSession(userId);
      res.json({
        success: true,
        session: {
          userId: session.userId,
          role: session.role,
          interactionCount: session.interactionCount,
          historyLength: session.history.length,
          artworksViewed: session.artworksViewed,
          searches: session.searches,
          lastActive: session.lastActive
        }
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Clear user session
  async clearSession(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      SessionManager.clearSession(userId);
      res.json({ success: true, message: "Session cleared" });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Get chat history with user details
  async getHistory(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;

      // Validate userId
      if (!userId) {
        res.status(400).json({ error: "userId is required" });
        return;
      }

      // Get user data from MongoDB
      let userData: any = null;
      try {
        const User = mongoose.model("User");
        userData = await User.findById(userId).select('username fullName email role').lean();

        if (!userData) {
          res.status(404).json({ error: "User not found" });
          return;
        }
      } catch (error: any) {
        res.status(404).json({ error: "Invalid user ID or user not found" });
        return;
      }

      // Get chat history - PRIMARY SOURCE: LuciMessageModel (persistent storage)
      let chatHistory: Array<{ role: "user" | "assistant"; content: string; timestamp: Date }> = [];
      let lastActive = new Date();

      // Try to get from LuciMessageModel first (persistent storage)
      try {
        const messages = await luciMessageService.getConversationHistory(userId, { limit: 200 });
        
        if (messages && messages.length > 0) {
          chatHistory = messages.map(msg => ({
            role: msg.role as "user" | "assistant",
            content: msg.content,
            timestamp: new Date(msg.timestamp)
          }));
          lastActive = new Date(messages[messages.length - 1].timestamp);
        }
      } catch (err) {
        console.log('[getHistory] LuciMessageModel not available, falling back to other sources');
      }

      // FALLBACK 1: Check if user has active session in memory (for recent messages)
      if (chatHistory.length === 0 && SessionManager.sessions.has(userId)) {
        const session = SessionManager.sessions.get(userId);
        if (session && session.history && session.history.length > 0) {
          chatHistory = session.history as Array<{ role: "user" | "assistant"; content: string; timestamp: Date }>;
          lastActive = session.lastActive;
        }
      }

      // FALLBACK 2: Get from UserBehavior (MongoDB) for legacy data
      if (chatHistory.length === 0) {
        const userBehavior = await UserBehaviorModel.findOne({ userId }).lean();

        if (userBehavior && userBehavior.luciInteractions && userBehavior.luciInteractions.length > 0) {
          // Convert luciInteractions to chat history format
          for (const interaction of userBehavior.luciInteractions) {
            // Add user message
            chatHistory.push({
              role: "user",
              content: interaction.query,
              timestamp: interaction.timestamp
            });

            // Add assistant response if exists
            if (interaction.response) {
              chatHistory.push({
                role: "assistant",
                content: interaction.response,
                timestamp: interaction.timestamp
              });
            }
          }

          // Set last active from last interaction
          if (userBehavior.luciInteractions.length > 0) {
            const lastInteraction = userBehavior.luciInteractions[userBehavior.luciInteractions.length - 1];
            lastActive = lastInteraction.timestamp;
          }
        }
      }

      // Prepare response with user details and chat history
      const response = {
        success: true,
        userId: userId,
        username: userData.username,
        fullName: userData.fullName || userData.username,
        email: userData.email,
        role: userData.role,
        chatHistory: chatHistory,
        totalMessages: chatHistory.length,
        lastActive: lastActive
      };

      res.json(response);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Admin: Get list of users who have chat history (optimized - no full chat)
  async getChatUsers(req: Request, res: Response): Promise<void> {
    try {
      // Check if user is authenticated and is an admin
      const authUser = (req as any).authUser;
      if (!authUser || authUser.role !== 'admin') {
        res.status(403).json({ error: "Access denied. Admin privileges required." });
        return;
      }

      // Get all users from MongoDB
      const User = mongoose.model("User");
      const users = await User.find({}).select('username fullName email role').lean();

      if (!users || users.length === 0) {
        res.json({ success: true, totalUsers: 0, users: [] });
        return;
      }

      // Import LuciMessageModel for persistent message storage
      const LuciMessageModel = mongoose.model("LuciMessage");

      // Get basic info for users with chat history
      const usersWithChatInfo = [];

      for (const user of users) {
        const userId = (user as any)._id.toString();

        let hasChat = false;
        let totalMessages = 0;
        let lastActive = new Date();
        let lastMessage = "";

        // PRIMARY SOURCE: Check LuciMessageModel for persistent messages
        try {
          const messageStats = await LuciMessageModel.aggregate([
            { $match: { userId } },
            {
              $group: {
                _id: null,
                totalMessages: { $sum: 1 },
                lastActive: { $max: '$timestamp' },
                lastContent: { $last: '$content' }
              }
            }
          ]);

          if (messageStats.length > 0) {
            hasChat = true;
            totalMessages = messageStats[0].totalMessages;
            lastActive = messageStats[0].lastActive;
            lastMessage = messageStats[0].lastContent || "";
          }
        } catch (err) {
          // LuciMessage model may not exist yet, continue with fallback
        }

        // FALLBACK: Check if user has active session in memory (for messages not yet persisted)
        if (!hasChat && SessionManager.sessions.has(userId)) {
          const session = SessionManager.sessions.get(userId);
          if (session && session.history && session.history.length > 0) {
            hasChat = true;
            totalMessages = session.history.length;
            lastActive = session.lastActive;
            lastMessage = session.history[session.history.length - 1].content;
          }
        }

        // FALLBACK 2: Check UserBehavior (MongoDB) for legacy data
        if (!hasChat) {
          const userBehavior = await UserBehaviorModel.findOne({ userId }).select('luciInteractions').lean();
          if (userBehavior && userBehavior.luciInteractions && userBehavior.luciInteractions.length > 0) {
            hasChat = true;
            totalMessages = userBehavior.luciInteractions.length * 2; // Each interaction has query + response
            const lastInteraction = userBehavior.luciInteractions[userBehavior.luciInteractions.length - 1];
            lastActive = lastInteraction.timestamp;
            lastMessage = lastInteraction.query;
          }
        }

        // Only include users who have chat history
        if (hasChat) {
          usersWithChatInfo.push({
            userId: userId,
            username: user.username,
            fullName: user.fullName || user.username,
            email: user.email,
            role: user.role,
            totalMessages: totalMessages,
            lastActive: lastActive,
            lastMessage: lastMessage.substring(0, 100) // Preview only
          });
        }
      }

      // Sort by last active (most recent first)
      usersWithChatInfo.sort((a, b) =>
        new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime()
      );

      res.json({
        success: true,
        totalUsers: usersWithChatInfo.length,
        users: usersWithChatInfo
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Admin: Get all users' chat history (DEPRECATED - Use getChatUsers + getHistory instead)
  async getAllUsersHistory(req: Request, res: Response): Promise<void> {
    try {
      // Check if user is authenticated and is an admin
      const authUser = (req as any).authUser;
      if (!authUser || authUser.role !== 'admin') {
        res.status(403).json({ error: "Access denied. Admin privileges required." });
        return;
      }

      // Get all users from MongoDB
      const User = mongoose.model("User");
      const users = await User.find({}).select('username fullName email role').lean();

      if (!users || users.length === 0) {
        res.json({ success: true, totalUsers: 0, users: [] });
        return;
      }

      // Get chat history for each user from UserBehavior model
      const usersWithHistory = [];

      for (const user of users) {
        const userId = (user as any)._id.toString();

        // Get UserBehavior data which contains luciInteractions
        const userBehavior = await UserBehaviorModel.findOne({ userId }).lean();

        // Check both active session and stored UserBehavior data
        let chatHistory: Array<{ role: "user" | "assistant"; content: string; timestamp: Date }> = [];
        let lastActive = new Date();
        let interactionCount = 0;

        // First, check if user has active session in memory
        if (SessionManager.sessions.has(userId)) {
          const session = SessionManager.sessions.get(userId);
          if (session && session.history && session.history.length > 0) {
            chatHistory = session.history as Array<{ role: "user" | "assistant"; content: string; timestamp: Date }>;
            lastActive = session.lastActive;
            interactionCount = session.interactionCount;
          }
        }

        // If no active session, get from UserBehavior (MongoDB)
        if (chatHistory.length === 0 && userBehavior && userBehavior.luciInteractions) {
          // Convert luciInteractions to chat history format
          for (const interaction of userBehavior.luciInteractions) {
            // Add user message
            chatHistory.push({
              role: "user",
              content: interaction.query,
              timestamp: interaction.timestamp
            });

            // Add assistant response if exists
            if (interaction.response) {
              chatHistory.push({
                role: "assistant",
                content: interaction.response,
                timestamp: interaction.timestamp
              });
            }
          }

          // Set last active from last interaction
          if (userBehavior.luciInteractions.length > 0) {
            const lastInteraction = userBehavior.luciInteractions[userBehavior.luciInteractions.length - 1];
            lastActive = lastInteraction.timestamp;
          }

          interactionCount = userBehavior.luciInteractions.length;
        }

        // Only include users who have chat history
        if (chatHistory.length > 0) {
          usersWithHistory.push({
            userId: userId,
            username: user.username,
            fullName: user.fullName || user.username,
            email: user.email,
            role: user.role,
            chatHistory: chatHistory,
            totalMessages: chatHistory.length,
            lastActive: lastActive,
            interactionCount: interactionCount
          });
        }
      }

      // Sort by last active (most recent first)
      usersWithHistory.sort((a, b) =>
        new Date(b.lastActive).getTime() - new Date(a.lastActive).getTime()
      );

      res.json({
        success: true,
        totalUsers: usersWithHistory.length,
        users: usersWithHistory
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Track user activity (artwork view, search, etc.)
  async trackActivity(req: Request, res: Response): Promise<void> {
    try {
      const { userId, type, data } = req.body;
      if (!userId || !type) { res.status(400).json({ error: "userId and type required" }); return; }
      SessionManager.trackActivity(userId, type, data || {});
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Sync MongoDB to Qdrant
  async syncToQdrant(req: Request, res: Response): Promise<void> {
    try {
      const { role = "buyer" } = req.body;
      const validRole = role === "artist" ? "artist" : "buyer";
      const result = await qdrantService.syncMongoToQdrant(validRole);
      res.json({ success: true, result });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Initialize Qdrant
  async initQdrant(req: Request, res: Response): Promise<void> {
    try {
      await qdrantService.initializeCollections();
      res.json({ success: true, message: "Qdrant initialized" });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Recreate collections with correct dimensions (FIX for dimension mismatch)
  async recreateQdrantCollections(req: Request, res: Response): Promise<void> {
    try {
      const result = await qdrantService.recreateCollectionsWithCorrectDimensions();
      res.json({ success: true, message: "Collections recreated with 1536 dimensions", result });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Get Qdrant status
  async getQdrantStatus(req: Request, res: Response): Promise<void> {
    try {
      const collections = await qdrantService.getCollections();
      res.json({ success: true, collections });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // ========== AUTO-SYNC MANAGEMENT ==========

  // Get Auto-Sync stats
  async getAutoSyncStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = AutoSyncEngine.getSyncStats();
      res.json({ success: true, stats });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Trigger manual full sync
  async triggerFullSync(req: Request, res: Response): Promise<void> {
    try {
      const { collection } = req.body;
      const result = await AutoSyncEngine.fullSync(collection);
      res.json({
        success: true,
        message: 'Full sync completed',
        result
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Auto-Sync health check
  async autoSyncHealth(req: Request, res: Response): Promise<void> {
    try {
      const health = await AutoSyncEngine.healthCheck();
      res.json({ success: true, health });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Start/Stop Auto-Sync monitoring
  async toggleAutoSync(req: Request, res: Response): Promise<void> {
    try {
      const { action } = req.body; // 'start' or 'stop'

      if (action === 'start') {
        AutoSyncEngine.startMonitoring();
        res.json({ success: true, message: 'Auto-Sync started' });
      } else if (action === 'stop') {
        AutoSyncEngine.stopMonitoring();
        res.json({ success: true, message: 'Auto-Sync stopped' });
      } else {
        res.status(400).json({ error: 'Invalid action. Use "start" or "stop"' });
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Get user recommendations
  async getRecommendations(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const limit = parseInt(req.query.limit as string) || 10;

      const recommendations = await RecommendationEngine.getRecommendations(userId, {
        limit,
        includeArtworkData: true
      });

      res.json({ success: true, recommendations, count: recommendations.length });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Get user behavior data
  async getUserBehavior(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const behavior = await BehavioralTracker.getUserBehavior(userId);

      if (!behavior) {
        res.status(404).json({ error: 'No behavior data found' });
        return;
      }

      res.json({ success: true, behavior });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Update user tone/style preference
  async updateTonePreference(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { preferredStyle } = req.body; // 'professional' | 'casual' | 'friendly' | 'sassy'

      if (!preferredStyle || !['professional', 'casual', 'friendly', 'sassy'].includes(preferredStyle)) {
        res.status(400).json({ error: 'Invalid preferredStyle. Must be one of: professional, casual, friendly, sassy' });
        return;
      }

      await BehavioralTracker.updateTonePreference(userId, preferredStyle);

      res.json({ 
        success: true, 
        message: `Tone preference updated to: ${preferredStyle}`,
        preferredStyle 
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // ========== CATEGORY OPTIONS MANAGEMENT ==========

  // Sync categoryOptions from MongoDB to Qdrant
  async syncCategoriesToQdrant(req: Request, res: Response): Promise<void> {
    try {
      const result = await qdrantService.syncCategoryOptionsToQdrant();
      res.json({ success: true, result });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Get all categories
  async getAllCategories(req: Request, res: Response): Promise<void> {
    try {
      const categories = await qdrantService.getAllCategories();
      res.json({ success: true, categories, count: categories.length });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Search category by description (for testing)
  async searchCategory(req: Request, res: Response): Promise<void> {
    try {
      const { description } = req.body;
      if (!description) {
        res.status(400).json({ error: "description is required" });
        return;
      }

      const result = await qdrantService.searchCategoryByDescription(description, 5);
      res.json({ success: true, result });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Recreate category collection
  async recreateCategoryCollection(req: Request, res: Response): Promise<void> {
    try {
      const result = await qdrantService.recreateCategoryCollection();
      res.json({ success: true, result });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // ========== AUTHENTICATED CHAT ENDPOINT ==========
  // Uses JWT token to automatically get user data - no need to pass userId
  async authenticatedChat(req: Request, res: Response): Promise<void> {
    try {
      const { message, stream = false, includeHistory = false, useRAG = true, imageUrl, imageBase64, videoUrl, videoBase64, sassinessLevel } = req.body;

      console.log('[Luci Auth Chat Endpoint] 📥 Request received:', {
        hasMessage: !!message,
        hasImageUrl: !!imageUrl,
        hasImageBase64: !!imageBase64,
        hasVideoUrl: !!videoUrl,
        hasVideoBase64: !!videoBase64,
        videoBase64Length: videoBase64?.length || 0,
        sassinessLevel: sassinessLevel || 'not provided (will use DB preference)'
      });

      // Validation
      if (!message && !imageUrl && !imageBase64 && !videoUrl && !videoBase64) {
        res.status(400).json({ success: false, error: "message, imageUrl, imageBase64, videoUrl, or videoBase64 is required" });
        return;
      }

      // Validate sassinessLevel if provided
      if (sassinessLevel && !['minimal', 'general', 'max'].includes(sassinessLevel)) {
        res.status(400).json({ success: false, error: "Invalid sassinessLevel. Must be one of: minimal, general, max" });
        return;
      }

      // Get authenticated user from middleware (set by authenticateToken)
      const authUser = (req as any).authUser;
      if (!authUser || !authUser._id) {
        res.status(401).json({ success: false, error: "User not authenticated" });
        return;
      }

      const userId = authUser._id.toString();
      const role = authUser.role as "artist" | "buyer" | "guest";

      const request: ChatRequest = { message, userId, role, useRAG, imageUrl, imageBase64, videoUrl, videoBase64, sassinessLevel };

      // Streaming response
      if (stream) {
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        await ChatEngine.processStream(request, res);
        return;
      }

      // Normal response
      const result = await ChatEngine.process(request);

      // Include history if requested
      if (includeHistory) {
        const session = await SessionManager.getSession(userId);
        (result as any).history = session.history;
      }

      res.json(result);
    } catch (error: any) {
      console.error("[Luci Authenticated Chat Error]", error);
      res.status(500).json({
        success: false,
        error: "Something went wrong",
        details: error.message
      });
    }
  },

  // ========== ADMIN CHAT ENDPOINT ==========
  /**
   * POST /api/luci/admin/chat
   * 
   * Admin-specific chat endpoint with access to platform analytics, user data, revenue, etc.
   * Requires authentication and admin role.
   * 
   * Request Body:
   * {
   *   "message": "How are we doing today?",    // Required - admin query
   *   "includeHistory": false                   // Optional - include chat history
   * }
   * 
   * Response:
   * {
   *   "success": true,
   *   "response": "📊 Platform Overview...",
   *   "suggestions": ["Revenue details", "User growth", ...],
   *   "intent": "platform_overview",
   *   "sessionId": "admin123"
   * }
   */
  async adminChat(req: Request, res: Response): Promise<void> {
    const startTime = Date.now();
    
    try {
      const { message, includeHistory = false } = req.body;

      console.log('[Luci Admin Chat] 📥 Request received:', {
        hasMessage: !!message,
        messagePreview: message?.substring(0, 50) || 'N/A'
      });

      // Get authenticated user from middleware
      const authUser = (req as any).authUser;
      if (!authUser || !authUser._id) {
        res.status(401).json({ success: false, error: "User not authenticated" });
        return;
      }

      // Verify admin role
      if (authUser.role !== 'admin') {
        res.status(403).json({ success: false, error: "Access denied. Admin privileges required." });
        return;
      }

      // Validation
      if (!message || typeof message !== 'string' || message.trim().length === 0) {
        res.status(400).json({ success: false, error: "message is required" });
        return;
      }

      const userId = authUser._id.toString();
      const userMessage = message.trim();

      // Get or create session
      const session = await SessionManager.getSession(userId);
      session.role = 'admin'; // Ensure role is set to admin

      // Handle simple greetings
      const lowerMessage = userMessage.toLowerCase();
      if (['hi', 'hello', 'hey', 'hii', 'helo'].some(g => lowerMessage === g || lowerMessage === `${g}!`)) {
        const greeting = getAdminGreeting();
        
        // Save to session
        SessionManager.addMessage(userId, 'user', userMessage);
        SessionManager.addMessage(userId, 'assistant', greeting);

        // Save to persistent storage
        const threadId = await luciMessageService.getOrCreateThread(userId);
        await luciMessageService.saveMessage({
          userId,
          userRole: 'admin',
          threadId,
          role: 'user',
          content: userMessage,
        });
        await luciMessageService.saveMessage({
          userId,
          userRole: 'admin',
          threadId,
          role: 'assistant',
          content: greeting,
          metadata: { adminQueryType: 'greeting' },
        });

        res.json({
          success: true,
          response: greeting,
          suggestions: ADMIN_QUICK_ACTIONS.map(a => a.label),
          intent: 'greeting',
          sessionId: userId,
          metadata: {
            role: 'admin',
            interactionCount: session.interactionCount,
            responseTime: Date.now() - startTime,
          }
        });
        return;
      }

      // Classify admin intent
      console.log('[Luci Admin Chat] Classifying intent...');
      const intentResult = await adminIntentClassifier.classify(userMessage);
      console.log('[Luci Admin Chat] Intent:', intentResult.intent, 'Confidence:', intentResult.confidence);

      // Handle the admin query
      const queryResult = await adminQueryHandler.handleQuery(intentResult);

      // Build response
      const response = queryResult.response;
      const suggestions = queryResult.suggestions || ADMIN_QUICK_ACTIONS.slice(0, 5).map(a => a.label);

      // Save to session
      SessionManager.addMessage(userId, 'user', userMessage);
      SessionManager.addMessage(userId, 'assistant', response);

      // Save to persistent storage
      const threadId = await luciMessageService.getOrCreateThread(userId);
      await luciMessageService.saveMessage({
        userId,
        userRole: 'admin',
        threadId,
        role: 'user',
        content: userMessage,
        metadata: { intent: intentResult.intent },
      });
      await luciMessageService.saveMessage({
        userId,
        userRole: 'admin',
        threadId,
        role: 'assistant',
        content: response,
        metadata: {
          adminQueryType: intentResult.intent,
          confidence: intentResult.confidence,
          responseTime: Date.now() - startTime,
        },
      });

      // Persist session periodically
      if (session.interactionCount % 5 === 0) {
        await SessionManager.persistSession(userId);
      }

      // Build final response
      const result: any = {
        success: true,
        response,
        suggestions,
        intent: intentResult.intent,
        confidence: intentResult.confidence,
        sessionId: userId,
        metadata: {
          role: 'admin',
          interactionCount: session.interactionCount,
          responseTime: Date.now() - startTime,
        }
      };

      // Include history if requested
      if (includeHistory) {
        result.history = session.history;
      }

      console.log('[Luci Admin Chat] ✅ Response sent:', {
        intent: intentResult.intent,
        responseLength: response.length,
        responseTime: Date.now() - startTime,
      });

      res.json(result);
    } catch (error: any) {
      console.error("[Luci Admin Chat Error]", error);
      res.status(500).json({
        success: false,
        error: "Something went wrong",
        details: error.message
      });
    }
  },

  // Get admin quick actions/suggestions
  async getAdminQuickActions(req: Request, res: Response): Promise<void> {
    try {
      const authUser = (req as any).authUser;
      if (!authUser || authUser.role !== 'admin') {
        res.status(403).json({ success: false, error: "Access denied. Admin privileges required." });
        return;
      }

      res.json({
        success: true,
        quickActions: ADMIN_QUICK_ACTIONS,
        suggestedQueries: adminIntentClassifier.getSuggestedQueries(),
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Get conversation threads for a user (for persistent memory)
  async getConversationThreads(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      
      if (!userId) {
        res.status(400).json({ success: false, error: "userId is required" });
        return;
      }

      const threads = await luciMessageService.getUserThreads(userId);
      const stats = await luciMessageService.getConversationStats(userId);

      res.json({
        success: true,
        userId,
        threads,
        stats,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  // Get persistent chat history (from LuciMessage collection)
  async getPersistentHistory(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { threadId, limit = 50, offset = 0 } = req.query;
      
      if (!userId) {
        res.status(400).json({ success: false, error: "userId is required" });
        return;
      }

      const history = await luciMessageService.getConversationHistory(userId, {
        threadId: threadId as string,
        limit: parseInt(limit as string),
        offset: parseInt(offset as string),
      });

      res.json({
        success: true,
        userId,
        history,
        count: history.length,
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
};

// MongoDB Data Functions
export const getMongodbData = {
  async getAllCollections(req: Request, res: Response): Promise<void> {
    try {
      const db = mongoose.connection.db;
      if (!db) { res.status(500).json({ error: "Database not connected" }); return; }
      const collections = await db.listCollections().toArray();
      res.json({ success: true, collections: collections.map(c => c.name) });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  async getCollectionData(req: Request, res: Response): Promise<void> {
    try {
      const db = mongoose.connection.db;
      if (!db) { res.status(500).json({ error: "Database not connected" }); return; }
      const { collectionName } = req.params;
      const limit = parseInt(req.query.limit as string) || 10;
      const data = await db.collection(collectionName).find({}).limit(limit).toArray();
      res.json({ success: true, count: data.length, data });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  },

  async getDatabaseStats(req: Request, res: Response): Promise<void> {
    try {
      const db = mongoose.connection.db;
      if (!db) { res.status(500).json({ error: "Database not connected" }); return; }
      const stats = await db.stats();
      res.json({ success: true, stats });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
};

export default chatController;
