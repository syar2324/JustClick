import { agentRegistry } from './AgentRegistry.js';

const KEYWORD_MAP = {
  'ai-suite-agent': ['openai', 'chatgpt', 'gpt', 'claude', 'anthropic', 'gemini', 'google ai', 'bard', 'compare models', 'best ai model', 'multi ai', 'ai suite', 'llm'],
  'social-agent': ['twitter', 'reddit', 'social media', 'trending', 'viral', 'post', 'tweet', 'thread', 'feed', 'hacker news', 'hn', 'hackernews', 'community', 'discussion'],
  'shopping-agent': ['buy', 'shop', 'product', 'price', 'amazon', 'flipkart', 'zepto', 'blinkit', 'bigbasket', 'instamart', 'deal', 'discount', 'offer', 'grocery', 'order online', 'cart', 'wishlist', 'compare prices', 'cheap', 'best price', 'purchase', 'delivery', 'under ₹', 'shopping list', 'add to cart'],
  'ott-agent': ['movie', 'movies', 'film', 'series', 'show', 'shows', 'watch', 'streaming', 'netflix', 'prime video', 'hotstar', 'jiocinema', 'sonyliv', 'zee5', 'ott', 'cinema', 'theatre', 'bookmyshow', 'ticket', 'book ticket', 'new release', 'now playing', 'coming soon', 'anime', 'bollywood', 'hollywood', 'web series', 'season', 'episode', 'trailer', 'recommend movie', 'what to watch'],
};

export class AgentRouter {
  route(message) {
    const lower = message.toLowerCase();
    const scores = {};

    for (const [agentId, keywords] of Object.entries(KEYWORD_MAP)) {
      let score = 0;
      for (const kw of keywords) {
        if (lower.includes(kw)) score += kw.split(' ').length;
      }
      if (score > 0) scores[agentId] = score;
    }

    if (Object.keys(scores).length === 0) return 'social-agent';

    const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
    return agentRegistry.has(best[0]) ? best[0] : 'social-agent';
  }
}

export const agentRouter = new AgentRouter();
