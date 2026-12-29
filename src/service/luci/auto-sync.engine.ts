import mongoose from 'mongoose';
import { QdrantClient } from '@qdrant/js-client-rest';
import AdvancedEmbeddingEngine from './advanced-embedding.engine';
import { randomUUID } from 'crypto';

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
});

const ARTIST_COLLECTION = 'lucid_artist_data';
const BUYER_COLLECTION = 'lucid_buyer_data';
const CATEGORY_COLLECTION = 'lucid_category_options';

// Collections to monitor for changes
const MONITORED_COLLECTIONS = [
  'artworks',
  'users',
  'projects',
  'licenses',
  'carts',
  'payments',
  'notifications',
  'lightboxes',
  'licenseassignments',
  'licensecustomizationrequests',
  'categoryOptions' // Added for image category detection
];

// Role-based collection mapping
const ARTIST_COLLECTIONS = [
  'artworks',
  'projects',
  'licenses',
  'licenseassignments',
  'licensecustomizationrequests',
  'payouts'
];

const BUYER_COLLECTIONS = [
  'carts',
  'lightboxes',
  'payments'
];

const COMMON_COLLECTIONS = [
  'users',
  'notifications'
];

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
    // console.log('[Auto-Sync] Starting real-time MongoDB → Qdrant sync...');

    MONITORED_COLLECTIONS.forEach(collectionName => {
      this.monitorCollection(collectionName);
    });

    // console.log(`[Auto-Sync] Monitoring ${MONITORED_COLLECTIONS.length} collections`);
  },

  /**
   * Monitor a specific collection for changes
   */
  monitorCollection(collectionName: string) {
    try {
      const db = mongoose.connection.db;
      if (!db) {
        // console.error('[Auto-Sync] Database not connected');
        return;
      }

      const collection = db.collection(collectionName);

      // Create change stream
      const changeStream = collection.watch([
        {
          $match: {
            operationType: { $in: ['insert', 'update', 'replace'] }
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
          // console.error(`[Auto-Sync] Error handling change in ${collectionName}:`, error);
          this.syncStats.errors++;
        }
      });

      changeStream.on('error', (error: any) => {
        // console.error(`[Auto-Sync] Change stream error for ${collectionName}:`, error);
      });

      this.changeStreams.set(collectionName, changeStream);

      // console.log(`[Auto-Sync] Monitoring: ${collectionName}`);
    } catch (error) {
      // console.error(`[Auto-Sync] Failed to monitor ${collectionName}:`, error);
    }
  },

  /**
   * Handle a change event
   */
  async handleChange(collectionName: string, change: any) {
    const { operationType, fullDocument } = change;

    if (!fullDocument) {
      // console.warn(`[Auto-Sync] No full document for ${collectionName} change`);
      return;
    }

    // console.log(`[Auto-Sync] ${operationType} detected in ${collectionName}`);

    // Determine target Qdrant collections
    const targetCollections = this.getTargetCollections(collectionName);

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

        // console.log(`[Auto-Sync] ✅ Synced ${collectionName} → ${targetCollection}`);
      } catch (error) {
        // console.error(`[Auto-Sync] ❌ Sync failed ${collectionName} → ${targetCollection}:`, error);
        this.syncStats.errors++;
        if (!this.syncStats.collections[collectionName]) {
          this.syncStats.collections[collectionName] = { synced: 0, errors: 0 };
        }
        this.syncStats.collections[collectionName].errors++;
      }
    }
  },

  /**
   * Determine which Qdrant collections to sync to
   */
  getTargetCollections(collectionName: string): string[] {
    const targets: string[] = [];

    // Special handling for categoryOptions - sync to category collection
    if (collectionName === 'categoryOptions') {
      return [CATEGORY_COLLECTION];
    }

    if (ARTIST_COLLECTIONS.includes(collectionName)) {
      targets.push(ARTIST_COLLECTION);
    }

    if (BUYER_COLLECTIONS.includes(collectionName)) {
      targets.push(BUYER_COLLECTION);
    }

    if (COMMON_COLLECTIONS.includes(collectionName)) {
      targets.push(ARTIST_COLLECTION, BUYER_COLLECTION);
    }

    return targets.length > 0 ? targets : [ARTIST_COLLECTION];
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
      if (collectionName === 'categoryOptions') {
        await this.syncCategoryOption(document, mongoId);
        return;
      }

      // Process document with advanced embedding
      const processedDocs = await AdvancedEmbeddingEngine.processDocument(
        document,
        collectionName
      );

      // Delete old vectors for this document (if updating)
      await this.deleteOldVectors(mongoId, targetCollection);

      // Upsert new vectors
      const points = processedDocs.map(doc => ({
        id: randomUUID(),
        vector: doc.embedding!,
        payload: {
          content: doc.content,
          collection: collectionName,
          mongoId,
          ...doc.metadata,
          syncedAt: new Date().toISOString(),
          version: 2 // Tracking version for migrations
        }
      }));

      await qdrantClient.upsert(targetCollection, {
        wait: true,
        points
      });

      // console.log(`[Auto-Sync] Inserted ${points.length} vectors for ${mongoId}`);
    } catch (error) {
      // console.error('[Auto-Sync] Sync document error:', error);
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
      await this.deleteOldVectors(mongoId, CATEGORY_COLLECTION);

      // Store in Qdrant
      await qdrantClient.upsert(CATEGORY_COLLECTION, {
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

      // console.log(`[Auto-Sync] ✅ Synced category: ${category.label}`);
    } catch (error) {
      // console.error('[Auto-Sync] Category sync error:', error);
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
      // console.error('[Auto-Sync] Delete old vectors error:', error);
      // Continue even if delete fails
    }
  },

  /**
   * Stop monitoring all collections
   */
  stopMonitoring() {
    // console.log('[Auto-Sync] Stopping monitoring...');

    this.changeStreams.forEach((stream, collectionName) => {
      try {
        stream.close();
        // console.log(`[Auto-Sync] Stopped: ${collectionName}`);
      } catch (error) {
        // console.error(`[Auto-Sync] Error stopping ${collectionName}:`, error);
      }
    });

    this.changeStreams.clear();
    // console.log('[Auto-Sync] All monitors stopped');
  },

  /**
   * Get sync statistics
   */
  getSyncStats() {
    return {
      ...this.syncStats,
      activeMonitors: this.changeStreams.size,
      uptime: Date.now() - this.syncStats.lastSync.getTime()
    };
  },

  /**
   * Manual full sync (for initial setup or recovery)
   */
  async fullSync(collectionName?: string) {
    // console.log('[Auto-Sync] Starting full sync...');

    const collectionsToSync = collectionName
      ? [collectionName]
      : MONITORED_COLLECTIONS;

    let totalSynced = 0;
    let totalErrors = 0;

    for (const colName of collectionsToSync) {
      try {
        // console.log(`[Auto-Sync] Full sync: ${colName}...`);

        const db = mongoose.connection.db;
        if (!db) throw new Error('Database not connected');

        const collection = db.collection(colName);
        const documents = await collection.find({}).limit(1000).toArray();

        // console.log(`[Auto-Sync] Found ${documents.length} documents in ${colName}`);

        // Determine target collections
        const targetCollections = this.getTargetCollections(colName);

        for (const doc of documents) {
          for (const targetCol of targetCollections) {
            try {
              await this.syncDocument(doc, colName, targetCol);
              totalSynced++;
            } catch (error) {
              // console.error(`[Auto-Sync] Error syncing document:`, error);
              totalErrors++;
            }
          }
        }

        // console.log(`[Auto-Sync] ✅ Completed: ${colName} (${documents.length} docs)`);
      } catch (error) {
        // console.error(`[Auto-Sync] ❌ Failed: ${colName}:`, error);
        totalErrors++;
      }
    }

    // console.log(`[Auto-Sync] Full sync complete: ${totalSynced} synced, ${totalErrors} errors`);

    return {
      totalSynced,
      totalErrors,
      collections: collectionsToSync.length
    };
  },

  /**
   * Health check
   */
  async healthCheck() {
    try {
      // Check Qdrant connection
      const collections = await qdrantClient.getCollections();

      return {
        healthy: true,
        qdrantConnected: true,
        collectionsAvailable: collections.collections.length,
        activeMonitors: this.changeStreams.size,
        syncStats: this.getSyncStats()
      };
    } catch (error) {
      return {
        healthy: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        activeMonitors: this.changeStreams.size
      };
    }
  }
};

export default AutoSyncEngine;
