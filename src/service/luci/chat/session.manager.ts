import mongoose from "mongoose";
import { sessionPersistenceService, SessionData as PersistentSessionData } from "../session-persistence.service";
import { SessionData } from "./types";

// Guests pick their own id, so the in-memory cache needs an upper bound
const MAX_CACHED_SESSIONS = 5000;

export const SessionManager = {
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
    this.evictOldestSessions();
    return session;
  },

  evictOldestSessions(): void {
    for (const userId of this.sessions.keys()) {
      if (this.sessions.size <= MAX_CACHED_SESSIONS) return;
      this.sessions.delete(userId);
    }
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
    }
  },

  clearLastVideoDescription(userId: string): void {
    const session = this.sessions.get(userId);
    if (session) {
      delete session.lastVideoDescription;
      delete session.lastVideoUrl;
    }
  }
};
