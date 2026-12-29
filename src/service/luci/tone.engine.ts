import OpenAI from 'openai';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// ============================================================================
// TONE & PERSONALITY ENGINE - Emotion Detection + Style Adaptation
// ============================================================================

type EmotionType = 'excited' | 'calm' | 'helpful' | 'witty' | 'empathetic' | 'professional';
type InteractionStyle = 'professional' | 'casual' | 'friendly' | 'sassy';

interface ToneConfig {
  emotion: EmotionType;
  style: InteractionStyle;
  sassLevel: number; // 0-10
  warmth: number; // 0-10
  formality: number; // 0-10
}


interface EmotionDetectionResult {
  detectedEmotion: 'positive' | 'negative' | 'neutral' | 'curious' | 'frustrated';
  confidence: number;
  suggestedTone: EmotionType;
}

export const ToneEngine = {
  /**
   * Detect emotion from user message
   */
  async detectEmotion(message: string): Promise<EmotionDetectionResult> {
    const lower = message.toLowerCase();

    // Rule-based quick detection
    const positiveKeywords = ['thanks', 'great', 'awesome', 'love', 'perfect', 'amazing', 'excellent', 'good'];
    const negativeKeywords = ['bad', 'wrong', 'error', 'problem', 'issue', 'broken', 'not working', 'frustrated'];
    const curiousKeywords = ['how', 'what', 'why', 'when', 'where', 'can you', 'tell me'];

    const positiveCount = positiveKeywords.filter(k => lower.includes(k)).length;
    const negativeCount = negativeKeywords.filter(k => lower.includes(k)).length;
    const curiousCount = curiousKeywords.filter(k => lower.includes(k)).length;

    if (positiveCount > negativeCount && positiveCount > 0) {
      return {
        detectedEmotion: 'positive',
        confidence: 0.8,
        suggestedTone: 'excited'
      };
    }

    if (negativeCount > 0) {
      return {
        detectedEmotion: 'frustrated',
        confidence: 0.8,
        suggestedTone: 'empathetic'
      };
    }

    if (curiousCount > 1) {
      return {
        detectedEmotion: 'curious',
        confidence: 0.7,
        suggestedTone: 'helpful'
      };
    }

    return {
      detectedEmotion: 'neutral',
      confidence: 0.6,
      suggestedTone: 'calm'
    };
  },

  /**
   * Generate tone configuration based on context
   * @param userSassinessLevel - User's preferred sassiness level ('minimal' | 'general' | 'max')
   */
  generateToneConfig(
    userEmotion: EmotionDetectionResult,
    userPreference: InteractionStyle,
    isNewUser: boolean,
    interactionCount: number,
    userSassinessLevel?: 'minimal' | 'general' | 'max'
  ): ToneConfig {
    // Base configuration
    let emotion: EmotionType = userEmotion.suggestedTone;
    let warmth = 7;
    let formality = 4;

    // ========== SASSINESS LEVEL FROM USER PREFERENCES ==========
    // Convert user's sassiness level preference to numeric value
    let sassLevel: number;
    if (userSassinessLevel) {
      switch (userSassinessLevel) {
        case 'minimal':
          sassLevel = 2;
          warmth = 6;
          formality = 7;
          break;
        case 'general':
          sassLevel = 5;
          warmth = 8;
          formality = 4;
          break;
        case 'max':
          sassLevel = 9;
          warmth = 9;
          formality = 2;
          break;
        default:
          sassLevel = 5;
      }
    } else {
      // Fallback to old logic if no sassiness level provided
      sassLevel = 3;

      // Adjust for user preference (legacy)
      switch (userPreference) {
        case 'professional':
          sassLevel = 1;
          warmth = 5;
          formality = 8;
          break;
        case 'casual':
          sassLevel = 5;
          warmth = 8;
          formality = 2;
          break;
        case 'friendly':
          sassLevel = 3;
          warmth = 9;
          formality = 3;
          break;
        case 'sassy':
          sassLevel = 8;
          warmth = 7;
          formality = 2;
          break;
      }
    }

    // Adjust for new users (slightly less sass, more warmth) - but respect user preference
    if ((isNewUser || interactionCount < 3) && !userSassinessLevel) {
      sassLevel = Math.max(1, sassLevel - 2);
      warmth = Math.min(10, warmth + 2);
      emotion = 'helpful';
    }

    // Adjust based on detected emotion
    if (userEmotion.detectedEmotion === 'frustrated') {
      // When user is frustrated, reduce sass regardless of preference
      sassLevel = Math.max(0, sassLevel - 3);
      warmth = 10;
      emotion = 'empathetic';
      formality = 6;
    }

    if (userEmotion.detectedEmotion === 'positive') {
      sassLevel = Math.min(10, sassLevel + 1);
      emotion = 'excited';
    }

    return {
      emotion,
      style: userPreference,
      sassLevel,
      warmth,
      formality
    };
  },

  /**
   * Apply tone to response
   */
  async applyTone(
    originalResponse: string,
    toneConfig: ToneConfig,
    context?: string
  ): Promise<string> {
    try {
      const toneInstructions = this.buildToneInstructions(toneConfig);

      const completion = await openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
          {
            role: 'system',
            content: `You are Luci ✨, an AI assistant. Rewrite the following response with this tone:
${toneInstructions}

IMPORTANT:
- Keep all factual information intact
- Only adjust the tone, style, and emotional delivery
- Don't add or remove key information
- Use emojis sparingly and tastefully (${toneConfig.warmth > 7 ? '2-3 emojis' : '0-1 emoji'})
${context ? `\nContext: ${context}` : ''}`
          },
          {
            role: 'user',
            content: `Original response:\n\n${originalResponse}\n\nRewrite this with the specified tone while keeping all information.`
          }
        ],
        temperature: 0.7,
        max_tokens: 600
      });

      return completion.choices[0].message.content || originalResponse;
    } catch (error) {
      console.error('[Tone Application Error]', error);
      return originalResponse;
    }
  },

  /**
   * Build tone instructions for LLM
   */
  buildToneInstructions(config: ToneConfig): string {
    let instructions = '';

    // Emotion
    switch (config.emotion) {
      case 'excited':
        instructions += '- Show enthusiasm and energy\n';
        break;
      case 'calm':
        instructions += '- Be calm, measured, and reassuring\n';
        break;
      case 'helpful':
        instructions += '- Be supportive and solution-oriented\n';
        break;
      case 'witty':
        instructions += '- Add clever wordplay and humor\n';
        break;
      case 'empathetic':
        instructions += '- Show understanding and compassion\n';
        break;
      case 'professional':
        instructions += '- Be polished and business-like\n';
        break;
    }

    // Sass level
    if (config.sassLevel >= 7) {
      instructions += '- Add playful sass and witty remarks\n';
    } else if (config.sassLevel >= 4) {
      instructions += '- Include subtle wit and clever phrasing\n';
    } else {
      instructions += '- Keep tone straightforward without sass\n';
    }

    // Warmth
    if (config.warmth >= 8) {
      instructions += '- Be very warm, friendly, and welcoming\n';
    } else if (config.warmth >= 5) {
      instructions += '- Be friendly and approachable\n';
    } else {
      instructions += '- Be neutral and factual\n';
    }

    // Formality
    if (config.formality >= 7) {
      instructions += '- Use formal language and proper grammar\n';
    } else if (config.formality >= 4) {
      instructions += '- Use conversational but polished language\n';
    } else {
      instructions += '- Use casual, relaxed language\n';
    }

    return instructions;
  },

  /**
   * Safety guardrail - filter inappropriate content
   */
  async applySafetyGuardrail(response: string): Promise<{
    safe: boolean;
    filteredResponse?: string;
    issues?: string[];
  }> {
    const issues: string[] = [];

    // Check for sensitive topics
    const sensitivePatterns = [
      /password|secret|api[_-]?key|token/i,
      /political|religion|racist|sexist/i,
      /(credit|debit)[_-]?card|ssn|social security/i
    ];

    const hasSensitiveContent = sensitivePatterns.some(pattern => pattern.test(response));

    if (hasSensitiveContent) {
      issues.push('Potentially sensitive content detected');
    }

    // Check for excessive sass (if needed)
    const excessiveSassPatterns = [
      /obviously|duh|really\?|seriously\?/gi
    ];

    const sassMatches = response.match(new RegExp(excessiveSassPatterns.map(p => p.source).join('|'), 'gi'));
    if (sassMatches && sassMatches.length > 2) {
      issues.push('Excessive sass detected');
    }

    // If issues found, create safe version
    if (issues.length > 0) {
      let filteredResponse = response;

      // Remove sensitive patterns
      sensitivePatterns.forEach(pattern => {
        filteredResponse = filteredResponse.replace(pattern, '[REDACTED]');
      });

      return {
        safe: false,
        filteredResponse,
        issues
      };
    }

    return {
      safe: true,
      filteredResponse: response
    };
  },

  /**
   * Get personality templates for different scenarios
   */
  getPersonalityTemplate(scenario: string): string {
    const templates: Record<string, string> = {
      greeting: "Hey there! 👋 I'm Luci, your AI art companion. Ready to explore some amazing artworks?",
      farewell: "Great chatting with you! Come back soon for more art discoveries! ✨",
      error: "Oops! Something went wonky on my end. Let me try that again! 🔧",
      success: "Perfect! That worked beautifully! 🎨",
      thinking: "Hmm, let me think about that for a moment... 🤔",
      recommendation: "Based on what I know about you, I think you'll love this! 💫"
    };

    return templates[scenario] || '';
  }
};

export default ToneEngine;
