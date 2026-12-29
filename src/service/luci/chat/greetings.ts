import { SessionData } from "./types";

export function getQuickGreetingResponse(message: string, session: SessionData): string | null {
  const lowerMessage = message.toLowerCase().trim();

  // Remove punctuation for better matching
  const cleanMessage = lowerMessage.replace(/[.,!?;:]/g, '').trim();

  // Action keywords that indicate NOT a simple greeting - check FIRST
  const actionKeywords = [
    'provide', 'provid', 'show', 'give', 'get', 'find', 'search',
    'link', 'links', 'url', 'browse', 'website',
    'artwork', 'art', 'image', 'images', 'photo', 'picture',
    'help', 'need', 'want', 'looking',
    'tell', 'explain', 'how', 'what', 'when', 'where', 'why', 'which',
    'category', 'categories', 'description',
    'seo', 'optimize', 'long', 'detailed',
    // Hindi keywords
    'do', 'de', 'dikha', 'dikhao', 'bhejo', 'chahiye', 'karo',
    'batao', 'bata', 'milega', 'kaha', 'kaise'
  ];

  // If message contains ANY action keyword, skip greeting detection
  const hasActionKeywords = actionKeywords.some(keyword => cleanMessage.includes(keyword));
  if (hasActionKeywords) {
    return null; // Not a greeting, use LLM for processing
  }

  // Simple greeting patterns - only match if NO action keywords present
  const greetingPatterns = [
    { patterns: ['hi', 'hello', 'hey', 'hii', 'hiii', 'helo'], responses: [
      "Hey there! 👋 I'm Luci, your art marketplace assistant. What can I help you with today?",
      "Hello! 🎨 I'm Luci. Ready to explore some amazing art or need help with something?",
      "Hi! ✨ Luci here! How can I assist you today?",
    ]},
    { patterns: ['good morning', 'morning', 'gud morning'], responses: [
      "Good morning! ☀️ Hope you're having a great day! How can I help you?",
      "Morning! 🌅 Ready to dive into some creative inspiration today?",
      "Good morning! 🎨 Let's make today artistically awesome!",
    ]},
    { patterns: ['good afternoon', 'afternoon', 'gud afternoon'], responses: [
      "Good afternoon! 🌤️ What can I help you with today?",
      "Afternoon! Hope your day is going well! How can I assist?",
    ]},
    { patterns: ['good evening', 'evening', 'gud evening'], responses: [
      "Good evening! 🌆 How can I help you tonight?",
      "Evening! 🎨 Ready to explore some art?",
    ]},
    { patterns: ['good night', 'goodnight', 'gn', 'gud night'], responses: [
      "Good night! 🌙 Sleep well and dream creatively! See you soon!",
      "Night night! ✨ Sweet dreams! Come back anytime!",
    ]},
    { patterns: ['how are you', 'how r u', 'how are u', 'hru', 'how you doing'], responses: [
      "I'm doing great, thanks for asking! 😊 How can I help you today?",
      "Fantastic! 🎨 Ready to help you with anything art-related! What do you need?",
      "I'm wonderful! Thanks! What brings you here today? 💡",
    ]},
    { patterns: ['thanks', 'thank you', 'thanku', 'thank u', 'ty'], responses: [
      "You're welcome! 😊 Anything else I can help with?",
      "Happy to help! 🎨 Let me know if you need anything else!",
      "No problem! ✨ I'm here whenever you need me!",
    ]},
    { patterns: ['bye', 'goodbye', 'see you', 'bye bye', 'byee'], responses: [
      "Goodbye! 👋 Come back anytime you need help!",
      "See you later! 🎨 Feel free to return whenever!",
      "Bye! ✨ Happy creating!",
    ]},
    { patterns: ['ok', 'okay', 'k', 'kk', 'cool'], responses: [
      "Great! 😊 Anything else you'd like to know?",
      "Awesome! 🎨 Let me know if you need more help!",
    ]},
  ];

  // Check if message matches any greeting pattern (only exact or very short)
  for (const greetingGroup of greetingPatterns) {
    for (const pattern of greetingGroup.patterns) {
      // Exact match only
      if (cleanMessage === pattern) {
        const randomIndex = Math.floor(Math.random() * greetingGroup.responses.length);
        return greetingGroup.responses[randomIndex];
      }

      // Very short variations like "hi there" (max 2-3 words, no complex content)
      if (cleanMessage.startsWith(pattern + ' ')) {
        const wordCount = cleanMessage.split(/\s+/).length;
        if (wordCount <= 2) {
          const randomIndex = Math.floor(Math.random() * greetingGroup.responses.length);
          return greetingGroup.responses[randomIndex];
        }
      }
    }
  }

  return null; // Not a simple greeting, use LLM
}
