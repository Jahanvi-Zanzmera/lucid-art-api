import { QdrantClient } from '@qdrant/js-client-rest';
import { OpenAIEmbeddings } from '@langchain/openai';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { Document } from '@langchain/core/documents';
import { PromptTemplate } from '@langchain/core/prompts';
import { ChatOpenAI } from '@langchain/openai';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { RunnableSequence } from '@langchain/core/runnables';
import { QdrantVectorStore } from '@langchain/qdrant';
import { HumanMessage, AIMessage, BaseMessage } from '@langchain/core/messages';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';



// ============================================================================
// CONFIG
// ============================================================================
const QDRANT_URL = process.env.QDRANT_URL;
const QDRANT_API_KEY = process.env.QDRANT_API_KEY;
const IS_QDRANT_CONFIGURED = !!(QDRANT_URL && QDRANT_API_KEY);

const ARTIST_COLLECTION = 'lucid_artist_data';
const BUYER_COLLECTION = 'lucid_buyer_data';
const CATEGORY_COLLECTION = 'lucid_category_options';
const VECTOR_SIZE = 1536; // 1536 dimensions for 'text-embedding-3-small'

// Log Qdrant configuration status
if (!IS_QDRANT_CONFIGURED) {
  console.warn('[Qdrant] ⚠️ QDRANT_URL or QDRANT_API_KEY not configured. RAG features will be disabled.');
}

// ============================================================================
// LANGCHAIN COMPONENTS
// ============================================================================

// Qdrant Client - only initialize if configured
const qdrantClient = IS_QDRANT_CONFIGURED 
  ? new QdrantClient({
      url: QDRANT_URL,
      apiKey: QDRANT_API_KEY,
    })
  : null;

// OpenAI Embeddings (text-embedding-3-small = 1536 dimensions)
const embeddings = new OpenAIEmbeddings({
  openAIApiKey: process.env.OPENAI_API_KEY,
  modelName: 'text-embedding-3-small',
  dimensions: VECTOR_SIZE,
});

// LLM for RAG chain - Using faster gpt-4o-mini for speed with better parameters
const llm = new ChatOpenAI({
  openAIApiKey: process.env.OPENAI_API_KEY,
  modelName: 'gpt-4o-mini', // ✅ FASTER than gpt-4-turbo
  temperature: 0.5, // ✅ Lower for more focused, concise responses
  maxTokens: 200, // ✅ Reduced for shorter responses (2-3 sentences)
  topP: 0.9, // ✅ Better response diversity
});

// Embedding cache for frequently asked queries with TTL
interface CacheEntry {
  embedding: number[];
  timestamp: number;
}
const embeddingCache = new Map<string, CacheEntry>();
const CACHE_MAX_SIZE = 100;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes TTL

// Periodic cache cleanup (runs every 10 minutes) - only in non-serverless environments
// Serverless functions are short-lived so this won't persist anyway
if (typeof process !== 'undefined' && !process.env.VERCEL) {
  setInterval(() => {
    const now = Date.now();
    let cleaned = 0;
    for (const [key, entry] of embeddingCache.entries()) {
      if (now - entry.timestamp > CACHE_TTL_MS) {
        embeddingCache.delete(key);
        cleaned++;
      }
    }
    if (cleaned > 0) {
      console.log(`[Embedding Cache] Cleaned ${cleaned} expired entries, ${embeddingCache.size} remaining`);
    }
  }, 10 * 60 * 1000);
}

// Text Splitter - Optimized for faster processing
const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 800, // ✅ Reduced from 1000 for faster processing
  chunkOverlap: 150, // ✅ Reduced from 200
  separators: ['\n\n', '\n', '. ', ', ', ' ', ''],
});

// ============================================================================
// COLLECTION MAPPING
// ============================================================================
const ARTIST_COLLECTIONS = [
  'artworks', 'licenses', 'licenseassignments', 'licensecustomizationrequests',
  'payouts', 'artistapplications', 'projects',
];

const BUYER_COLLECTIONS = [
  'lightboxes', 'carts', 'payments', 'projects',
];

const COMMON_COLLECTIONS = [
  'users', 'notifications', 'conversations', 'lucimessages',
];

// ============================================================================
// PROMPT TEMPLATES
// ============================================================================
const RAG_PROMPT_TEMPLATE = PromptTemplate.fromTemplate(`
You are Luci, a friendly AI assistant for Lucid AI - a premium AI art marketplace.

PERSONALITY:
- Helpful, warm, and encouraging
- Brief and to the point (2-3 sentences MAX)
- Use 0-1 emoji per response
- Professional yet friendly tone

CONTEXT:
{context}

USER ROLE: {role}
QUESTION: {question}

ARTIST PROFILE GUIDANCE:
For bio questions: "Your bio is about your artistic vision. Have a preferred medium, like stills, film, or animation? Or maybe some favorite tools or methods that are your go-to? Use this space to tell viewers what type of artist you are and what inspires you to create."

For vision questions: "Your vision is what makes you the magical unicorn that you are. It's your point of view, how you see the world, and the reason why you create."

UPLOAD ARTWORK GUIDANCE:
For "can't figure out how to upload": "I've got you. Here are some quick steps to get you started:"

For "how to tag images": "We gave a lot of options, I get it. I'll show you how to get started."

For "what are projects for": "I'm a sucker for organization. Projects let you group artwork. This can literally be work from the same project or work that fits under a particular theme. For instance, say you have a few images that all have plants in them but you created them individually. You can create a project called Plants that keeps your foliage-inspired art in one folder, making it easy for you and potential buyers to find it."

For "upload limit": "The only limit is how much storage is included in your plan."

CRITICAL RULES:
1. Keep responses SHORT - 2-3 sentences maximum
2. Be direct and clear, avoid flowery language
3. Use the exact wording from guidance above when applicable
4. If info not in context: "I don't have that specific info, but I'm here to help! 💡"
5. NO long explanations or examples unless specifically asked

Provide your brief, helpful response:
`);

