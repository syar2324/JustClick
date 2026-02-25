import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DynamicTool } from '@langchain/core/tools';
import axios from 'axios';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

const RedditTool = new DynamicTool({
  name: 'search_reddit',
  description: 'Browse Reddit posts. Input: "subreddit:query" or a query.',
  func: async (input) => {
    try {
      let url;
      if (input.includes(':')) {
        const [sub, q] = input.split(':').map(s => s.trim());
        url = q
          ? `https://www.reddit.com/r/${sub}/search.json?q=${encodeURIComponent(q)}&limit=10&sort=hot`
          : `https://www.reddit.com/r/${sub}/hot.json?limit=10`;
      } else {
        url = `https://www.reddit.com/search.json?q=${encodeURIComponent(input)}&limit=10&sort=hot`;
      }
      const res = await axios.get(url, { headers: { 'User-Agent': 'AgentOS/1.0' }, timeout: 10000 });
      const posts = res.data.data?.children?.map(c => c.data) || [];
      if (!posts.length) return `No Reddit posts for: ${input}`;
      let result = `Reddit "${input}":\n\n`;
      posts.slice(0, 8).forEach((p, i) => {
        result += `${i + 1}. ${p.title} (r/${p.subreddit})\n`;
        result += `\u2B06\uFE0F ${p.score} | \uD83D\uDCAC ${p.num_comments}\n\n`;
      });
      return result;
    } catch (e) { return `Reddit error: ${e.message}`; }
  },
});

const HackerNewsSocialTool = new DynamicTool({
  name: 'get_trending_tech',
  description: 'Get trending HN discussions. Input: "ask", "show", "jobs", or "top"',
  func: async (type) => {
    try {
      const typeMap = { ask: 'askstories', show: 'showstories', jobs: 'jobstories', top: 'topstories' };
      const endpoint = typeMap[type?.toLowerCase()] || 'topstories';
      const res = await axios.get(`${config.apis.hackerNews}/${endpoint}.json`);
      const ids = res.data.slice(0, 8);
      const items = await Promise.all(
        ids.map(id => axios.get(`${config.apis.hackerNews}/item/${id}.json`).then(r => r.data))
      );
      let result = `HN ${type || 'Top'} Stories:\n\n`;
      items.forEach((item, i) => {
        result += `${i + 1}. ${item.title}\n`;
        result += `\u2B06\uFE0F ${item.score} | by ${item.by}`;
        if (item.url) result += `\n${item.url}`;
        result += '\n\n';
      });
      return result;
    } catch (e) { return `HN error: ${e.message}`; }
  },
});

class SocialAgent extends BaseAgent {
  constructor(deps) {
    super('social-agent', {
      model: config.ollama.defaultModel,
      maxIterations: 5,
      systemPrompt: 'You are a social media assistant. Summarize Reddit/HN discussions and trending content.',
    }, deps);
  }
  async initialize() { this.tools = [RedditTool, HackerNewsSocialTool]; }

  async process(message, context) {
    const isHN = /hacker news|hn|hackernews/i.test(message);
    let rawData = '';
    try {
      this.stream.emitToolCall(context.sessionId, this.id, isHN ? 'get_trending_tech' : 'search_reddit', { query: message });
      rawData = await (isHN ? HackerNewsSocialTool : RedditTool).func(
        message.replace(/reddit|hacker news|hn/gi, '').trim() || message
      );

      const blocks = rawData.split('\n\n').filter(Boolean);
      const cards = blocks.slice(0, 6).map((block, i) => {
        const lines = block.split('\n');
        const titleLine = (lines[0] || '').replace(/^\d+\.\s*/, '').trim();
        const metaLine = (lines[1] || '').trim();
        const urlLine = (lines[2] || '').trim();
        return {
          id: String(i),
          title: titleLine.slice(0, 80),
          subtitle: metaLine,
          description: null,
          tags: [isHN ? 'HN' : 'Reddit'],
          actions: [{
            label: isHN ? 'Hacker News' : 'Reddit',
            icon: 'ExternalLink',
            type: 'url',
            url: urlLine.startsWith('http') ? urlLine : (isHN ? 'https://news.ycombinator.com' : `https://www.reddit.com/search?q=${encodeURIComponent(message)}`),
            primary: true,
          }],
        };
      });

      if (cards.length > 0) {
        const p = UIPayloadBuilder.cards(cards, {
          title: isHN ? '\uD83D\uDCBB Hacker News' : '\uD83D\uDFE0 Reddit Discussions',
          layout: 'list',
        });
        this.emitUI(context.sessionId, p.type, p.data);
      }
    } catch (e) {
      console.error('[SocialAgent]', e.message);
    }

    const lm = this.getLanguageModel();
    const msgs = [
      new SystemMessage(`Social data:\n${rawData.slice(0, 800)}\n\nSummarize key discussions and trending topics in 3 sentences.`),
      new HumanMessage(message),
    ];
    let resp = '';
    try {
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { resp += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
    } catch (e) {
      resp = rawData;
      this.stream.emitToken(context.sessionId, this.id, rawData);
    }
    this.stream.emitDone(context.sessionId, this.id);
    return resp || rawData;
  }
}

agentRegistry.register('social-agent', SocialAgent, {
  name: 'EchoSphere',
  description: 'Real-time social chat rooms with emoji, GIFs, voice messages & AI-powered suggestions',
  category: CATEGORIES.COMMUNICATION,
  icon: 'Users',
  color: '#f43f5e',
  model: config.ollama.defaultModel,
  keywords: ['reddit', 'social media', 'trending', 'viral', 'post', 'thread', 'community', 'discussion', 'hacker news'],
  examples: ['Join a chat room', 'Send a voice message', 'React with emoji & GIFs'],
  tools: ['reddit', 'hackernews'],
  freeAPIs: ['Reddit (public JSON API)', 'Hacker News (free)'],
});
export { SocialAgent };
