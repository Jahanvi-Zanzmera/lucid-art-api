import mongoose from 'mongoose';
import { QdrantClient } from '@qdrant/js-client-rest';
import AdvancedEmbeddingEngine from './advanced-embedding.engine';
import { randomUUID } from 'crypto';
import {
    CATEGORY_OPTIONS,
    CATEGORY_VECTOR_COLLECTION,
    INDEXED_COLLECTIONS,
    PUBLIC_VECTOR_MARKER,
    getVectorTargets,
    toPublicDocument,
} from './knowledgeBase';

// ============================================================================
// REAL-TIME AUTO-SYNC ENGINE - MongoDB Change Streams → Qdrant
// ============================================================================
// Automatically syncs any MongoDB changes to Vector DB in real-time
// ============================================================================

const QDRANT_URL = process.env.QDRANT_URL;
const QDRANT_API_KEY = process.env.QDRANT_API_KEY;

const qdrantClient = new QdrantClient({
  url: QDRANT_URL,
  apiKey: QDRANT_API_KEY,
  checkCompatibility: Boolean(QDRANT_URL),
});

interface SyncStats {
  totalSynced: number;
  errors: number;
  lastSync: Date;
  collections: Record<string, { synced: number; errors: number }>;
}

export const AutoSyncEngine = {
  changeStreams: new Map<string, any>(),
  syncStats: {
    totalSynced: 0,
    errors: 0,
    lastSync: new Date(),
    collections: {}
  } as SyncStats,

  /**
   * Start monitoring all collections for changes
   */
  startMonitoring() {
    if (!QDRANT_URL || !QDRANT_API_KEY) return;

    INDEXED_COLLECTIONS.forEach(collectionName => {
      this.monitorCollection(collectionName);
    });
  },

  /**
   * Monitor a specific collection for changes
   */
  monitorCollection(collectionName: string) {
    try {
      const db = mongoose.connection.db;
      if (!db) {
        console.error('[Auto-Sync] Database not connected');
        return;
      }

      const collection = db.collection(collectionName);

      // Create change stream
      const changeStream = collection.watch([
        {
          $match: {
            operationType: { $in: ['insert', 'update', 'replace', 'delete'] }
          }
        }
      ], {
        fullDocument: 'updateLookup' // Get full document after update
      });

      // Handle changes
      changeStream.on('change', async (change: any) => {
        try {
          await this.handleChange(collectionName, change);
        } catch (error) {
          console.error(`[Auto-Sync] Error handling change in ${collectionName}:`, error);
          this.syncStats.errors++;
        }
      });

      changeStream.on('error', (error: any) => {
        console.error(`[Auto-Sync] Change stream error for ${collectionName}:`, error);
      });

      this.changeStreams.set(collectionName, changeStream);

    } catch (error) {
      console.error(`[Auto-Sync] Failed to monitor ${collectionName}:`, error);
    }
  },

  /**
   * Handle a change event
   */
  async handleChange(collectionName: string, change: any) {
    if (change.operationType === 'delete') {
      const mongoId = String(change.documentKey._id);
      await Promise.all(getVectorTargets(collectionName).map(target => this.deleteOldVectors(mongoId, target)));
      return;
    }

    const { fullDocument } = change;

    if (!fullDocument) {
      console.warn(`[Auto-Sync] No full document for ${collectionName} change`);
      return;
    }

    // Determine target Qdrant collections
    const targetCollections = getVectorTargets(collectionName);

    // Process and sync to each target collection
    for (const targetCollection of targetCollections) {
      try {
        await this.syncDocument(fullDocument, collectionName, targetCollection);

        // Update stats
        this.syncStats.totalSynced++;
        if (!this.syncStats.collections[collectionName]) {
          this.syncStats.collections[collectionName] = { synced: 0, errors: 0 };
        }
        this.syncStats.collections[collectionName].synced++;
        this.syncStats.lastSync = new Date();

      } catch (error) {
        console.error(`[Auto-Sync] ❌ Sync failed ${collectionName} → ${targetCollection}:`, error);
        this.syncStats.errors++;
        if (!this.syncStats.collections[collectionName]) {
          this.syncStats.collections[collectionName] = { synced: 0, errors: 0 };
        }
        this.syncStats.collections[collectionName].errors++;
      }
    }
  },

  /**
   * Sync a document to Qdrant
   */
  async syncDocument(
    document: any,
    collectionName: string,
    targetCollection: string
  ) {
    try {
      const mongoId = document._id.toString();

      // Special handling for categoryOptions - different data format
      if (collectionName === CATEGORY_OPTIONS) {
        await this.syncCategoryOption(document, mongoId);
        return;
      }

      // Always drop the old vectors, so a document that stops being public also leaves the index
      await this.deleteOldVectors(mongoId, targetCollection);

      const publicDocument = toPublicDocument(collectionName, document);
      if (!publicDocument) return;

      const processedDocs = await AdvancedEmbeddingEngine.processDocument(
        publicDocument,
        collectionName
      );

      // Upsert new vectors
      const points = processedDocs.map(doc => ({
        id: randomUUID(),
        vector: doc.embedding!,
        payload: {
          content: doc.content,
          collection: collectionName,
          mongoId,
          ...doc.metadata,
          ...PUBLIC_VECTOR_MARKER,
          syncedAt: new Date().toISOString(),
          version: 2 // Tracking version for migrations
        }
      }));

      await qdrantClient.upsert(targetCollection, {
        wait: true,
        points
      });

    } catch (error) {
      console.error('[Auto-Sync] Sync document error:', error);
      throw error;
    }
  },

  /**
   * Sync a category option document to Qdrant
   * Data format: { id: "automotive", label: "Automotive" }
   */
  async syncCategoryOption(category: any, mongoId: string) {
    try {
      // Create rich text for embedding
      const categoryText = `Category: ${category.label}\nCategory ID: ${category.id}\nThis category represents ${category.label.toLowerCase()} related images, artworks, and content. Images in the ${category.label} category typically include ${category.label.toLowerCase()} themes, styles, and subjects.`;

      // Generate embedding using AdvancedEmbeddingEngine
      const embedding = await AdvancedEmbeddingEngine.generateEmbedding(categoryText);

      // Delete old vector
      await this.deleteOldVectors(mongoId, CATEGORY_VECTOR_COLLECTION);

      // Store in Qdrant
      await qdrantClient.upsert(CATEGORY_VECTOR_COLLECTION, {
        wait: true,
        points: [{
          id: randomUUID(),
          vector: embedding,
          payload: {
            categoryId: category.id,
            label: category.label,
            content: categoryText,
            collection: 'categoryOptions',
            mongoId,
            syncedAt: new Date().toISOString(),
          },
        }],
      });

    } catch (error) {
      console.error('[Auto-Sync] Category sync error:', error);
      throw error;
    }
  },

  /**
   * Delete old vectors for a document
   */
  async deleteOldVectors(mongoId: string, targetCollection: string) {
    try {
      await qdrantClient.delete(targetCollection, {
        wait: true,
        filter: {
          must: [
            {
              key: 'mongoId',
              match: { value: mongoId }
            }
          ]
        }
      });
    } catch (error) {
      console.error(`[Auto-Sync] Could not delete old vectors for ${mongoId}:`, error);
    }
  },

  /**
   * Stop monitoring all collections
   */
  async stopMonitoring(): Promise<void> {
    const streams = [...this.changeStreams.values()];
    this.changeStreams.clear();
    await Promise.allSettled(streams.map(stream => stream.close()));
  },
};

export default AutoSyncEngine;
