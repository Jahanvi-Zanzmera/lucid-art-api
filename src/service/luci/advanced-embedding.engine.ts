import { OpenAIEmbeddings } from '@langchain/openai';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { Document } from '@langchain/core/documents';

// ============================================================================
// ADVANCED EMBEDDING ENGINE - High Accuracy Document Processing
// ============================================================================

// Standardized to match qdrant.service.ts (1536 dimensions)
// Using text-embedding-3-small for consistency across all RAG components
const embeddings = new OpenAIEmbeddings({
  openAIApiKey: process.env.OPENAI_API_KEY,
  modelName: 'text-embedding-3-small', // Standardized with qdrant.service.ts
  dimensions: 1536, // Must match Qdrant collection vector size
});


// Smaller, smarter chunking for better context
const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 800, // Smaller chunks = better precision
  chunkOverlap: 150, // More overlap = better context retention
  separators: ['\n\n', '\n', '. ', '! ', '? ', ', ', ' ', ''],
});

interface ProcessedDocument {
  content: string;
  metadata: Record<string, any>;
  embedding?: number[];
}

export const AdvancedEmbeddingEngine = {
  /**
   * Smart data preprocessing for maximum accuracy
   */
  preprocessData(data: any, collectionName: string): string {
    let processedText = `[Collection: ${collectionName}]\n\n`;

    // Collection-specific smart processing
    switch (collectionName) {
      case 'artworks':
        processedText += this.preprocessArtwork(data);
        break;
      case 'users':
        processedText += this.preprocessUser(data);
        break;
      case 'projects':
        processedText += this.preprocessProject(data);
        break;
      case 'licenses':
        processedText += this.preprocessLicense(data);
        break;
      case 'carts':
        processedText += this.preprocessCart(data);
        break;
      case 'payments':
        processedText += this.preprocessPayment(data);
        break;
      case 'notifications':
        processedText += this.preprocessNotification(data);
        break;
      case 'categoryOptions':
        processedText += this.preprocessCategoryOption(data);
        break;
      default:
        processedText += this.preprocessGeneric(data);
    }

    return processedText;
  },

  /**
   * Artwork-specific preprocessing (most important for search)
   */
  preprocessArtwork(artwork: any): string {
    let text = '';

    // Title (most important - weight it)
    if (artwork.title) {
      text += `TITLE: ${artwork.title}\n`;
      text += `Title Keywords: ${artwork.title}\n`; // Duplicate for emphasis
    }

    // Description
    if (artwork.description) {
      text += `DESCRIPTION: ${artwork.description}\n`;
    }

    // Categories (searchable)
    if (artwork.categories?.length) {
      text += `CATEGORIES: ${artwork.categories.join(', ')}\n`;
      text += `Category Tags: ${artwork.categories.map((c: string) => `#${c}`).join(' ')}\n`;
    }

    // Tags (highly searchable)
    if (artwork.tags?.length) {
      text += `TAGS: ${artwork.tags.join(', ')}\n`;
      text += `Hashtags: ${artwork.tags.map((t: string) => `#${t}`).join(' ')}\n`;
    }

    // Style attributes
    if (artwork.style?.length) {
      text += `STYLE: ${artwork.style.join(', ')}\n`;
    }

    // Mood attributes
    if (artwork.mood?.length) {
      text += `MOOD: ${artwork.mood.join(', ')}\n`;
    }

    // Orientation
    if (artwork.orientation?.length) {
      text += `ORIENTATION: ${artwork.orientation.join(', ')}\n`;
    }

    // Subject model
    if (artwork.subjectModel?.length) {
      text += `SUBJECT: ${artwork.subjectModel.join(', ')}\n`;
    }

    // Tools used
    if (artwork.toolsUsed) {
      text += `TOOLS: ${artwork.toolsUsed}\n`;
    }

    // Technical metadata (for professional searches)
    if (artwork.assets?.length > 0) {
      const primaryAsset = artwork.assets[0];
      if (primaryAsset.width && primaryAsset.height) {
        text += `DIMENSIONS: ${primaryAsset.width}x${primaryAsset.height}\n`;
      }
      if (primaryAsset.technicalMetadata) {
        const meta = primaryAsset.technicalMetadata;
        if (meta.colorSpace) text += `COLOR_SPACE: ${meta.colorSpace}\n`;
        if (meta.format) text += `FORMAT: ${meta.format}\n`;
      }
    }

    // Status and metadata
    text += `STATUS: ${artwork.status || 'unknown'}\n`;
    text += `VIEWS: ${artwork.viewsCount || 0}\n`;
    text += `SAVES: ${artwork.savesCount || 0}\n`;

    // Artist ID for filtering
    text += `ARTIST_ID: ${artwork.artistId}\n`;

    // Create searchable summary
    text += `\nSEARCH_SUMMARY: A ${artwork.style?.join(' ')} style artwork titled "${artwork.title}"`;
    if (artwork.categories?.length) {
      text += ` in ${artwork.categories.join(' and ')} category`;
    }
    if (artwork.mood?.length) {
      text += ` with ${artwork.mood.join(' and ')} mood`;
    }
    text += '.\n';

    return text;
  },

  /**
   * User profile preprocessing
   */
  preprocessUser(user: any): string {
    let text = '';

    text += `USER_PROFILE\n`;
    text += `USERNAME: ${user.username}\n`;
    text += `ROLE: ${user.role}\n`;

    if (user.fullName) text += `NAME: ${user.fullName}\n`;
    if (user.bio) text += `BIO: ${user.bio}\n`;
    if (user.location) text += `LOCATION: ${user.location}\n`;

    if (user.socialLinks) {
      text += `SOCIAL_LINKS: `;
      if (user.socialLinks.website) text += `Website: ${user.socialLinks.website} `;
      if (user.socialLinks.instagram) text += `Instagram: @${user.socialLinks.instagram} `;
      if (user.socialLinks.twitter) text += `Twitter: @${user.socialLinks.twitter} `;
      text += '\n';
    }

    text += `STATUS: ${user.status}\n`;
    text += `VERIFIED: ${user.isVerified ? 'Yes' : 'No'}\n`;

    return text;
  },

  /**
   * Project preprocessing
   */
  preprocessProject(project: any): string {
    let text = '';

    text += `PROJECT\n`;
    text += `TITLE: ${project.title}\n`;

    if (project.description) text += `DESCRIPTION: ${project.description}\n`;

    if (project.categories?.length) {
      text += `CATEGORIES: ${project.categories.join(', ')}\n`;
    }

    if (project.tags?.length) {
      text += `TAGS: ${project.tags.join(', ')}\n`;
    }

    text += `STATUS: ${project.status}\n`;
    text += `ARTWORKS_COUNT: ${project.artworkIds?.length || 0}\n`;
    text += `VIEWS: ${project.viewsCount || 0}\n`;

    return text;
  },

  /**
   * License preprocessing
   */
  preprocessLicense(license: any): string {
    let text = '';

    text += `LICENSE\n`;
    text += `NAME: ${license.name}\n`;
    text += `TYPE: ${license.type}\n`;

    if (license.description) text += `DESCRIPTION: ${license.description}\n`;
    if (license.price) text += `PRICE: $${license.price} ${license.currency || 'USD'}\n`;

    if (license.terms?.length) {
      text += `TERMS: ${license.terms.join('; ')}\n`;
    }

    if (license.allowedUses?.length) {
      text += `ALLOWED_USES: ${license.allowedUses.join(', ')}\n`;
    }

    return text;
  },

  /**
   * Cart preprocessing
   */
  preprocessCart(cart: any): string {
    let text = '';

    text += `SHOPPING_CART\n`;
    text += `ITEMS_COUNT: ${cart.items?.length || 0}\n`;
    text += `TOTAL: $${cart.total} ${cart.currency}\n`;

    if (cart.items?.length) {
      text += `ITEMS:\n`;
      cart.items.forEach((item: any, i: number) => {
        text += `${i + 1}. ${item.artworkTitle} - ${item.licenseName} ($${item.unitPrice})\n`;
      });
    }

    return text;
  },

  /**
   * Payment preprocessing
   */
  preprocessPayment(payment: any): string {
    let text = '';

    text += `PAYMENT_RECORD\n`;
    text += `TYPE: ${payment.type}\n`;
    text += `AMOUNT: $${payment.amount} ${payment.currency}\n`;
    text += `STATUS: ${payment.status}\n`;
    text += `PROVIDER: ${payment.provider}\n`;

    return text;
  },

  /**
   * Notification preprocessing
   */
  preprocessNotification(notification: any): string {
    let text = '';

    text += `NOTIFICATION\n`;
    text += `TYPE: ${notification.type}\n`;
    text += `MESSAGE: ${notification.message}\n`;
    text += `READ: ${notification.read ? 'Yes' : 'No'}\n`;

    return text;
  },

  /**
   * Category option preprocessing - for image category detection
   */
  preprocessCategoryOption(category: any): string {
    let text = '';

    text += `CATEGORY_OPTION\n`;
    text += `CATEGORY_ID: ${category.id}\n`;
    text += `LABEL: ${category.label}\n`;
    text += `CATEGORY_NAME: ${category.label}\n`;
    text += `\nCATEGORY_DESCRIPTION: This category represents ${category.label.toLowerCase()} related images, artworks, and content. Images in the ${category.label} category typically include ${category.label.toLowerCase()} themes, styles, and subjects.\n`;
    text += `\nSEARCH_KEYWORDS: ${category.label}, ${category.id}, ${category.label.toLowerCase()} art, ${category.label.toLowerCase()} images\n`;

    return text;
  },

  /**
   * Generic preprocessing fallback
   */
  preprocessGeneric(data: any): string {
    // Remove sensitive fields
    const sanitized = { ...data };
    delete sanitized._id;
    delete sanitized.__v;
    delete sanitized.password;
    delete sanitized.secretId;
    delete sanitized.refreshToken;

    return JSON.stringify(sanitized, null, 2);
  },

  /**
   * Generate embeddings with enhanced context
   */
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      const embedding = await embeddings.embedQuery(text);
      return embedding;
    } catch (error) {
      console.error('[Embedding Generation Error]', error);
      throw error;
    }
  },

  /**
   * Process document into chunks with embeddings
   */
  async processDocument(
    data: any,
    collectionName: string
  ): Promise<ProcessedDocument[]> {
    try {
      // Smart preprocessing
      const preprocessedText = this.preprocessData(data, collectionName);

      // Split into optimized chunks
      const chunks = await textSplitter.createDocuments(
        [preprocessedText],
        [{
          collection: collectionName,
          mongoId: data._id?.toString(),
          timestamp: new Date().toISOString()
        }]
      );

      // Generate embeddings for each chunk
      const processedDocs: ProcessedDocument[] = [];

      for (const chunk of chunks) {
        const embedding = await this.generateEmbedding(chunk.pageContent);

        processedDocs.push({
          content: chunk.pageContent,
          metadata: chunk.metadata as Record<string, any>,
          embedding
        });
      }

      return processedDocs;
    } catch (error) {
      console.error('[Document Processing Error]', error);
      throw error;
    }
  },

  /**
   * Batch process multiple documents (for performance)
   */
  async batchProcessDocuments(
    documents: any[],
    collectionName: string,
    batchSize: number = 10
  ): Promise<ProcessedDocument[]> {
    const allProcessed: ProcessedDocument[] = [];

    // Process in batches for better performance
    for (let i = 0; i < documents.length; i += batchSize) {
      const batch = documents.slice(i, i + batchSize);

      const batchPromises = batch.map(doc =>
        this.processDocument(doc, collectionName)
      );

      const batchResults = await Promise.all(batchPromises);
      allProcessed.push(...batchResults.flat());

      console.log(`[Batch Processing] Processed ${i + batch.length}/${documents.length} documents`);
    }

    return allProcessed;
  }
};

export default AdvancedEmbeddingEngine;