const QUERY_EXPANSION_PROMPT = PromptTemplate.fromTemplate(`
Generate 3 alternative search queries for the following question.
The queries should be semantically similar but use different words.
Return only the queries, one per line.

Original question: {question}
User role: {role}

Alternative queries:
`);

// ============================================================================
// TYPES
// ============================================================================
interface ChunkMetadata {
  collection: string;
  mongoId: string;
  role: 'artist' | 'buyer' | 'common';
  chunkIndex: number;
  totalChunks: number;
  syncedAt: string;
}

interface SearchResult {
  score: number;
  content: string;
  metadata: ChunkMetadata;
}

interface RAGResponse {
  answer: string;
  sources: SearchResult[];
  context: string;
  processingTime: number;
}

// ============================================================================
// QDRANT SERVICE - LangChain Flow (Image Architecture)
// ============================================================================
// Flow: DATA → TextSplitter → Chunks → Embedding → Qdrant (Store)
//       Query → Embedding → Qdrant → Context → PromptTemplate → LLM → Answer
// ============================================================================
export const qdrantService = {
  // Helper to check if Qdrant is configured
  isConfigured: () => IS_QDRANT_CONFIGURED && qdrantClient !== null,

  // ========== STEP 1: Initialize Collections ==========
  initializeCollections: async () => {
    if (!qdrantClient) {
      console.warn('[Qdrant] Skipping initialization - not configured');
      return { success: false, message: 'Qdrant not configured' };
    }
    try {
      const collections = await qdrantClient.getCollections();
      const existingNames = collections.collections.map(c => c.name);

      // Create artist collection
      if (!existingNames.includes(ARTIST_COLLECTION)) {
        await qdrantClient.createCollection(ARTIST_COLLECTION, {
          vectors: { size: VECTOR_SIZE, distance: 'Cosine' },
        });
        console.log(`✅ Created collection: ${ARTIST_COLLECTION}`);
      }

      // Ensure indexes exist for artist collection
      try {
        await qdrantClient.createPayloadIndex(ARTIST_COLLECTION, {
          field_name: 'mongoId',
          field_schema: 'keyword',
        });
        console.log(`✅ Created index: mongoId on ${ARTIST_COLLECTION}`);
      } catch (e: any) {
        if (!e.message?.includes('already exists')) {
          console.log(`⚠️ Index mongoId might already exist on ${ARTIST_COLLECTION}`);
        }
      }

      try {
        await qdrantClient.createPayloadIndex(ARTIST_COLLECTION, {
          field_name: 'collection',
          field_schema: 'keyword',
        });
        console.log(`✅ Created index: collection on ${ARTIST_COLLECTION}`);
      } catch (e: any) {
        if (!e.message?.includes('already exists')) {
          console.log(`⚠️ Index collection might already exist on ${ARTIST_COLLECTION}`);
        }
      }

      // Create buyer collection
      if (!existingNames.includes(BUYER_COLLECTION)) {
        await qdrantClient.createCollection(BUYER_COLLECTION, {
          vectors: { size: VECTOR_SIZE, distance: 'Cosine' },
        });
        console.log(`✅ Created collection: ${BUYER_COLLECTION}`);
      }

      // Create category options collection
      if (!existingNames.includes(CATEGORY_COLLECTION)) {
        await qdrantClient.createCollection(CATEGORY_COLLECTION, {
          vectors: { size: VECTOR_SIZE, distance: 'Cosine' },
        });
        console.log(`✅ Created collection: ${CATEGORY_COLLECTION}`);
      }

      // Ensure indexes exist for category collection
      try {
        await qdrantClient.createPayloadIndex(CATEGORY_COLLECTION, {
          field_name: 'categoryId',
          field_schema: 'keyword',
        });
        console.log(`✅ Created index: categoryId on ${CATEGORY_COLLECTION}`);
      } catch (e: any) {
        if (!e.message?.includes('already exists')) {
          console.log(`⚠️ Index categoryId might already exist on ${CATEGORY_COLLECTION}`);
        }
      }

      // Ensure indexes exist for buyer collection
      try {
        await qdrantClient.createPayloadIndex(BUYER_COLLECTION, {
          field_name: 'mongoId',
          field_schema: 'keyword',
        });
        console.log(`✅ Created index: mongoId on ${BUYER_COLLECTION}`);
      } catch (e: any) {
        if (!e.message?.includes('already exists')) {
          console.log(`⚠️ Index mongoId might already exist on ${BUYER_COLLECTION}`);
        }
      }

      try {
        await qdrantClient.createPayloadIndex(BUYER_COLLECTION, {
          field_name: 'collection',
          field_schema: 'keyword',
        });
        console.log(`✅ Created index: collection on ${BUYER_COLLECTION}`);
      } catch (e: any) {
        if (!e.message?.includes('already exists')) {
          console.log(`⚠️ Index collection might already exist on ${BUYER_COLLECTION}`);
        }
      }

      return { success: true, message: 'Collections initialized' };
    } catch (error) {
      // console.error('❌ Qdrant init error:', error);
      throw error;
    }
  },

  // ========== STEP 2: Document to Text ==========
  documentToText: (doc: any, collectionName: string): string => {
    const cleanDoc = { ...doc };
    delete cleanDoc._id;
    delete cleanDoc.__v;
    delete cleanDoc.password;
    delete cleanDoc.refreshToken;
    delete cleanDoc.passwordResetToken;
    
    // Create structured text for better chunking
    let text = `[Collection: ${collectionName}]\n`;
    
    // Handle common fields
    if (cleanDoc.title) text += `Title: ${cleanDoc.title}\n`;
    if (cleanDoc.name) text += `Name: ${cleanDoc.name}\n`;
    if (cleanDoc.description) text += `Description: ${cleanDoc.description}\n`;
    if (cleanDoc.email) text += `Email: ${cleanDoc.email}\n`;
    if (cleanDoc.role) text += `Role: ${cleanDoc.role}\n`;
    if (cleanDoc.status) text += `Status: ${cleanDoc.status}\n`;
    if (cleanDoc.price) text += `Price: $${cleanDoc.price}\n`;
    if (cleanDoc.category) text += `Category: ${cleanDoc.category}\n`;
    if (cleanDoc.tags && Array.isArray(cleanDoc.tags)) text += `Tags: ${cleanDoc.tags.join(', ')}\n`;
    
    // Add remaining data as JSON
    text += `\nData: ${JSON.stringify(cleanDoc, null, 2)}`;
    
    return text;
  },

  // ========== STEP 3: TextSplitter - Split into Chunks ==========
  splitIntoChunks: async (text: string, metadata: Partial<ChunkMetadata>): Promise<Document[]> => {
    const docs = await textSplitter.createDocuments(
      [text],
      [metadata]
    );
    
    // Add chunk index
    return docs.map((doc: Document, idx: number) => ({
      ...doc,
      metadata: {
        ...doc.metadata,
        chunkIndex: idx,
        totalChunks: docs.length,
      },
    }));
  },

  // ========== STEP 4: Embedding - Generate Vector (with caching + TTL) ==========
  generateEmbedding: async (text: string): Promise<number[]> => {
    // Check cache first
    const cacheKey = text.slice(0, 200); // Use first 200 chars as key
    const cached = embeddingCache.get(cacheKey);
    
    if (cached) {
      // Check if cache entry is still valid (not expired)
      if (Date.now() - cached.timestamp < CACHE_TTL_MS) {
        return cached.embedding;
      }
      // Remove expired entry
      embeddingCache.delete(cacheKey);
    }

    // Generate new embedding
    const vector = await embeddings.embedQuery(text);

    // Add to cache with timestamp (with size limit using LRU eviction)
    if (embeddingCache.size >= CACHE_MAX_SIZE) {
      // Remove oldest entry (first in Map)
      const firstKey = embeddingCache.keys().next().value;
      if (firstKey) embeddingCache.delete(firstKey);
    }
    embeddingCache.set(cacheKey, { embedding: vector, timestamp: Date.now() });

    return vector;
  },

  // ========== STEP 5: Store in Qdrant ==========
  storeChunks: async (
    chunks: Document[],
    targetCollection: string
  ): Promise<number> => {
    if (!qdrantClient) return 0;
    
    let stored = 0;
    
    for (const chunk of chunks) {
      const vector = await qdrantService.generateEmbedding(chunk.pageContent);
      
      await qdrantClient!.upsert(targetCollection, {
        wait: true,
        points: [{
          id: randomUUID(),
          vector,
          payload: {
            content: chunk.pageContent,
            ...chunk.metadata,
          },
        }],
      });
      stored++;
    }
    
    return stored;
  },

  // ========== FULL SYNC: MongoDB → Chunks → Embeddings → Qdrant ==========
  syncMongoToQdrant: async (role: 'artist' | 'buyer') => {
    const startTime = Date.now();
    const db = mongoose.connection.db;
    if (!db) throw new Error('Database not connected');

    const mongoCollections = role === 'artist'
      ? [...ARTIST_COLLECTIONS, ...COMMON_COLLECTIONS]
      : [...BUYER_COLLECTIONS, ...COMMON_COLLECTIONS];

    const targetCollection = role === 'artist' ? ARTIST_COLLECTION : BUYER_COLLECTION;
    
    let totalChunks = 0;
    const results: any[] = [];

    console.log(`🔄 Syncing ${role} data to Qdrant...`);

    for (const collectionName of mongoCollections) {
      try {
        const collection = db.collection(collectionName);
        const documents = await collection.find({}).limit(100).toArray();
        let collectionChunks = 0;

        for (const doc of documents) {
          // Step 2: Convert to text
          const text = qdrantService.documentToText(doc, collectionName);
          
          // Step 3: Split into chunks
          const chunks = await qdrantService.splitIntoChunks(text, {
            collection: collectionName,
            mongoId: doc._id?.toString(),
            role: COMMON_COLLECTIONS.includes(collectionName) ? 'common' : role,
            syncedAt: new Date().toISOString(),
          });
          
          // Step 4 & 5: Embed and store
          const stored = await qdrantService.storeChunks(chunks, targetCollection);
          collectionChunks += stored;
        }

        totalChunks += collectionChunks;
        results.push({
          collection: collectionName,
          documents: documents.length,
          chunks: collectionChunks,
          status: 'synced',
        });
        
        console.log(`  ✅ ${collectionName}: ${documents.length} docs → ${collectionChunks} chunks`);
      } catch (err: any) {
        results.push({
          collection: collectionName,
          error: err.message,
          status: 'failed',
        });
        console.log(`  ❌ ${collectionName}: ${err.message}`);
      }
    }

    return {
      role,
      targetCollection,
      totalChunks,
      results,
      processingTime: Date.now() - startTime,
    };
  },

  // ========== RETRIEVAL: Query → Embedding → Qdrant Search (Optimized for Accuracy) ==========
  search: async (
    query: string,
    role: 'artist' | 'buyer',
    limit: number = 4 // ✅ Increased from 3 to 4 for better accuracy
  ): Promise<SearchResult[]> => {
    if (!qdrantClient) return []; // Return empty results if Qdrant not configured
    
    const targetCollection = role === 'artist' ? ARTIST_COLLECTION : BUYER_COLLECTION;

    // Generate query embedding (with cache)
    const queryVector = await qdrantService.generateEmbedding(query);

    // Search Qdrant with optimized params for accuracy
    const results = await qdrantClient.search(targetCollection, {
      vector: queryVector,
      limit: limit + 2, // Get extra results for better selection
      with_payload: true,
      score_threshold: 0.50, // Lowered from 0.60 for better coverage - filter irrelevant results in post-processing
    });

    // Map and filter results for better accuracy
    const mappedResults = results.map(r => ({
      score: r.score,
      content: r.payload?.content as string || '',
      metadata: {
        collection: r.payload?.collection as string || '',
        mongoId: r.payload?.mongoId as string || '',
        role: r.payload?.role as 'artist' | 'buyer' | 'common' || 'common',
        chunkIndex: r.payload?.chunkIndex as number || 0,
        totalChunks: r.payload?.totalChunks as number || 1,
        syncedAt: r.payload?.syncedAt as string || '',
      },
    }));

    // Return only top results based on original limit
    return mappedResults.slice(0, limit);
  },

  // ========== ADVANCED SEARCH with Query Expansion ==========
  advancedSearch: async (params: {
    query: string;
    role: 'artist' | 'buyer';
    limit?: number;
    scoreThreshold?: number;
    expandQuery?: boolean;
    rerank?: boolean;
    collections?: string[];
    includeMetadata?: boolean;
  }): Promise<{
    results: SearchResult[];
    context: string;
    totalFound: number;
    processingTime: number;
  }> => {
    if (!qdrantClient) {
      return { results: [], context: '', totalFound: 0, processingTime: 0 };
    }
    const startTime = Date.now();
    const {
      query,
      role,
      limit = 10,
      scoreThreshold = 0.6,
      expandQuery = false,
      rerank = false,
      collections,
    } = params;

    const targetCollection = role === 'artist' ? ARTIST_COLLECTION : BUYER_COLLECTION;
    let allQueries = [query];

    // Query Expansion using LangChain
    if (expandQuery) {
      try {
        const expansionChain = RunnableSequence.from([
          QUERY_EXPANSION_PROMPT,
          llm,
          new StringOutputParser(),
        ]);
        
        const expanded = await expansionChain.invoke({ question: query, role });
        const additionalQueries = expanded.split('\n').filter(q => q.trim()).slice(0, 3);
        allQueries = [query, ...additionalQueries];
      } catch (e) {
        console.log('Query expansion failed, using original query');
      }
    }

    // Generate embeddings for all queries
    const vectors = await Promise.all(
      allQueries.map(q => qdrantService.generateEmbedding(q))
    );

    // Build filter
    const filter: any = { must: [] };
    if (collections && collections.length > 0) {
      filter.must.push({
        key: 'collection',
        match: { any: collections },
      });
    }

    // Search with all query variants
    const searchPromises = vectors.map(vector =>
      qdrantClient.search(targetCollection, {
        vector,
        limit: Math.ceil(limit / allQueries.length) + 3,
        with_payload: true,
        score_threshold: scoreThreshold,
        filter: filter.must.length > 0 ? filter : undefined,
      })
    );

    const searchResults = await Promise.all(searchPromises);

    // Merge and deduplicate
    const seenContent = new Set<string>();
    const mergedResults: SearchResult[] = [];

    for (const results of searchResults) {
      for (const r of results) {
        const content = r.payload?.content as string || '';
        const contentHash = content.slice(0, 100);
        
        if (seenContent.has(contentHash)) continue;
        seenContent.add(contentHash);

        mergedResults.push({
          score: r.score,
          content,
          metadata: {
            collection: r.payload?.collection as string || '',
            mongoId: r.payload?.mongoId as string || '',
            role: r.payload?.role as 'artist' | 'buyer' | 'common' || 'common',
            chunkIndex: r.payload?.chunkIndex as number || 0,
            totalChunks: r.payload?.totalChunks as number || 1,
            syncedAt: r.payload?.syncedAt as string || '',
          },
        });
      }
    }

    // Sort by score
    mergedResults.sort((a, b) => b.score - a.score);

    // Rerank using LLM
    let finalResults = mergedResults.slice(0, limit);
    if (rerank && finalResults.length > 3) {
      try {
        const rerankPrompt = PromptTemplate.fromTemplate(`
Given the query: "{query}"

Rank these search results by relevance (1=most relevant).
Return only the numbers in order, comma-separated.

Results:
{results}

Ranking (e.g., "3,1,2,4"):
`);
        
        const resultsText = finalResults
          .map((r, i) => `${i + 1}. ${r.content.slice(0, 200)}`)
          .join('\n');
        
        const rerankChain = RunnableSequence.from([
          rerankPrompt,
          llm,
          new StringOutputParser(),
        ]);
        
        const ranking = await rerankChain.invoke({ query, results: resultsText });
        const order = ranking.split(',').map(s => parseInt(s.trim()) - 1).filter(n => !isNaN(n));
        
        if (order.length === finalResults.length) {
          finalResults = order.map(i => finalResults[i]).filter(Boolean);
        }
      } catch (e) {
        console.log('Reranking failed, using original order');
      }
    }

    // Build context string for PromptTemplate
    const context = finalResults
      .map((r, i) => `[Source ${i + 1}] (${r.metadata.collection})\n${r.content}`)
      .join('\n\n---\n\n');

    return {
      results: finalResults,
      context,
      totalFound: finalResults.length,
      processingTime: Date.now() - startTime,
    };
  },

  // ========== RAG CHAIN: Full Question-Answering (Optimized for Accuracy) ==========
  // Flow: Query → Embedding → Qdrant → Context → PromptTemplate → LLM → Answer
  askWithRAG: async (
    question: string,
    role: 'artist' | 'buyer',
    options?: {
      limit?: number;
      expandQuery?: boolean;
      rerank?: boolean;
    }
  ): Promise<RAGResponse> => {
    const startTime = Date.now();
    const { limit = 4, expandQuery = false, rerank = false } = options || {}; // ✅ Increased to 4 for better accuracy

    // Step 1: Retrieve relevant chunks from Qdrant
    const searchResults = await qdrantService.advancedSearch({
      query: question,
      role,
      limit,
      expandQuery,
      rerank,
    });

    if (searchResults.results.length === 0) {
      return {
        answer: "I don't have specific information about that in my knowledge base.",
        sources: [],
        context: '',
        processingTime: Date.now() - startTime,
      };
    }

    // Step 2: Build context from retrieved chunks
    const context = searchResults.context;

    // Step 3: Create RAG chain with PromptTemplate → LLM → Answer
    const ragChain = RunnableSequence.from([
      RAG_PROMPT_TEMPLATE,
      llm,
      new StringOutputParser(),
    ]);

    // Step 4: Generate answer using LangChain
    const answer = await ragChain.invoke({
      context,
      role,
      question,
    });

    return {
      answer,
      sources: searchResults.results,
      context,
      processingTime: Date.now() - startTime,
    };
  },

  // ========== SIMPLE RAG CONTEXT (for controller) - Optimized for Accuracy ==========
  getRAGContext: async (
    query: string,
    role: 'artist' | 'buyer',
    options?: { maxTokens?: number; minScore?: number }
  ): Promise<string> => {
    if (!qdrantClient) return ''; // Return empty context if Qdrant not configured
    
    const { maxTokens = 1500, minScore = 0.50 } = options || {}; // Lowered from 0.60 for better coverage

    try {
      const results = await qdrantService.search(query, role, 4); // ✅ Increased to 4 for better context
      if (!results.length) return '';

      let context = '';
      let estimatedTokens = 0;

      // Sort by score descending for best results first
      const sortedResults = [...results].sort((a, b) => b.score - a.score);

      for (const result of sortedResults) {
        if (result.score < minScore) continue;

        const snippet = result.content.slice(0, 450); // ✅ Slightly increased for better context
        const tokens = Math.ceil(snippet.length / 4);

        if (estimatedTokens + tokens > maxTokens) break;

        context += `[${result.metadata.collection}] (Score: ${result.score.toFixed(2)}) ${snippet}\n\n`;
        estimatedTokens += tokens;
      }

      return context.trim();
    } catch {
      return '';
    }
  },

  // ========== CONVERSATIONAL RAG with Chat History (Optimized for Accuracy) ==========
  askWithConversationalRAG: async (
    question: string,
    role: 'artist' | 'buyer',
    chatHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [],
    options?: {
      limit?: number;
    }
  ): Promise<RAGResponse> => {
    const startTime = Date.now();
    const { limit = 4 } = options || {}; // ✅ Increased to 4 for better accuracy

    try {
      // Create vector store retriever
      const targetCollection = role === 'artist' ? ARTIST_COLLECTION : BUYER_COLLECTION;
      const vectorStore = await QdrantVectorStore.fromExistingCollection(embeddings, {
        url: QDRANT_URL,
        apiKey: QDRANT_API_KEY,
        collectionName: targetCollection,
      });

      const retriever = vectorStore.asRetriever({
        k: limit,
        searchType: 'similarity',
      });

      // Format chat history for context (reduced to last 4 messages for speed)
      const historyContext = chatHistory.slice(-4) // ✅ Reduced from 6 to 4
        .map(msg => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content.slice(0, 200)}`) // ✅ Limit message length
        .join('\n');

      // Create standalone question using LLM if there's history
      let standaloneQuestion = question;
      if (chatHistory.length > 0) {
        const questionPrompt = PromptTemplate.fromTemplate(`Given the following conversation history and a follow-up question,
rephrase the follow-up question to be a standalone question that can be understood without the conversation history.

Conversation History:
{history}

Follow-up Question: {question}

Standalone Question:`);

        const questionChain = RunnableSequence.from([
          questionPrompt,
          llm,
          new StringOutputParser(),
        ]);

        standaloneQuestion = await questionChain.invoke({
          history: historyContext,
          question,
        });
      }

      // Retrieve relevant documents
      const relevantDocs = await retriever.invoke(standaloneQuestion);

      if (relevantDocs.length === 0) {
        return {
          answer: "I don't have specific information about that in my knowledge base.",
          sources: [],
          context: '',
          processingTime: Date.now() - startTime,
        };
      }

      // Build context from retrieved documents
      const context = relevantDocs
        .map((doc: Document, i: number) => `[Source ${i + 1}]\n${doc.pageContent}`)
        .join('\n\n---\n\n');

      // Create conversational RAG prompt
      const conversationalPrompt = PromptTemplate.fromTemplate(`You are Luci, a friendly AI assistant for Lucid AI - a premium AI art marketplace.

PERSONALITY:
- Warm, helpful, and encouraging
- Brief responses (2-3 sentences MAX)
- Use 0-1 emoji per response
- Reference conversation naturally when relevant

CONVERSATION HISTORY:
{history}

CONTEXT:
{context}

USER ROLE: {role}
QUESTION: {question}

ARTIST PROFILE GUIDANCE:
For bio questions: "Your bio is about your artistic vision. Have a preferred medium, like stills, film, or animation? Or maybe some favorite tools or methods that are your go-to? Use this space to tell viewers what type of artist you are and what inspires you to create."

For vision questions: "Your vision is what makes you the magical unicorn that you are. It's your point of view, how you see the world, and the reason why you create."

UPLOAD ARTWORK GUIDANCE:
For "can't figure out how to upload": "I've got you. Here are some quick steps to get you started:"

For "how to tag images": "We gave a lot of options, I get it. I'll show you how to get started."

For "what are projects for": "I'm a sucker for organization. Projects let you group artwork. This can literally be work from the same project or work that fits under a particular theme. For instance, say you have a few images that all have plants in them but you created them individually. You can create a project called Plants that keeps your foliage-inspired art in one folder, making it easy for you and potential buyers to find it."

For "upload limit": "The only limit is how much storage is included in your plan."

CRITICAL RULES:
1. Keep responses SHORT - 2-3 sentences maximum
2. Be direct and clear, avoid flowery language
3. Use exact wording from guidance above when applicable
4. Reference conversation history only if directly relevant
5. NO long explanations or examples unless specifically asked

Provide your brief, helpful response:`);

      // Create answer chain
      const answerChain = RunnableSequence.from([
        conversationalPrompt,
        llm,
        new StringOutputParser(),
      ]);

      // Generate answer
      const answer = await answerChain.invoke({
        history: historyContext,
        context,
        role,
        question,
      });

      // Convert documents to SearchResult format
      const sources: SearchResult[] = relevantDocs.map((doc: any) => ({
        score: 0.9,
        content: doc.pageContent || '',
        metadata: {
          collection: doc.metadata?.collection || '',
          mongoId: doc.metadata?.mongoId || '',
          role: doc.metadata?.role || 'common',
          chunkIndex: doc.metadata?.chunkIndex || 0,
          totalChunks: doc.metadata?.totalChunks || 1,
          syncedAt: doc.metadata?.syncedAt || '',
        },
      }));

      return {
        answer,
        sources,
        context,
        processingTime: Date.now() - startTime,
      };
    } catch (error) {
      console.error('[Conversational RAG Error]', error);
      return {
        answer: "I'm having trouble processing that right now. Could you try rephrasing?",
        sources: [],
        context: '',
        processingTime: Date.now() - startTime,
      };
    }
  },

  // ========== UTILITY FUNCTIONS ==========

  // Clear embedding cache (useful for memory management)
  clearEmbeddingCache: () => {
    embeddingCache.clear();
    console.log('✅ Embedding cache cleared');
    return { success: true, message: 'Cache cleared' };
  },

  // Get cache stats
  getCacheStats: () => {
    return {
      size: embeddingCache.size,
      maxSize: CACHE_MAX_SIZE,
      ttlMinutes: CACHE_TTL_MS / 60000,
      hitRate: embeddingCache.size > 0 ? 'Active' : 'Empty',
    };
  },

  // ========== HEALTH CHECK & SYNC VERIFICATION ==========
  /**
   * Verify Qdrant connection and check if collections have data
   * Call this on app startup to ensure RAG is ready
   */
  verifyConnection: async (): Promise<{
    connected: boolean;
    collections: { name: string; pointsCount: number; synced: boolean }[];
    needsSync: boolean;
    error?: string;
  }> => {
    if (!qdrantClient) {
      return {
        connected: false,
        collections: [],
        needsSync: false,
        error: 'Qdrant not configured (QDRANT_URL or QDRANT_API_KEY missing)',
      };
    }
    try {
      // Test connection by getting collections
      const collectionsResponse = await qdrantClient.getCollections();
      const existingNames = collectionsResponse.collections.map(c => c.name);

      const collectionStatus: { name: string; pointsCount: number; synced: boolean }[] = [];
      let needsSync = false;

      // Check each required collection
      for (const collName of [ARTIST_COLLECTION, BUYER_COLLECTION, CATEGORY_COLLECTION]) {
        if (!existingNames.includes(collName)) {
          collectionStatus.push({ name: collName, pointsCount: 0, synced: false });
          needsSync = true;
        } else {
          try {
            const info = await qdrantClient.getCollection(collName);
            const pointsCount = info.points_count || 0;
            const synced = pointsCount > 0;
            collectionStatus.push({ name: collName, pointsCount, synced });
            if (!synced) needsSync = true;
          } catch {
            collectionStatus.push({ name: collName, pointsCount: 0, synced: false });
            needsSync = true;
          }
        }
      }

      console.log('[Qdrant] Connection verified:');
      collectionStatus.forEach(c => {
        const status = c.synced ? '✅' : '⚠️';
        console.log(`  ${status} ${c.name}: ${c.pointsCount} points`);
      });

      if (needsSync) {
        console.log('[Qdrant] ⚠️ Some collections need syncing. Run /api/luci/qdrant/sync to populate data.');
      }

      return {
        connected: true,
        collections: collectionStatus,
        needsSync,
      };
    } catch (error: any) {
      console.error('[Qdrant] ❌ Connection failed:', error.message);
      return {
        connected: false,
        collections: [],
        needsSync: true,
        error: error.message,
      };
    }
  },

  /**
   * Initialize Qdrant on startup - creates collections if needed and verifies sync status
   */
  initializeOnStartup: async (): Promise<void> => {
    if (!qdrantClient) {
      console.log('[Qdrant] Skipping startup initialization - not configured');
      return;
    }
    try {
      console.log('[Qdrant] Initializing on startup...');
      
      // Initialize collections (creates if not exist)
      await qdrantService.initializeCollections();
      
      // Verify connection and sync status
      const status = await qdrantService.verifyConnection();
      
      if (!status.connected) {
        console.error('[Qdrant] ❌ Failed to connect to Qdrant. RAG features will be disabled.');
        return;
      }

      // Auto-sync categories if empty (they're small and essential for image uploads)
      const categoryCollection = status.collections.find(c => c.name === CATEGORY_COLLECTION);
      if (categoryCollection && !categoryCollection.synced) {
        console.log('[Qdrant] Auto-syncing category options...');
        try {
          await qdrantService.syncCategoryOptionsToQdrant();
          console.log('[Qdrant] ✅ Category options synced automatically');
        } catch (e: any) {
          console.warn('[Qdrant] ⚠️ Could not auto-sync categories:', e.message);
        }
      }

      console.log('[Qdrant] ✅ Initialization complete');
    } catch (error: any) {
      console.error('[Qdrant] ❌ Initialization error:', error.message);
      if (error.message?.includes('fetch failed') || (error as any).code === 'ENOTFOUND') {
        console.warn('[Qdrant] 💡 Tip: Check your QDRANT_URL in backend/.env. It might be incorrect or unreachable.');
      }
    }
  },

  // Fix existing collections with wrong vector size
  recreateCollectionsWithCorrectDimensions: async () => {
    if (!qdrantClient) {
      return { success: false, message: 'Qdrant not configured' };
    }
    try {
      console.log('🔧 Recreating collections with correct vector dimensions...');

      // Delete and recreate artist collection
      try {
        await qdrantClient.deleteCollection(ARTIST_COLLECTION);
        console.log(`🗑️ Deleted old ${ARTIST_COLLECTION}`);
      } catch (e) {
        console.log(`⚠️ ${ARTIST_COLLECTION} didn't exist or couldn't be deleted`);
      }

      // Delete and recreate buyer collection
      try {
        await qdrantClient.deleteCollection(BUYER_COLLECTION);
        console.log(`🗑️ Deleted old ${BUYER_COLLECTION}`);
      } catch (e) {
        console.log(`⚠️ ${BUYER_COLLECTION} didn't exist or couldn't be deleted`);
      }

      // Recreate with correct dimensions
      await qdrantService.initializeCollections();

      console.log('✅ Collections recreated successfully with 1536 dimensions');
      return { success: true, message: 'Collections recreated with correct dimensions' };
    } catch (error) {
      console.error('❌ Error recreating collections:', error);
      throw error;
    }
  },

  getCollections: async () => {
    if (!qdrantClient) return [];
    const result = await qdrantClient.getCollections();
    return result.collections;
  },

  getCollectionInfo: async (role: 'artist' | 'buyer') => {
    if (!qdrantClient) return null;
    const targetCollection = role === 'artist' ? ARTIST_COLLECTION : BUYER_COLLECTION;
    return await qdrantClient.getCollection(targetCollection);
  },

  clearCollection: async (role: 'artist' | 'buyer') => {
    if (!qdrantClient) return { success: false, message: 'Qdrant not configured' };
    const targetCollection = role === 'artist' ? ARTIST_COLLECTION : BUYER_COLLECTION;
    await qdrantClient.delete(targetCollection, {
      filter: { must: [{ key: 'role', match: { value: role } }] },
    });
    return { success: true, message: `Cleared ${targetCollection}` };
  },

  deleteCollection: async (role: 'artist' | 'buyer') => {
    if (!qdrantClient) return { success: false, message: 'Qdrant not configured' };
    const targetCollection = role === 'artist' ? ARTIST_COLLECTION : BUYER_COLLECTION;
    await qdrantClient.deleteCollection(targetCollection);
    return { success: true, message: `Deleted ${targetCollection}` };
  },

  // ========== CATEGORY OPTIONS SYNC & SEARCH ==========

  /**
   * Sync categoryOptions collection from MongoDB to Qdrant
   * Data format: { id: "automotive", label: "Automotive" }
   */
  syncCategoryOptionsToQdrant: async () => {
    if (!qdrantClient) {
      return { success: false, message: 'Qdrant not configured', count: 0 };
    }
    const startTime = Date.now();
    const db = mongoose.connection.db;
    if (!db) throw new Error('Database not connected');

    try {
      // Get categoryOptions from MongoDB
      const categoryOptions = await db.collection('categoryOptions').find({}).toArray();
      
      if (categoryOptions.length === 0) {
        return { success: false, message: 'No categoryOptions found in MongoDB', count: 0 };
      }

      console.log(`🔄 Syncing ${categoryOptions.length} categories to Qdrant...`);

      let synced = 0;
      for (const category of categoryOptions) {
        // Create rich text for embedding
        const categoryText = `Category: ${category.label}\nCategory ID: ${category.id}\nThis category represents ${category.label.toLowerCase()} related images, artworks, and content. Images in the ${category.label} category typically include ${category.label.toLowerCase()} themes, styles, and subjects.`;

        // Generate embedding
        const vector = await qdrantService.generateEmbedding(categoryText);

        // Store in Qdrant
        await qdrantClient.upsert(CATEGORY_COLLECTION, {
          wait: true,
          points: [{
            id: randomUUID(),
            vector,
            payload: {
              categoryId: category.id,
              label: category.label,
              content: categoryText,
              mongoId: category._id?.toString(),
              syncedAt: new Date().toISOString(),
            },
          }],
        });

        synced++;
        console.log(`  ✅ Synced category: ${category.label}`);
      }

      return {
        success: true,
        message: `Synced ${synced} categories to Qdrant`,
        count: synced,
        processingTime: Date.now() - startTime,
      };
    } catch (error: any) {
      console.error('❌ Category sync error:', error);
      throw error;
    }
  },

  /**
   * Search for best matching category based on image description
   */
  searchCategoryByDescription: async (imageDescription: string, limit: number = 10): Promise<{
    categories: Array<{
      categoryId: string;
      label: string;
      score: number;
    }>;
    bestMatch: {
      categoryId: string;
      label: string;
      score: number;
    } | null;
  }> => {
    if (!qdrantClient) {
      return { categories: [], bestMatch: null };
    }
    try {
      console.log(`[Category Search] Searching for description: ${imageDescription.substring(0, 100)}...`);
      
      // Check if category collection has data, if not, auto-sync
      try {
        const collectionInfo = await qdrantClient!.getCollection(CATEGORY_COLLECTION);
        if (collectionInfo.points_count === 0) {
          console.log(`[Category Search] Category collection is empty, auto-syncing...`);
          await qdrantService.syncCategoryOptionsToQdrant();
        }
      } catch (e) {
        console.log(`[Category Search] Creating category collection and syncing...`);
        await qdrantService.initializeCollections();
        await qdrantService.syncCategoryOptionsToQdrant();
      }

      // Generate embedding for image description
      const queryVector = await qdrantService.generateEmbedding(imageDescription);
      console.log(`[Category Search] Generated embedding vector, length: ${queryVector.length}`);

      // Search in category collection - NO score_threshold to get all matches
      const results = await qdrantClient.search(CATEGORY_COLLECTION, {
        vector: queryVector,
        limit: limit,
        with_payload: true,
        // Removed score_threshold to get all potential matches
      });

      console.log(`[Category Search] Found ${results.length} results from Qdrant`);
      
      const categories = results.map(r => {
        const cat = {
          categoryId: r.payload?.categoryId as string || r.payload?.id as string || '',
          label: r.payload?.label as string || '',
          score: r.score,
        };
        console.log(`[Category Search] Category: ${cat.label} (${cat.categoryId}) - Score: ${(cat.score * 100).toFixed(1)}%`);
        return cat;
      });

      // Sort by score descending
      categories.sort((a, b) => b.score - a.score);

      return {
        categories,
        bestMatch: categories.length > 0 ? categories[0] : null,
      };
    } catch (error) {
      console.error('[Category Search Error]', error);
      return { categories: [], bestMatch: null };
    }
  },

  /**
   * Get all categories from Qdrant
   */
  getAllCategories: async (): Promise<Array<{ categoryId: string; label: string }>> => {
    try {
      const db = mongoose.connection.db;
      if (!db) return [];

      const categories = await db.collection('categoryOptions').find({}).toArray();
      return categories.map(c => ({
        categoryId: c.id,
        label: c.label,
      }));
    } catch (error) {
      console.error('[Get Categories Error]', error);
      return [];
    }
  },

  /**
   * Recreate category collection
   */
  recreateCategoryCollection: async () => {
    if (!qdrantClient) {
      return { success: false, message: 'Qdrant not configured' };
    }
    try {
      // Delete existing
      try {
        await qdrantClient.deleteCollection(CATEGORY_COLLECTION);
        console.log(`🗑️ Deleted old ${CATEGORY_COLLECTION}`);
      } catch (e) {
        console.log(`⚠️ ${CATEGORY_COLLECTION} didn't exist or couldn't be deleted`);
      }

      // Create new
      await qdrantClient.createCollection(CATEGORY_COLLECTION, {
        vectors: { size: VECTOR_SIZE, distance: 'Cosine' },
      });

      // Create index
      await qdrantClient.createPayloadIndex(CATEGORY_COLLECTION, {
        field_name: 'categoryId',
        field_schema: 'keyword',
      });

      console.log(`✅ Recreated ${CATEGORY_COLLECTION}`);
      return { success: true, message: 'Category collection recreated' };
    } catch (error) {
      console.error('❌ Error recreating category collection:', error);
      throw error;
    }
  },
};

export default qdrantService;
