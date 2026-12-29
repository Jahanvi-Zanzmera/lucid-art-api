import { openai } from "../openai.client";
import { IntentResult, SessionData } from "./types";

export const IntentClassifier = {
  async classify(message: string, session: SessionData): Promise<IntentResult> {
    // Quick rule-based check first
    const lower = message.toLowerCase().trim();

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

    if (isDescriptionQuery) {
      // Check if there's media context in session
      if (session.lastImageDescription || session.lastVideoDescription) {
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

    if (isCategoryQuery) {
      // Check if there's a previous image/video description in session
      if (session.lastImageDescription || session.lastVideoDescription) {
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
