import { openai } from "../openai.client";
import { qdrantService } from "../../qdrant/qdrant.service";
import mongoose from "mongoose";
import ToneEngine from "../tone.engine";
import LuciPreferences from "../../../model/luciPreferences.model";
import { Response } from "express";
import { SessionManager } from "./session.manager";
import { BehavioralTracker } from "./behavioral.tracker";
import { IntentClassifier } from "./intent.classifier";
import { LuciPersonality } from "./personality";
import { MongoDBQueryEngine } from "./query.engine";
import { RAGEngine } from "./rag.engine";
import { getQuickGreetingResponse } from "./greetings";
import SassinessEngine, { SassinessLevel } from "../sassiness.engine";
import { analyzeImageIfPresent, analyzeVideoIfPresent } from "./media.analysis";
import { ChatRequest, IntentResult } from "./types";

export const ChatEngine = {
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
    } catch (error) {
      console.error('[Luci] Error fetching sassiness level, using default:', error);
    }

    // ========== IMAGE ANALYSIS (If image is provided) ==========
    let imageDescription: string | null = null;
    if (imageUrl || imageBase64) {
      try {

        imageDescription = await analyzeImageIfPresent(imageUrl, imageBase64);
      } catch (error: any) {
        console.error('[Luci] Image analysis failed:', error);
        return {
          success: false,
          response: `Sorry, I couldn't analyze the image. Please try again.`,
          intent: { intent: "general", confidence: 1.0, entities: {} },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
            timestamp: new Date().toISOString()
          }
        };
      }
    } else {
      // Check if user previously uploaded an image in this session
      const lastImageDescription = SessionManager.getLastImageDescription(userId);
      if (lastImageDescription) {
        imageDescription = lastImageDescription;
      }
    }

    // ========== VIDEO ANALYSIS (If video is provided) ==========
    let videoDescription: string | null = null;

    if (videoUrl || videoBase64) {
      try {

        videoDescription = await analyzeVideoIfPresent(videoUrl, videoBase64);
      } catch (error: any) {
        console.error('[Luci] ❌ Video analysis failed:', error);
        console.error('[Luci] Error details:', {
          message: error.message,
          stack: error.stack
        });
        return {
          success: false,
          response: `Sorry, I couldn't analyze the video. Please try again.`,
          intent: { intent: "general", confidence: 1.0, entities: {} },
          sessionId: userId,
          metadata: {
            role: session.role,
            interactionCount: session.interactionCount,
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
          videoDescription = lastVideoDescription;
        } else {
        }
      } else {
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
    }

    // If video was analyzed (NEW video, not from session), prepare enhanced message and save to session
    // Only save if this is a genuinely NEW video upload (videoUrl or videoBase64 was provided)
    if (videoDescription && (videoUrl || videoBase64)) {
      enhancedMessage = `[User shared a video]\n\nVideo Analysis: ${videoDescription}\n\nUser's message: ${message || "What's in this video?"}\n\n**IMPORTANT:** This is a VIDEO upload. Use the video analysis above to answer questions about category, title, and description for this artwork/content.`;
      // Save video description to session for future queries
      SessionManager.setLastVideoDescription(userId, videoDescription, videoUrl);
      // Clear old image description to avoid confusion
      SessionManager.clearLastImageDescription(userId);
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

    if (videoDescription) {
      const lowerMessage = (message || "").toLowerCase().trim();

      // Check if user is asking for category, title, or description
      const isArtworkMetadataQuery = [
        "category", "categary", "cetegary", "categorize", "which category", "what category",
        "title", "heading", "name", "title suggest", "suggest title", "title batao",
        "description", "desc", "write description", "long description",
        "kya category", "kis category", "category kya", "kya hai", "categary batao"
      ].some(keyword => lowerMessage.includes(keyword));

      const wantsTitleSuggestion = ["title suggest", "suggest title", "title batao", "title kya", "title de"].some(keyword => lowerMessage.includes(keyword)) || (lowerMessage === "title" && videoDescription);
      const wantsDescription = ["description", "desc", "write description", "long description"].some(keyword => lowerMessage.includes(keyword));

      // Simple video query = User uploaded video WITHOUT any meaningful text/question
      const isSimpleVideoQuery = !lowerMessage ||
        lowerMessage === "" ||
        lowerMessage === "what's in this video?" ||
        lowerMessage === "what is this" ||
        lowerMessage === "what's this" ||
        message === "🎬 [Video uploaded]";

      if (isSimpleVideoQuery) {

        // Return video description directly
        const response = `${videoDescription}\n\n💡 **Tip:** Ask me: "what category?" | "title suggest" | "long description"`;

        SessionManager.addMessage(userId, "assistant", response);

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
        // Let it fall through to GPT with enhanced message
      } else {
      }
    } else {
    }

    // ========== QUICK RESPONSE FOR SIMPLE GREETINGS (No LLM needed) ==========
    // Only use quick greeting if no image/video was shared
    if (!imageDescription && !videoDescription) {
      const simpleGreetingResponse = getQuickGreetingResponse(message, session);
      if (simpleGreetingResponse) {
        SessionManager.addMessage(userId, "assistant", simpleGreetingResponse);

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

    // Get user behavior for personalization
    const userBehavior = await BehavioralTracker.getUserBehavior(userId);
    
    // Detect user emotion for tone adaptation
    const emotionResult = await ToneEngine.detectEmotion(enhancedMessage);

    let response = "";
    let ragSources = 0;
    let ragTime = 0;

    // Handle data query intent - Direct MongoDB access
    if (intent.intent === "data_query") {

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
            timestamp: new Date().toISOString()
          }
        };
      }
    }

//     // Handle viewer analytics query - When user asks about profile/work views
    if (intent.intent === "analytics" && intent.entities?.queryType === "viewer_stats") {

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
            timestamp: new Date().toISOString()
          }
        };
      }
    }

    // Handle image/video category query - When user asks about category of uploaded media
    if (intent.intent === "image_category") {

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

      if (!currentMediaDescription) {
        // No media context - ask user to share media first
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

        response = `📄 **Professional Description for your ${mediaType}:**\n\n${descriptionText}`;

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

      try {
        // Search for matching categories in Qdrant with higher limit to get more matches
        const categoryResult = await qdrantService.searchCategoryByDescription(searchDescription, 15);
        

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
    } catch (error) {
      console.error('[Luci Stream] Error fetching sassiness level, using default:', error);
    }

    // ========== IMAGE ANALYSIS (If image is provided) ==========
    let imageDescription: string | null = null;
    if (imageUrl || imageBase64) {
      try {
        imageDescription = await analyzeImageIfPresent(imageUrl, imageBase64);
      } catch (error: any) {
        console.error('[Luci] Image analysis failed (streaming):', error);
        res.write(`data: ${JSON.stringify({ type: "error", error: `Failed to analyze image` })}\n\n`);
        res.end();
        return;
      }
    }

    // ========== VIDEO ANALYSIS (If video is provided) ==========
    let videoDescription: string | null = null;
    if (videoUrl || videoBase64) {
      try {
        videoDescription = await analyzeVideoIfPresent(videoUrl, videoBase64);
      } catch (error: any) {
        console.error('[Luci] Video analysis failed (streaming):', error);
        res.write(`data: ${JSON.stringify({ type: "error", error: `Failed to analyze video` })}\n\n`);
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
    }

    // If video was analyzed (NEW video, not from session), prepare enhanced message
    // Only save if this is a genuinely NEW video upload (videoUrl or videoBase64 was provided)
    if (videoDescription && (videoUrl || videoBase64)) {
      enhancedMessage = `[User shared a video]\n\nVideo Analysis: ${videoDescription}\n\nUser's message: ${message || "What's in this video?"}\n\n**IMPORTANT:** This is a VIDEO upload. Use the video analysis above to answer questions about category, title, and description for this artwork/content.`;
      // Save video description to session for future queries
      SessionManager.setLastVideoDescription(userId, videoDescription, videoUrl);
      // Clear old image description to avoid confusion
      SessionManager.clearLastImageDescription(userId);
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
