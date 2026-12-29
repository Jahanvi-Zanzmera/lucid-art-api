import { SassinessLevel } from "../sassiness.engine";

export interface ChatRequest {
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

export interface IntentResult {
  intent: "artist_help" | "buyer_help" | "analytics" | "recommendation" | "data_query" | "image_category" | "image_title" | "image_description" | "artwork_search" | "navigation" | "personal_data" | "general";
  confidence: number;
  entities: Record<string, any>;
}

export interface SessionData {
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
