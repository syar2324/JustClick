/**
 * Patch script: upgrades all remaining agents with process() overrides + UI emission
 * Run: node patch-agents.js
 */
import { writeFileSync } from 'fs';

const base = decodeURIComponent(new URL('./backend/src/agents/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));

// ─── Helper: common process() body template ──────────────────────────────────
const makeProcess = ({ toolVar, toolName, isAnime, cardBuilder, infoBuilder, formBuilder, actionBuilder, summaryPrompt }) => `
  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    let rawData = '';
    try {
      this.stream.emitToolCall(context.sessionId, '${toolName}', { query: message }, 'running');
      rawData = await ${toolVar}.func(message);
      ${cardBuilder || infoBuilder || actionBuilder || '// no UI'}
    } catch(e) { console.error('[${toolName}]', e.message); }
    ${formBuilder || ''}
    const systemMsg = new SystemMessage(\`${summaryPrompt}\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try {
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) { const t = chunk.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} }
    } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }`;

// ─── Agent file contents ──────────────────────────────────────────────────────

const files = {};

// ── JobAgent ──────────────────────────────────────────────────────────────────
files['JobAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { RemoteJobsTool, IndiaJobsTool, ResumeTipsTool } from '../tools/jobs/JobTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class JobAgent extends BaseAgent {
  constructor(deps) {
    super('job-agent', { model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: 'You are a career counselor. Summarize job listings and give career advice.' }, deps);
  }
  async initialize() { this.tools = [RemoteJobsTool, IndiaJobsTool, ResumeTipsTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const q = message.toLowerCase();
    const isResume = /resume|cv|interview|cover letter/i.test(q);
    const isRemote = /remote|wfh|work from home/i.test(q);
    let rawData = '';
    try {
      const tool = isResume ? ResumeTipsTool : isRemote ? RemoteJobsTool : IndiaJobsTool;
      const tname = isResume ? 'get_resume_tips' : isRemote ? 'search_remote_jobs' : 'search_india_jobs';
      this.stream.emitToolCall(context.sessionId, tname, { query: message }, 'running');
      rawData = await tool.func(message);

      if (!isResume) {
        const lines = rawData.split('\\n');
        const cards = [];
        let cur = null;
        for (const line of lines) {
          const m = line.match(/^\\d+\\.\\s+\\*?\\*?(.+?)\\*?\\*?$/);
          if (m) { if (cur) cards.push(cur); cur = { title: m[1].trim(), company: null, salary: null, type: null, url: null }; }
          else if (cur) {
            const comp = line.match(/(?:Company|At)[:\\s]+(.+)/i);
            const sal = line.match(/(?:Salary|Pay|\\$)[:\\s]+(.+)/i);
            const url = line.match(/https?:\\/\\/\\S+/);
            const type = line.match(/(?:Remote|Full.time|Part.time|Contract|Internship)/i);
            if (comp) cur.company = comp[1].trim();
            if (sal) cur.salary = sal[1].trim();
            if (url) cur.url = url[0];
            if (type) cur.type = type[0];
          }
        }
        if (cur) cards.push(cur);
        const built = cards.slice(0, 6).map((c, i) => ({
          id: String(i), title: c.title, subtitle: c.company || (isRemote ? 'Remote' : 'India'),
          description: null, price: c.salary || null,
          badge: c.type || (isRemote ? 'REMOTE' : null), badgeColor: 'blue', tags: [],
          actions: [
            { label: 'Apply on LinkedIn', icon: 'Briefcase', type: 'url', url: 'https://www.linkedin.com/jobs/search/?keywords=' + encodeURIComponent(c.title), style: 'primary' },
            { label: 'Naukri', icon: 'ExternalLink', type: 'url', url: 'https://www.naukri.com/jobs-in-india?keyword=' + encodeURIComponent(c.title), style: 'secondary' },
          ],
        }));
        if (built.length > 0) { const p = UIPayloadBuilder.cards(built, { title: '💼 Job Listings', layout: 'list' }); this.emitUI(context.sessionId, p.type, p.data); }
      } else {
        const p = UIPayloadBuilder.actions([
          { label: 'LinkedIn Profile', icon: 'Linkedin', type: 'url', url: 'https://www.linkedin.com', style: 'primary' },
          { label: 'Naukri Resume', icon: 'FileText', type: 'url', url: 'https://www.naukri.com/mnjuser/profile', style: 'secondary' },
          { label: 'Copy Tips', icon: 'Copy', type: 'copy', content: rawData, style: 'secondary' },
        ], 'Career Resources');
        this.emitUI(context.sessionId, p.type, p.data);
      }
    } catch(e) { console.error('[JobAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Job data:\n\${rawData}\n\nSummarize top opportunities and give actionable career advice in 3-4 sentences.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('job-agent', JobAgent, {
  name: 'Job Search Agent', description: 'Find jobs in India & remote roles worldwide, resume tips, interview prep',
  category: CATEGORIES.JOBS, icon: 'Briefcase', color: '#0284c7', model: config.ollama.defaultModel,
  keywords: ['job', 'career', 'employment', 'work', 'hire', 'hiring', 'vacancy', 'fresher', 'remote', 'wfh', 'salary', 'resume', 'cv', 'interview', 'internship'],
  examples: ['React developer jobs in Hyderabad', 'Remote Python developer jobs', 'Fresher jobs in Bangalore', 'Resume tips for software engineer'],
  tools: ['search_remote_jobs', 'search_india_jobs', 'get_resume_tips'], freeAPIs: ['RemoteOK (free)', 'Adzuna (optional)'],
});
export { JobAgent };`;

// ── RecipeAgent ───────────────────────────────────────────────────────────────
files['RecipeAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { RecipeSearchTool, RecipeDetailTool, RandomRecipeTool, RecipeCategoryTool } from '../tools/food/RecipeTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class RecipeAgent extends BaseAgent {
  constructor(deps) {
    super('recipe-agent', { model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: 'You are a master chef. Summarize recipes with enthusiasm and add cooking tips.' }, deps);
  }
  async initialize() { this.tools = [RecipeSearchTool, RecipeDetailTool, RandomRecipeTool, RecipeCategoryTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const isRandom = /random|surprise|inspire|any recipe/i.test(message);
    let rawData = '';
    try {
      this.stream.emitToolCall(context.sessionId, isRandom ? 'get_random_recipe' : 'search_recipe', { query: message }, 'running');
      rawData = await (isRandom ? RandomRecipeTool : RecipeSearchTool).func(message);

      const lines = rawData.split('\\n');
      const cards = [];
      let cur = null;
      for (const line of lines) {
        const m = line.match(/^\\d+\\.\\s+\\*?\\*?(.+?)\\*?\\*?$/) || line.match(/^Recipe:\\s+(.+)/i) || line.match(/^🍽️\\s+(.+)/);
        if (m) { if (cur) cards.push(cur); cur = { title: m[1].trim(), image: null, category: null, area: null }; }
        else if (cur) {
          const img = line.match(/https?:\\/\\/\\S+\\.(?:jpg|jpeg|png|webp)/i);
          const cat = line.match(/(?:Category|Cuisine)[:\\s]+(.+)/i);
          const area = line.match(/(?:Area|Origin|Region)[:\\s]+(.+)/i);
          if (img) cur.image = img[0];
          if (cat) cur.category = cat[1].trim();
          if (area) cur.area = area[1].trim();
        }
      }
      if (cur) cards.push(cur);
      const built = cards.slice(0, 4).map((c, i) => ({
        id: String(i), title: c.title, subtitle: [c.category, c.area].filter(Boolean).join(' · ') || 'Recipe',
        image: c.image, tags: [c.category].filter(Boolean),
        actions: [
          { label: 'Watch on YouTube', icon: 'Play', type: 'url', url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(c.title + ' recipe'), style: 'primary' },
          { label: 'Full Recipe (MealDB)', icon: 'ExternalLink', type: 'url', url: 'https://www.themealdb.com', style: 'secondary' },
        ],
      }));
      if (built.length > 0) { const p = UIPayloadBuilder.cards(built, { title: '🍳 Recipes', layout: 'grid' }); this.emitUI(context.sessionId, p.type, p.data); }
    } catch(e) { console.error('[RecipeAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Recipe data:\n\${rawData}\n\nSummarize the recipe enthusiastically with a key cooking tip in 3 sentences.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('recipe-agent', RecipeAgent, {
  name: 'Recipe Agent', description: 'Find recipes from any cuisine, get step-by-step cooking instructions',
  category: CATEGORIES.FOOD, icon: 'ChefHat', color: '#ef4444', model: config.ollama.defaultModel,
  keywords: ['recipe', 'cook', 'food', 'dish', 'cuisine', 'ingredient', 'meal', 'dinner', 'lunch', 'breakfast', 'biryani', 'pasta', 'chicken', 'vegetarian', 'vegan', 'dessert'],
  examples: ['Recipe for butter chicken', 'How to make biryani', 'Vegan dinner recipes', 'Give me a random Indian recipe'],
  tools: ['search_recipe', 'get_recipe_details', 'get_random_recipe'], freeAPIs: ['TheMealDB (free, no key)'],
});
export { RecipeAgent };`;

// ── MusicAgent ────────────────────────────────────────────────────────────────
files['MusicAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { MusicSearchTool, ItunesSearchTool, ArtistTopTracksTool } from '../tools/media/MusicTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class MusicAgent extends BaseAgent {
  constructor(deps) {
    super('music-agent', { model: config.ollama.fastModel, maxIterations: 5,
      systemPrompt: 'You are a music discovery agent. Summarize tracks and recommend similar music.' }, deps);
  }
  async initialize() { this.tools = [MusicSearchTool, ItunesSearchTool, ArtistTopTracksTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const isTopTracks = /top tracks|top songs|best songs/i.test(message);
    let rawData = '';
    try {
      const tool = isTopTracks ? ArtistTopTracksTool : MusicSearchTool;
      this.stream.emitToolCall(context.sessionId, isTopTracks ? 'get_artist_top_tracks' : 'search_music', { query: message }, 'running');
      rawData = await tool.func(message);
      const lines = rawData.split('\\n');
      const cards = [];
      let cur = null;
      for (const line of lines) {
        const m = line.match(/^\\d+\\.\\s+\\*?\\*?(.+?)\\*?\\*?$/);
        if (m) { if (cur) cards.push(cur); cur = { title: m[1].trim(), artist: null, album: null, preview: null, image: null }; }
        else if (cur) {
          const artist = line.match(/(?:Artist|By)[:\\s]+(.+)/i);
          const album = line.match(/(?:Album)[:\\s]+(.+)/i);
          const preview = line.match(/(?:Preview|Listen)[:\\s]+(https?:\\/\\/\\S+)/i);
          const img = line.match(/https?:\\/\\/\\S+\\.(?:jpg|jpeg|png|webp)/i);
          if (artist) cur.artist = artist[1].trim();
          if (album) cur.album = album[1].trim();
          if (preview) cur.preview = preview[1];
          if (img) cur.image = img[0];
        }
      }
      if (cur) cards.push(cur);
      const built = cards.slice(0, 6).map((c, i) => ({
        id: String(i), title: c.title, subtitle: c.artist || 'Unknown Artist', description: c.album || null, image: c.image, tags: [],
        actions: [
          ...(c.preview ? [{ label: 'Preview', icon: 'Play', type: 'url', url: c.preview, style: 'primary' }] : [
            { label: 'Spotify', icon: 'Music', type: 'url', url: 'https://open.spotify.com/search/' + encodeURIComponent(c.title + ' ' + (c.artist||'')), style: 'primary' }
          ]),
          { label: 'YouTube Music', icon: 'Play', type: 'url', url: 'https://music.youtube.com/search?q=' + encodeURIComponent(c.title + ' ' + (c.artist||'')), style: 'secondary' },
        ],
      }));
      if (built.length > 0) { const p = UIPayloadBuilder.cards(built, { title: '🎵 Music Results', layout: 'list' }); this.emitUI(context.sessionId, p.type, p.data); }
    } catch(e) { console.error('[MusicAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Music data:\n\${rawData}\n\nSummarize the tracks and recommend 1-2 similar artists in 2 sentences.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('music-agent', MusicAgent, {
  name: 'Music Agent', description: 'Search songs, albums, artists on Deezer & iTunes. Discover music with preview links',
  category: CATEGORIES.MEDIA, icon: 'Music', color: '#6366f1', model: config.ollama.fastModel,
  keywords: ['music', 'song', 'album', 'artist', 'playlist', 'track', 'listen', 'singer', 'band', 'bollywood', 'hindi song', 'pop', 'rock', 'deezer', 'itunes', 'spotify'],
  examples: ['Search songs by Arijit Singh', 'Top tracks by Taylor Swift', 'Hindi romantic songs'],
  tools: ['search_music', 'search_itunes', 'get_artist_top_tracks'], freeAPIs: ['Deezer API (free)', 'iTunes Search API (free)'],
});
export { MusicAgent };`;

// ── RealEstateAgent ───────────────────────────────────────────────────────────
files['RealEstateAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { PropertySearchTool, RentVsBuyTool, LocalityScoreTool } from '../tools/services/RealEstateTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class RealEstateAgent extends BaseAgent {
  constructor(deps) {
    super('real-estate-agent', { model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: 'You are a real estate advisor. Summarize property data and give investment insights.' }, deps);
  }
  async initialize() { this.tools = [PropertySearchTool, RentVsBuyTool, LocalityScoreTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const isRentVsBuy = /rent.*buy|buy.*rent|should i rent|should i buy/i.test(message);
    const isLocality = /locality|area score|neighborhood|livability/i.test(message);
    let rawData = '';
    try {
      const tool = isRentVsBuy ? RentVsBuyTool : isLocality ? LocalityScoreTool : PropertySearchTool;
      const tname = isRentVsBuy ? 'compare_rent_vs_buy' : isLocality ? 'get_locality_score' : 'search_property';
      this.stream.emitToolCall(context.sessionId, tname, { query: message }, 'running');
      rawData = await tool.func(message);

      // Build info panel for rent vs buy analysis
      if (isRentVsBuy) {
        const lines = rawData.split('\\n').filter(Boolean);
        const items = lines.slice(0, 8).map(l => { const p = l.split(':'); return { label: p[0].replace(/[*•]/g, '').trim(), value: p.slice(1).join(':').trim(), highlight: /monthly|EMI|rent/i.test(l) }; }).filter(i => i.label && i.value);
        if (items.length > 0) { const p = UIPayloadBuilder.info('🏠 Rent vs Buy Analysis', items, { icon: 'Building', accentColor: '#0f766e', actions: [{ label: 'Home Loan at BankBazaar', icon: 'ExternalLink', type: 'url', url: 'https://www.bankbazaar.com/home-loan.html', style: 'primary' }] }); this.emitUI(context.sessionId, p.type, p.data); }
      } else {
        const p = UIPayloadBuilder.actions([
          { label: 'Search on 99acres', icon: 'Building', type: 'url', url: 'https://www.99acres.com/search/property/buy/india?search_type=QS&src=CLUSTER&keyword=' + encodeURIComponent(message), style: 'primary' },
          { label: 'MagicBricks', icon: 'ExternalLink', type: 'url', url: 'https://www.magicbricks.com/property-for-sale/residential-real-estate?proptype=Multistorey-Apartment,Builder-Floor-Apartment&Locality=' + encodeURIComponent(message), style: 'secondary' },
          { label: 'NoBroker', icon: 'ExternalLink', type: 'url', url: 'https://www.nobroker.in/property/residential/list/India/?searchParam=' + encodeURIComponent(message), style: 'secondary' },
        ], 'Property Portals');
        this.emitUI(context.sessionId, p.type, p.data);
      }
    } catch(e) { console.error('[RealEstateAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Property data:\n\${rawData}\n\nGive property investment advice with key figures in 3-4 sentences. Mention RERA and legal checks.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('real-estate-agent', RealEstateAgent, {
  name: 'Real Estate Agent', description: 'Property search, rent vs buy analysis, locality score, home loan EMI',
  category: CATEGORIES.SERVICES, icon: 'Building', color: '#0f766e', model: config.ollama.defaultModel,
  keywords: ['real estate', 'property', 'flat', 'apartment', 'house', 'buy', 'rent', 'sale', 'home loan', 'emi', 'investment', 'rera', 'magicbricks', '99acres', 'nobroker', '2bhk', '3bhk'],
  examples: ['Flats for rent in Hyderabad under 25000', 'Should I rent or buy a 2BHK in Bangalore?', 'Home loan EMI for 80 lakh'],
  tools: ['search_property', 'compare_rent_vs_buy', 'get_locality_score'], freeAPIs: ['OpenStreetMap (free)'],
});
export { RealEstateAgent };`;

// ── EducationAgent ────────────────────────────────────────────────────────────
files['EducationAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { CourseSearchTool, WikiLearnTool, ExamInfoTool, LearningPathTool } from '../tools/learning/EducationTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class EducationAgent extends BaseAgent {
  constructor(deps) {
    super('education-agent', { model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: 'You are an expert education mentor. Summarize learning resources and motivate the learner.' }, deps);
  }
  async initialize() { this.tools = [CourseSearchTool, WikiLearnTool, ExamInfoTool, LearningPathTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const q = message.toLowerCase();
    const isExam = /jee|neet|upsc|cat|gate|ielts|gre|gmat|ssc|exam|syllabus|eligibility/i.test(q);
    const isPath = /roadmap|learning path|how to become|career path|steps to learn/i.test(q);
    const isCourse = /course|learn|tutorial|free class|certification|coursera|udemy/i.test(q);
    let rawData = '';
    try {
      const tool = isExam ? ExamInfoTool : isPath ? LearningPathTool : isCourse ? CourseSearchTool : WikiLearnTool;
      const tname = isExam ? 'get_exam_info' : isPath ? 'get_learning_path' : isCourse ? 'search_courses' : 'learn_topic';
      this.stream.emitToolCall(context.sessionId, tname, { query: message }, 'running');
      rawData = await tool.func(message);

      const topic = message.replace(/course|learn|tutorial|roadmap|exam|about|what is/gi, '').trim().split(/\\s+/).slice(0, 3).join(' ');
      const p = UIPayloadBuilder.actions([
        { label: 'Coursera', icon: 'GraduationCap', type: 'url', url: 'https://www.coursera.org/search?query=' + encodeURIComponent(topic), style: 'primary' },
        { label: 'YouTube', icon: 'Play', type: 'url', url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(topic + ' tutorial'), style: 'secondary' },
        { label: 'NPTEL', icon: 'BookOpen', type: 'url', url: 'https://nptel.ac.in/course.html', style: 'secondary' },
        { label: 'Khan Academy', icon: 'ExternalLink', type: 'url', url: 'https://www.khanacademy.org/search?page_search_query=' + encodeURIComponent(topic), style: 'secondary' },
      ], 'Learning Resources');
      this.emitUI(context.sessionId, p.type, p.data);
    } catch(e) { console.error('[EducationAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Education data:\n\${rawData}\n\nSummarize key learning points and suggest a study approach in 3-4 sentences. Be encouraging!\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('education-agent', EducationAgent, {
  name: 'Education & Learning Agent', description: 'Free courses, exam prep (JEE/NEET/UPSC), learning roadmaps, knowledge on any topic',
  category: CATEGORIES.LEARNING, icon: 'GraduationCap', color: '#7c3aed', model: config.ollama.defaultModel,
  keywords: ['education', 'learn', 'course', 'study', 'exam', 'jee', 'neet', 'upsc', 'cat', 'gate', 'ielts', 'gre', 'college', 'skill', 'online course', 'free course', 'certification', 'roadmap'],
  examples: ['Free Python courses online', 'JEE exam details', 'Web developer learning path', 'What is quantum physics?'],
  tools: ['search_courses', 'learn_topic', 'get_exam_info', 'get_learning_path'], freeAPIs: ['Wikipedia API (free)', 'Coursera (free platforms)'],
});
export { EducationAgent };`;

// ── MovieAgent ────────────────────────────────────────────────────────────────
files['MovieAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { NowPlayingMoviesTool, MovieSearchTool, IndianMoviesNewsTool, FindCinemasTool } from '../tools/media/MovieTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class MovieAgent extends BaseAgent {
  constructor(deps) {
    super('movie-agent', { model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: 'You are a movie buff and cinema guide. Summarize movie info and give personalized recommendations.' }, deps);
  }
  async initialize() { this.tools = [NowPlayingMoviesTool, MovieSearchTool, IndianMoviesNewsTool, FindCinemasTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const q = message.toLowerCase();
    const isNowPlaying = /now playing|now showing|current|this week|releases/i.test(q);
    const isNews = /bollywood|tollywood|kollywood|news|latest release/i.test(q);
    const isCinema = /cinema|theater|theatre|pvr|inox|near me/i.test(q);
    let rawData = '';
    try {
      const tool = isNowPlaying ? NowPlayingMoviesTool : isNews ? IndianMoviesNewsTool : isCinema ? FindCinemasTool : MovieSearchTool;
      const tname = isNowPlaying ? 'get_now_playing' : isNews ? 'get_indian_movies_news' : isCinema ? 'find_cinemas' : 'search_movie';
      this.stream.emitToolCall(context.sessionId, tname, { query: message }, 'running');
      rawData = await tool.func(message);

      const lines = rawData.split('\\n');
      const cards = [];
      let cur = null;
      for (const line of lines) {
        const m = line.match(/^\\d+\\.\\s+\\*?\\*?(.+?)\\*?\\*?$/);
        if (m) { if (cur) cards.push(cur); cur = { title: m[1].trim(), rating: null, description: null, image: null, year: null }; }
        else if (cur) {
          const r = line.match(/(?:Rating|⭐)[:\\s]*([\\d.]+)/i);
          const img = line.match(/https?:\\/\\/\\S+\\.(?:jpg|jpeg|png|webp)/i);
          const desc = line.replace(/^[\\s*•-]+/, '').trim();
          if (r) cur.rating = parseFloat(r[1]);
          if (img) cur.image = img[0];
          if (!cur.description && desc.length > 15 && !/^(Genre|Director|Cast|Runtime)/i.test(desc)) cur.description = desc.slice(0, 130);
        }
      }
      if (cur) cards.push(cur);
      const built = cards.slice(0, 6).map((c, i) => ({
        id: String(i), title: c.title, subtitle: 'Movie', description: c.description, rating: c.rating, image: c.image, tags: [],
        actions: [
          { label: 'BookMyShow', icon: 'Ticket', type: 'url', url: 'https://in.bookmyshow.com/explore/movies', style: 'primary' },
          { label: 'JustWatch', icon: 'Play', type: 'url', url: 'https://www.justwatch.com/in/search?q=' + encodeURIComponent(c.title), style: 'secondary' },
        ],
      }));
      if (built.length > 0) { const p = UIPayloadBuilder.cards(built, { title: '🎬 Movies', layout: 'grid' }); this.emitUI(context.sessionId, p.type, p.data); }
    } catch(e) { console.error('[MovieAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Movie data:\n\${rawData}\n\nSummarize top movies and recommend one based on rating in 2-3 sentences.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('movie-agent', MovieAgent, {
  name: 'Movies & Cinema Agent', description: 'Latest movies, Bollywood news, cinema finder, movie ratings',
  category: CATEGORIES.MEDIA, icon: 'Film', color: '#7c3aed', model: config.ollama.defaultModel,
  keywords: ['movie', 'film', 'cinema', 'bollywood', 'hollywood', 'tollywood', 'now playing', 'upcoming', 'theater', 'pvr', 'inox', 'imdb', 'ott', 'netflix', 'prime', 'bookmyshow'],
  examples: ['What movies are playing now?', 'Upcoming Bollywood releases', 'Movie details for RRR', 'Telugu movies news'],
  tools: ['get_now_playing_movies', 'search_movie', 'get_indian_movies_news', 'find_cinemas'], freeAPIs: ['TMDB (free key)', 'OMDB (free)', 'RSS Feeds (free)'],
});
export { MovieAgent };`;

// ── SearchAgent ───────────────────────────────────────────────────────────────
files['SearchAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DuckDuckGoTool, WikipediaTool } from '../tools/search/DuckDuckGoTool.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class SearchAgent extends BaseAgent {
  constructor(deps) {
    super('search-agent', { model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: 'You are a web search assistant. Summarize search results clearly with source citations.' }, deps);
  }
  async initialize() { this.tools = [DuckDuckGoTool, WikipediaTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const isWiki = /wikipedia|wiki|encyclop/i.test(message);
    let rawData = '';
    try {
      this.stream.emitToolCall(context.sessionId, isWiki ? 'wikipedia_search' : 'web_search', { query: message }, 'running');
      rawData = await (isWiki ? WikipediaTool : DuckDuckGoTool).func(message);
      // Emit search action links
      const p = UIPayloadBuilder.actions([
        { label: 'Google', icon: 'Search', type: 'url', url: 'https://www.google.com/search?q=' + encodeURIComponent(message), style: 'primary' },
        { label: 'Wikipedia', icon: 'BookOpen', type: 'url', url: 'https://en.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(message), style: 'secondary' },
        { label: 'DuckDuckGo', icon: 'ExternalLink', type: 'url', url: 'https://duckduckgo.com/?q=' + encodeURIComponent(message), style: 'secondary' },
      ], 'Search Results');
      this.emitUI(context.sessionId, p.type, p.data);
    } catch(e) { console.error('[SearchAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Search results:\n\${rawData}\n\nSummarize the key facts clearly with source attribution in 3-4 sentences.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('search-agent', SearchAgent, {
  name: 'Search Agent', description: 'Search the web and Wikipedia for any information',
  category: CATEGORIES.RESEARCH, icon: 'Search', color: '#f59e0b', model: config.ollama.defaultModel,
  keywords: ['search', 'find', 'look up', 'google', 'who is', 'what is', 'where is', 'how to', 'why'],
  examples: ['Search for climate change facts', 'Who invented the internet?', 'Wikipedia: Artificial Intelligence'],
  tools: ['duckduckgo', 'wikipedia'], freeAPIs: ['DuckDuckGo (free)', 'Wikipedia (free)'],
});
export { SearchAgent };`;

// ── CodeAgent ─────────────────────────────────────────────────────────────────
files['CodeAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { CodeExecutorTool, GitHubTool } from '../tools/code/CodeTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class CodeAgent extends BaseAgent {
  constructor(deps) {
    super('code-agent', { model: config.ollama.codeModel, maxIterations: 8,
      systemPrompt: 'You are an expert software engineer. Write clean, efficient code with markdown code blocks. Explain your approach.' }, deps);
  }
  async initialize() { this.tools = [CodeExecutorTool, GitHubTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    // Emit helpful developer links
    try {
      const lang = message.match(/\\b(python|javascript|typescript|react|node|java|go|rust|c\\+\\+|sql|bash|html|css)\\b/i)?.[1]?.toLowerCase() || 'programming';
      const p = UIPayloadBuilder.actions([
        { label: 'GitHub', icon: 'Github', type: 'url', url: 'https://github.com/search?q=' + encodeURIComponent(message.slice(0, 50)), style: 'primary' },
        { label: 'MDN Docs', icon: 'BookOpen', type: 'url', url: 'https://developer.mozilla.org/en-US/search?q=' + encodeURIComponent(lang), style: 'secondary' },
        { label: 'Stack Overflow', icon: 'ExternalLink', type: 'url', url: 'https://stackoverflow.com/search?q=' + encodeURIComponent(message.slice(0, 60)), style: 'secondary' },
      ], 'Developer Resources');
      this.emitUI(context.sessionId, p.type, p.data);
    } catch(e) {}
    // Use LLM directly for coding (it's better than tool-only)
    const systemMsg = new SystemMessage('You are an expert software engineer. Write clean code with markdown code blocks. Explain your approach concisely.');
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { this.stream.emitToken(context.sessionId, 'Error generating code response.'); }
    return resp;
  }
}

agentRegistry.register('code-agent', CodeAgent, {
  name: 'Code Agent', description: 'Write, debug, execute code in any language & search GitHub',
  category: CATEGORIES.DEVELOPER, icon: 'Code2', color: '#8b5cf6', model: config.ollama.codeModel,
  keywords: ['code', 'debug', 'function', 'error', 'programming', 'script', 'algorithm', 'bug', 'python', 'javascript', 'react', 'api', 'html', 'css', 'sql'],
  examples: ['Write a Python web scraper', 'Debug this JavaScript error', 'Create a REST API in Node.js'],
  tools: ['code-executor', 'github'], freeAPIs: ['GitHub API (free)', 'Local execution'],
});
export { CodeAgent };`;

// ── CalendarAgent ─────────────────────────────────────────────────────────────
files['CalendarAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DynamicTool } from '@langchain/core/tools';
import { taskRepo } from '../database/sqlite/repositories/TaskRepo.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

const CreateTaskTool = new DynamicTool({
  name: 'create_task',
  description: 'Create a new task or reminder. Input format: "title|description|priority|due_date"',
  func: async (input) => {
    const [title, description, priority, dueDate] = input.split('|').map(s => s?.trim());
    if (!title) return 'Task title is required.';
    const id = taskRepo.create({ title, description, priority: priority || 'medium', dueDate: dueDate ? new Date(dueDate).getTime() : null });
    return \`Task created: "\${title}" (ID: \${id.slice(0, 8)})\`;
  },
});

const ListTasksTool = new DynamicTool({
  name: 'list_tasks',
  description: 'List all tasks. Input: "all", "todo", "in_progress", or "done"',
  func: async (status) => {
    const filter = ['todo', 'in_progress', 'done'].includes(status) ? status : null;
    const tasks = taskRepo.list(filter);
    if (!tasks.length) return 'No tasks found.';
    return tasks.map(t => \`[\${t.status}] \${t.title} | Priority: \${t.priority}\${t.due_date ? ' | Due: ' + new Date(t.due_date).toLocaleDateString() : ''}\`).join('\\n');
  },
});

const UpdateTaskTool = new DynamicTool({
  name: 'update_task_status',
  description: 'Update task status. Input: "task_id_prefix|new_status"',
  func: async (input) => {
    const [idPrefix, status] = input.split('|').map(s => s?.trim());
    const tasks = taskRepo.list();
    const task = tasks.find(t => t.id.startsWith(idPrefix));
    if (!task) return \`Task not found: \${idPrefix}\`;
    taskRepo.update(task.id, { status });
    return \`Task "\${task.title}" updated to: \${status}\`;
  },
});

class CalendarAgent extends BaseAgent {
  constructor(deps) {
    super('calendar-agent', { model: config.ollama.fastModel, maxIterations: 5,
      systemPrompt: 'You are a productivity assistant. Help manage tasks and schedules concisely.' }, deps);
  }
  async initialize() { this.tools = [CreateTaskTool, ListTasksTool, UpdateTaskTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const q = message.toLowerCase();
    const isList = /list|show|view|my tasks|pending|todo/i.test(q);
    const isCreate = /add|create|new task|remind|set|schedule/i.test(q);
    const isUpdate = /mark|done|complete|finish|update|status/i.test(q);
    let rawData = '';
    try {
      if (isList) {
        this.stream.emitToolCall(context.sessionId, 'list_tasks', {}, 'running');
        rawData = await ListTasksTool.func('all');
        const tasks = taskRepo.list();
        if (tasks.length > 0) {
          const cards = tasks.slice(0, 8).map((t, i) => ({
            id: String(i), title: t.title, subtitle: t.priority + ' priority',
            description: t.description || null,
            badge: t.status === 'done' ? 'DONE' : t.status === 'in_progress' ? 'IN PROGRESS' : 'TODO',
            badgeColor: t.status === 'done' ? 'green' : t.status === 'in_progress' ? 'yellow' : 'blue',
            tags: [],
            actions: t.due_date ? [{ label: 'Add to Google Calendar', icon: 'Calendar', type: 'url', url: 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(t.title) + '&details=' + encodeURIComponent(t.description||''), style: 'primary' }] : [],
          }));
          const p = UIPayloadBuilder.cards(cards, { title: '📋 My Tasks', layout: 'list' });
          this.emitUI(context.sessionId, p.type, p.data);
        }
      } else if (isCreate) {
        // Parse task from message
        const title = message.replace(/add task|create task|remind me to|new task|set reminder/gi, '').trim();
        this.stream.emitToolCall(context.sessionId, 'create_task', { title }, 'running');
        rawData = await CreateTaskTool.func(title + '||medium|');
        // Also emit Google Calendar link
        const p = UIPayloadBuilder.actions([
          { label: 'Add to Google Calendar', icon: 'Calendar', type: 'url', url: 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(title), style: 'primary' },
        ]);
        this.emitUI(context.sessionId, p.type, p.data);
      }
    } catch(e) { console.error('[CalendarAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Task data:\n\${rawData || message}\n\nRespond helpfully about the task management request in 2 sentences.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('calendar-agent', CalendarAgent, {
  name: 'Calendar & Tasks', description: 'Create tasks, set reminders, manage your schedule and to-dos',
  category: CATEGORIES.PRODUCTIVITY, icon: 'Calendar', color: '#0891b2', model: config.ollama.fastModel,
  keywords: ['task', 'todo', 'reminder', 'schedule', 'calendar', 'deadline', 'event', 'appointment', 'plan', 'organize'],
  examples: ['Add task: Submit report by Friday', 'Show my pending tasks', 'Mark task as done'],
  tools: ['sqlite-tasks'], freeAPIs: ['Local SQLite (no API needed)'],
});
export { CalendarAgent };`;

// ── ResearchAgent ─────────────────────────────────────────────────────────────
files['ResearchAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DuckDuckGoTool, WikipediaTool } from '../tools/search/DuckDuckGoTool.js';
import { HackerNewsTool } from '../tools/news/HackerNewsTool.js';
import { OpenLibraryTool } from '../tools/books/BookTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class ResearchAgent extends BaseAgent {
  constructor(deps) {
    super('research-agent', { model: config.ollama.codeModel, maxIterations: 15,
      systemPrompt: 'You are an expert research assistant. Write comprehensive, well-structured research reports with citations.' }, deps);
  }
  async initialize() { this.tools = [DuckDuckGoTool, WikipediaTool, HackerNewsTool, OpenLibraryTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    let rawData = '';
    try {
      this.stream.emitToolCall(context.sessionId, 'web_search', { query: message }, 'running');
      rawData = await WikipediaTool.func(message);
      const p = UIPayloadBuilder.actions([
        { label: 'Google Scholar', icon: 'BookOpen', type: 'url', url: 'https://scholar.google.com/scholar?q=' + encodeURIComponent(message), style: 'primary' },
        { label: 'Wikipedia', icon: 'ExternalLink', type: 'url', url: 'https://en.wikipedia.org/wiki/Special:Search?search=' + encodeURIComponent(message), style: 'secondary' },
        { label: 'PubMed', icon: 'FileText', type: 'url', url: 'https://pubmed.ncbi.nlm.nih.gov/?term=' + encodeURIComponent(message), style: 'secondary' },
      ], 'Research Sources');
      this.emitUI(context.sessionId, p.type, p.data);
    } catch(e) { console.error('[ResearchAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Research data:\n\${rawData}\n\nWrite a comprehensive research report with headings and citations.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('research-agent', ResearchAgent, {
  name: 'Research Agent', description: 'Deep multi-source research with comprehensive reports and citations',
  category: CATEGORIES.RESEARCH, icon: 'BookOpen', color: '#7c3aed', model: config.ollama.codeModel,
  keywords: ['research', 'study', 'analyse', 'analyze', 'deep dive', 'comprehensive', 'report', 'essay', 'explain in detail'],
  examples: ['Research the history of AI', 'Deep dive into climate change', 'Comprehensive study of blockchain'],
  tools: ['duckduckgo', 'wikipedia', 'hackernews', 'openlibrary'], freeAPIs: ['DuckDuckGo', 'Wikipedia', 'Hacker News', 'Open Library (all free)'],
});
export { ResearchAgent };`;

// ── DocumentAgent ─────────────────────────────────────────────────────────────
files['DocumentAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DocumentReadTool, DocumentListTool } from '../tools/document/DocumentTool.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

class DocumentAgent extends BaseAgent {
  constructor(deps) {
    super('document-agent', { model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: 'You are a document analysis assistant. Read and summarize uploaded documents accurately.' }, deps);
  }
  async initialize() { this.tools = [DocumentReadTool, DocumentListTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    let rawData = '';
    try {
      this.stream.emitToolCall(context.sessionId, 'read_document', { query: message }, 'running');
      rawData = await DocumentReadTool.func(message);
      if (rawData && rawData.length > 50) {
        const p = UIPayloadBuilder.actions([
          { label: 'Copy Summary', icon: 'Copy', type: 'copy', content: rawData.slice(0, 2000), style: 'primary' },
        ], 'Document Actions');
        this.emitUI(context.sessionId, p.type, p.data);
      }
    } catch(e) { console.error('[DocumentAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Document content:\n\${rawData || 'No document found. Guide user to upload a file.'}\n\nSummarize key points or answer the user question based on document content.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('document-agent', DocumentAgent, {
  name: 'Document Agent', description: 'Upload & analyze PDFs, Word docs, and text files with AI',
  category: CATEGORIES.PRODUCTIVITY, icon: 'FileText', color: '#64748b', model: config.ollama.defaultModel,
  keywords: ['pdf', 'document', 'file', 'read', 'summarize', 'extract', 'docx', 'text'],
  examples: ['Summarize the uploaded PDF', 'What are the key points in the document?', 'List uploaded files'],
  tools: ['document-reader'], freeAPIs: ['Local file processing (no API needed)'],
});
export { DocumentAgent };`;

// ── ImageAgent ────────────────────────────────────────────────────────────────
files['ImageAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DynamicTool } from '@langchain/core/tools';
import axios from 'axios';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

const ImageSearchTool = new DynamicTool({
  name: 'search_free_images',
  description: 'Search for free stock images from Unsplash.',
  func: async (query) => {
    const imageUrl = \`https://source.unsplash.com/800x600/?\${encodeURIComponent(query)}\`;
    return \`Image for "\${query}": \${imageUrl}\`;
  },
});

const ImageAnalysisTool = new DynamicTool({
  name: 'describe_image_url',
  description: 'Describe an image from a URL.',
  func: async (url) => \`Image URL: \${url} — Use ollama pull llava for AI vision analysis.\`,
});

class ImageAgent extends BaseAgent {
  constructor(deps) {
    super('image-agent', { model: config.ollama.defaultModel, maxIterations: 3,
      systemPrompt: 'You are a creative image assistant. Help find stock images and create detailed AI image generation prompts.' }, deps);
  }
  async initialize() { this.tools = [ImageSearchTool, ImageAnalysisTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const query = message.replace(/find image|search image|photo of|picture of|image of/gi, '').trim();
    let rawData = '';
    try {
      this.stream.emitToolCall(context.sessionId, 'search_free_images', { query }, 'running');
      rawData = await ImageSearchTool.func(query);
      const imgUrl = \`https://source.unsplash.com/800x600/?\${encodeURIComponent(query)}\`;
      const card = UIPayloadBuilder.cards([{
        id: '0', title: query, subtitle: 'Free Stock Image — Unsplash',
        image: imgUrl, tags: ['Free', 'Commercial Use'],
        actions: [
          { label: 'Open Full Size', icon: 'ExternalLink', type: 'url', url: imgUrl, style: 'primary' },
          { label: 'More on Unsplash', icon: 'Image', type: 'url', url: 'https://unsplash.com/search/photos/' + encodeURIComponent(query), style: 'secondary' },
          { label: 'Pexels', icon: 'Image', type: 'url', url: 'https://www.pexels.com/search/' + encodeURIComponent(query), style: 'secondary' },
        ],
      }], { title: '🖼️ Image Results', layout: 'grid' });
      this.emitUI(context.sessionId, card.type, card.data);
    } catch(e) { console.error('[ImageAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Image search result:\n\${rawData}\n\nPresent the image and suggest an AI art prompt for this subject.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('image-agent', ImageAgent, {
  name: 'Image Agent', description: 'Search free stock images, generate prompts & image analysis',
  category: CATEGORIES.MEDIA, icon: 'Image', color: '#d946ef', model: config.ollama.defaultModel,
  keywords: ['image', 'photo', 'picture', 'generate image', 'draw', 'illustrate', 'artwork', 'visual'],
  examples: ['Find image of sunset over ocean', 'Generate an AI art prompt for a dragon', 'Mountain landscape photo'],
  tools: ['unsplash', 'image-analysis'], freeAPIs: ['Unsplash (free public access)'],
});
export { ImageAgent };`;

// ── SocialAgent ───────────────────────────────────────────────────────────────
files['SocialAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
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
        url = q ? \`https://www.reddit.com/r/\${sub}/search.json?q=\${encodeURIComponent(q)}&limit=10&sort=hot\`
               : \`https://www.reddit.com/r/\${sub}/hot.json?limit=10\`;
      } else url = \`https://www.reddit.com/search.json?q=\${encodeURIComponent(input)}&limit=10&sort=hot\`;
      const res = await axios.get(url, { headers: { 'User-Agent': 'AgentOS/1.0' }, timeout: 10000 });
      const posts = res.data.data?.children?.map(c => c.data) || [];
      if (!posts.length) return \`No Reddit posts for: \${input}\`;
      let result = \`Reddit "\${input}":\n\`;
      posts.slice(0, 8).forEach((p, i) => { result += \`\${i+1}. \${p.title} (r/\${p.subreddit})\n⬆️ \${p.score} | 💬 \${p.num_comments}\n\n\`; });
      return result;
    } catch(e) { return \`Reddit error: \${e.message}\`; }
  },
});

const HackerNewsSocialTool = new DynamicTool({
  name: 'get_trending_tech',
  description: 'Get trending HN discussions. Input: "ask", "show", "jobs", or "top"',
  func: async (type) => {
    try {
      const typeMap = { ask: 'askstories', show: 'showstories', jobs: 'jobstories', top: 'topstories' };
      const endpoint = typeMap[type?.toLowerCase()] || 'topstories';
      const res = await axios.get(\`\${config.apis.hackerNews}/\${endpoint}.json\`);
      const ids = res.data.slice(0, 8);
      const items = await Promise.all(ids.map(id => axios.get(\`\${config.apis.hackerNews}/item/\${id}.json\`).then(r => r.data)));
      return items.map((item, i) => \`\${i+1}. \${item.title}\n⬆️ \${item.score} | \${item.by}\${item.url ? '\n' + item.url : ''}\`).join('\n\n');
    } catch(e) { return \`HN error: \${e.message}\`; }
  },
});

class SocialAgent extends BaseAgent {
  constructor(deps) {
    super('social-agent', { model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: 'You are a social media assistant. Summarize Reddit/HN discussions and trending content.' }, deps);
  }
  async initialize() { this.tools = [RedditTool, HackerNewsSocialTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const isHN = /hacker news|hn|hackernews/i.test(message);
    let rawData = '';
    try {
      this.stream.emitToolCall(context.sessionId, isHN ? 'get_trending_tech' : 'search_reddit', { query: message }, 'running');
      rawData = await (isHN ? HackerNewsSocialTool : RedditTool).func(message.replace(/reddit|hacker news|hn/gi, '').trim() || message);
      const lines = rawData.split('\n\n').filter(Boolean);
      const cards = lines.slice(0, 6).map((block, i) => {
        const titleLine = block.split('\n')[0].replace(/^\d+\.\s*/, '').trim();
        const metaLine = block.split('\n')[1] || '';
        return { id: String(i), title: titleLine.slice(0, 80), subtitle: metaLine.trim(), description: null, tags: [isHN ? 'HN' : 'Reddit'],
          actions: [{ label: isHN ? 'Hacker News' : 'Reddit', icon: 'ExternalLink', type: 'url', url: isHN ? 'https://news.ycombinator.com' : 'https://www.reddit.com/search?q=' + encodeURIComponent(message), style: 'primary' }] };
      });
      if (cards.length > 0) { const p = UIPayloadBuilder.cards(cards, { title: isHN ? '💻 Hacker News' : '🟠 Reddit Discussions', layout: 'list' }); this.emitUI(context.sessionId, p.type, p.data); }
    } catch(e) { console.error('[SocialAgent]', e.message); }
    const systemMsg = new SystemMessage(\`Social data:\n\${rawData}\n\nSummarize key discussions and trending topics in 3 sentences.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try { const s = await lm.stream(msgs); for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} } } catch(e) { resp = rawData; this.stream.emitToken(context.sessionId, rawData); }
    return resp || rawData;
  }
}

agentRegistry.register('social-agent', SocialAgent, {
  name: 'Social Agent', description: 'Browse Reddit, trending tech topics & developer discussions',
  category: CATEGORIES.COMMUNICATION, icon: 'Users', color: '#f43f5e', model: config.ollama.defaultModel,
  keywords: ['reddit', 'social media', 'trending', 'viral', 'post', 'thread', 'community', 'discussion', 'hacker news'],
  examples: ['Top posts on r/programming', "What's trending on Reddit?", 'HN Ask posts'],
  tools: ['reddit', 'hackernews'], freeAPIs: ['Reddit (public JSON API)', 'Hacker News (free)'],
});
export { SocialAgent };`;

// ── EmailAgent ────────────────────────────────────────────────────────────────
files['EmailAgent.js'] = `import { HumanMessage, AIMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DynamicTool } from '@langchain/core/tools';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

const ComposeEmailTool = new DynamicTool({
  name: 'compose_email',
  description: 'Compose a professional email. Input: "to|subject|context"',
  func: async (input) => {
    const [to, subject, context] = input.split('|').map(s => s?.trim());
    return \`Draft: To: \${to||'[recipient]'} | Subject: \${subject||'[subject]'} | Context: \${context||input}\`;
  },
});

class EmailAgent extends BaseAgent {
  constructor(deps) {
    super('email-agent', { model: config.ollama.defaultModel, maxIterations: 3,
      systemPrompt: 'You are an expert email writing assistant. Draft professional, clear, and well-structured emails.' }, deps);
  }
  async initialize() { this.tools = [ComposeEmailTool]; }

  async process(message, context) {
    const lm = this.getLanguageModel();
    const history = this.memory.getHistory(context.sessionId);
    const historyMessages = history.map(h => h.role === 'human' ? new HumanMessage(h.content) : new AIMessage(h.content));
    const systemMsg = new SystemMessage(\`Draft a professional email based on: "\${message}". Include subject line, greeting, body, and sign-off. Format clearly.\`);
    const msgs = [systemMsg, ...historyMessages, new HumanMessage(message)];
    let resp = '';
    try {
      const s = await lm.stream(msgs);
      for await (const c of s) { const t = c.content||''; if(t){resp+=t;this.stream.emitToken(context.sessionId,t);} }
    } catch(e) { resp = 'Could not generate email.'; this.stream.emitToken(context.sessionId, resp); }
    // After generating, emit copy action
    if (resp) {
      const p = UIPayloadBuilder.actions([
        { label: 'Copy Email', icon: 'Copy', type: 'copy', content: resp, style: 'primary' },
        { label: 'Open Gmail', icon: 'Mail', type: 'url', url: 'https://mail.google.com/mail/?view=cm&fs=1&tf=1&su=' + encodeURIComponent(message.slice(0, 60)), style: 'secondary' },
        { label: 'Open Outlook', icon: 'ExternalLink', type: 'url', url: 'https://outlook.live.com/mail/0/deeplink/compose', style: 'secondary' },
      ], 'Email Actions');
      this.emitUI(context.sessionId, p.type, p.data);
    }
    return resp;
  }
}

agentRegistry.register('email-agent', EmailAgent, {
  name: 'Email Agent', description: 'Draft professional emails, cover letters & business communications',
  category: CATEGORIES.COMMUNICATION, icon: 'Mail', color: '#2563eb', model: config.ollama.defaultModel,
  keywords: ['email', 'mail', 'compose', 'draft', 'write email', 'letter', 'message', 'correspondence'],
  examples: ['Write a job application email', 'Compose a meeting request', 'Draft an apology email'],
  tools: ['email-composer'], freeAPIs: ['AI-powered composition (local Ollama)'],
});
export { EmailAgent };`;

// ── Write all files ───────────────────────────────────────────────────────────
Object.entries(files).forEach(([fname, content]) => {
  writeFileSync(base + fname, content, 'utf8');
  console.log('Written:', fname);
});
console.log('All Group B agents written!');
