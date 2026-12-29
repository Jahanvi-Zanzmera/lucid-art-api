import { qdrantService } from "../../qdrant/qdrant.service";

export const RAGEngine = {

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
