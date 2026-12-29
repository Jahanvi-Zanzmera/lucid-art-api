import mongoose from "mongoose";
import { IntentResult, SessionData } from "./types";

const LISTABLE_COLLECTIONS = ["projects", "artworks", "licenses"];
const LISTABLE_FIELDS = {
  title: 1, name: 1, type: 1, description: 1, status: 1, categories: 1, artworkIds: 1, viewsCount: 1, price: 1, createdAt: 1
};

export const MongoDBQueryEngine = {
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
            query: `Error fetching cart`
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
            query: `Error fetching profile`
          };
        }
      }

      // Handle MY PROJECTS query - Get user's own projects
      if (entities.queryType === "my_projects" && session.userId) {
        try {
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
            query: `Error fetching your projects`
          };
        }
      }

      // Visitors choose the collection and status through their message, so both are checked here
      if (!LISTABLE_COLLECTIONS.includes(collectionName)) {
        return { success: false, data: [], count: 0, query: `${collectionName} cannot be listed` };
      }

      const filter: Record<string, unknown> = {};
      if (collectionName !== "licenses") {
        filter.status = typeof entities.status === "string" ? entities.status : "published";
        if (filter.status !== "published") {
          // Unpublished work is only visible to the artist who owns it
          if (!mongoose.isObjectIdOrHexString(session.userId)) {
            return { success: false, data: [], count: 0, query: "Sign in to see unpublished work" };
          }
          filter.artistId = new mongoose.Types.ObjectId(session.userId);
        }
      }

      // Execute query with limit
      const limit = Number(entities.limit) || 5;
      const results = await collection
        .find(filter, { projection: LISTABLE_FIELDS })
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
        query: `Error`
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
