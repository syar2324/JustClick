/**
 * Patch script 2: Groups B (remaining), C, D agents with process() overrides + UI emission
 * Run: node patch-agents2.js
 */
import { writeFileSync } from 'fs';

const base = decodeURIComponent(new URL('./backend/src/agents/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'));

const files = {};

// ─── ENTERTAINMENT AGENT ─────────────────────────────────────────────────────
files['EntertainmentAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { TMDBTool, JikanAnimeTool } from '../tools/media/MediaTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class EntertainmentAgent extends BaseAgent {
  constructor(deps) {
    super('entertainment-agent', {
      model: config.ollama.fastModel,
      maxIterations: 5,
      systemPrompt: \`You are an entertainment guide. Help users discover movies, TV shows, and anime.
Provide ratings, plot summaries, cast info, and personalized recommendations.
Be enthusiastic and engaging. When recommending, explain WHY you think they'd enjoy it.\`,
    }, deps);
  }
  async initialize() { this.tools = [TMDBTool, JikanAnimeTool]; }

  async process(message, context) {
    try {
      const isAnime = /anime|manga|jikan|naruto|one piece|attack on titan|demon slayer|my hero|dragon ball|bleach|death note/i.test(message);
      const tool = isAnime ? JikanAnimeTool : TMDBTool;
      const toolName = isAnime ? 'search_anime' : 'search_movies_tv';

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      // Parse results into cards
      const lines = rawData.split('\\n').filter(l => l.trim());
      const cards = [];
      let current = null;
      for (const line of lines) {
        const titleMatch = line.match(/^\\d+\\.\\s+\\*\\*(.+?)\\*\\*/);
        if (titleMatch) {
          if (current) cards.push(current);
          current = { id: String(cards.length + 1), title: titleMatch[1], subtitle: '', description: '', tags: [], actions: [] };
        } else if (current) {
          const ratingMatch = line.match(/Rating[:\\s]+([\\d.]+)/i);
          const yearMatch = line.match(/Year[:\\s]+(\\d{4})/i);
          const typeMatch = line.match(/Type[:\\s]+([\\w\\s]+)/i);
          const descMatch = line.match(/^\\s{3,}(.+)/) && !line.match(/Rating|Year|Type/i);
          if (ratingMatch) current.rating = parseFloat(ratingMatch[1]);
          if (yearMatch) current.subtitle = yearMatch[1];
          if (typeMatch) current.tags.push(typeMatch[1].trim());
          if (descMatch) current.description = (current.description + ' ' + line.trim()).trim().slice(0, 120);
        }
      }
      if (current) cards.push(current);

      // Add action buttons per card
      cards.forEach(c => {
        const q = encodeURIComponent(c.title);
        if (isAnime) {
          c.actions = [
            { label: 'MyAnimeList', icon: 'ExternalLink', type: 'url', url: \`https://myanimelist.net/search/all?q=\${q}\`, primary: true },
            { label: 'Crunchyroll', icon: 'Play', type: 'url', url: \`https://www.crunchyroll.com/search?q=\${q}\` },
          ];
        } else {
          c.actions = [
            { label: 'JustWatch', icon: 'Play', type: 'url', url: \`https://www.justwatch.com/in/search?q=\${q}\`, primary: true },
            { label: 'IMDb', icon: 'Star', type: 'url', url: \`https://www.imdb.com/find?q=\${q}\` },
          ];
        }
      });

      if (cards.length > 0) {
        const payload = UIPayloadBuilder.cards(cards, {
          title: isAnime ? '🎌 Anime Results' : '🎬 Movies & Shows',
          layout: 'grid',
        });
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`You are an enthusiastic entertainment guide. The user asked: "\${message}". Search results: \${rawData.slice(0, 800)}. Give a brief excited recommendation in 2-3 sentences.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('entertainment-agent', EntertainmentAgent, {
  name: 'Entertainment Agent',
  description: 'Movie, TV show & anime recommendations with ratings and reviews',
  category: CATEGORIES.MEDIA, icon: 'Film', color: '#ec4899', model: config.ollama.fastModel,
  keywords: ['movie', 'film', 'anime', 'tv show', 'series', 'watch', 'recommend', 'imdb', 'netflix', 'entertainment'],
  examples: ['Recommend sci-fi movies', 'Search anime: Attack on Titan', 'Top rated movies 2024', 'Best thriller TV shows'],
  tools: ['tmdb', 'jikan'], freeAPIs: ['TMDB (free)', 'Jikan/MyAnimeList (free)'],
});
export { EntertainmentAgent };`;

// ─── SHOPPING AGENT ──────────────────────────────────────────────────────────
files['ShoppingAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { OpenFoodFactsTool } from '../tools/shopping/ShoppingTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class ShoppingAgent extends BaseAgent {
  constructor(deps) {
    super('shopping-agent', {
      model: config.ollama.fastModel,
      maxIterations: 5,
      systemPrompt: \`You are a smart shopping assistant specializing in food products and nutrition.
Help users find products, compare nutritional values, understand ingredients, and make healthy choices.\`,
    }, deps);
  }
  async initialize() { this.tools = [OpenFoodFactsTool]; }

  async process(message, context) {
    try {
      // Extract product name
      const product = message.replace(/nutrition|calories|ingredients|info|details|check|of|for|in|about/gi, '').trim();

      this.stream.emitToolCall(context.sessionId, this.id, 'check_food_nutrition', { product });
      const rawData = await OpenFoodFactsTool.func(product);

      const lines = rawData.split('\\n').filter(l => l.trim());
      const infoItems = [];
      let productName = product;
      for (const line of lines) {
        const match = line.match(/^[🔸🔹•\\-\\*]?\\s*\\*?\\*?([\\w\\s/]+?)\\*?\\*?[:\\-]\\s*(.+)/);
        if (match) {
          const label = match[1].trim();
          const value = match[2].trim();
          const isCalorie = /calorie|energy/i.test(label);
          infoItems.push({ label, value, highlight: isCalorie });
        }
        if (line.toLowerCase().includes('product:') || line.toLowerCase().includes('name:')) {
          const nm = line.split(':')[1]?.trim();
          if (nm) productName = nm;
        }
      }

      if (infoItems.length > 0) {
        const payload = UIPayloadBuilder.info(productName, infoItems, {
          icon: 'ShoppingCart',
          accentColor: '#f97316',
          actions: [
            { label: 'Buy on BigBasket', icon: 'ShoppingCart', type: 'url', url: \`https://www.bigbasket.com/ps/?q=\${encodeURIComponent(product)}\`, primary: true },
            { label: 'Blinkit', icon: 'Zap', type: 'url', url: \`https://blinkit.com/s/?q=\${encodeURIComponent(product)}\` },
            { label: 'Amazon Fresh', icon: 'Package', type: 'url', url: \`https://www.amazon.in/s?k=\${encodeURIComponent(product)}\` },
          ],
        });
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Nutrition data for "\${product}": \${rawData.slice(0, 600)}. Summarize health insights in 2-3 sentences.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('shopping-agent', ShoppingAgent, {
  name: 'Shopping Agent',
  description: 'Search food products, compare nutrition & ingredients (Open Food Facts)',
  category: CATEGORIES.SHOPPING, icon: 'ShoppingCart', color: '#f97316', model: config.ollama.fastModel,
  keywords: ['buy', 'shop', 'product', 'food', 'nutrition', 'ingredients', 'calories', 'healthy', 'diet'],
  examples: ['Nutrition info for Nutella', 'Ingredients in Pringles', 'Healthy cereal options', 'Calorie count in Coca Cola'],
  tools: ['openfoodfacts'], freeAPIs: ['Open Food Facts (free, no key)'],
});
export { ShoppingAgent };`;

// ─── TRAVEL AGENT ────────────────────────────────────────────────────────────
files['TravelAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { RestCountriesTool, AllCountriesTool } from '../tools/travel/TravelTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class TravelAgent extends BaseAgent {
  constructor(deps) {
    super('travel-agent', {
      model: config.ollama.defaultModel,
      maxIterations: 6,
      systemPrompt: \`You are a travel planning assistant. Help users explore destinations, understand countries, plan itineraries.\`,
    }, deps);
  }
  async initialize() { this.tools = [RestCountriesTool, AllCountriesTool]; }

  async process(message, context) {
    try {
      const isAll = /all countries|list countries|countries in|southeast asia|europe|africa|americas|oceania/i.test(message);
      const tool = isAll ? AllCountriesTool : RestCountriesTool;

      this.stream.emitToolCall(context.sessionId, this.id, isAll ? 'list_countries' : 'get_country_info', { query: message });
      const rawData = await tool.func(message);

      const lines = rawData.split('\\n').filter(l => l.trim());
      const infoItems = [];
      let countryName = message.replace(/info|about|plan|trip|visit|travel|to|in/gi, '').trim();

      for (const line of lines) {
        const match = line.match(/^[🌍🏛️💰🌐📍🗣️⏰👥✈️•\\-\\*]?\\s*\\*?\\*?([\\w\\s/]+?)\\*?\\*?[:\\-]\\s*(.+)/);
        if (match) {
          infoItems.push({ label: match[1].trim(), value: match[2].trim() });
        }
        if (/^#+ ?(.+)/.test(line)) {
          const nm = line.replace(/#+/, '').trim();
          if (nm.length < 40) countryName = nm;
        }
      }

      if (infoItems.length > 0) {
        const payload = UIPayloadBuilder.info(countryName || 'Destination Info', infoItems, {
          icon: 'MapPin',
          accentColor: '#14b8a6',
          actions: [
            { label: 'Book Flights', icon: 'Plane', type: 'url', url: \`https://www.makemytrip.com/flights/\`, primary: true },
            { label: 'Skyscanner', icon: 'Search', type: 'url', url: \`https://www.skyscanner.co.in/\` },
            { label: 'Book Hotels', icon: 'BedDouble', type: 'url', url: \`https://www.booking.com/index.html?ss=\${encodeURIComponent(countryName)}\` },
            { label: 'Visa Info', icon: 'FileText', type: 'url', url: \`https://www.passportindex.org/\` },
          ],
        });
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Travel info: \${rawData.slice(0, 700)}. Give practical travel tips for the user's query in 3-4 sentences.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('travel-agent', TravelAgent, {
  name: 'Travel Agent',
  description: 'Explore countries, plan trips, get destination info and travel advice',
  category: CATEGORIES.TRAVEL, icon: 'MapPin', color: '#14b8a6', model: config.ollama.defaultModel,
  keywords: ['travel', 'trip', 'vacation', 'holiday', 'destination', 'country', 'city', 'tour', 'visa', 'passport'],
  examples: ['Info about Japan', 'Plan a week in Paris', 'Countries in Southeast Asia', 'Best places to visit in India'],
  tools: ['restcountries'], freeAPIs: ['REST Countries (free, no key)'],
});
export { TravelAgent };`;

// ─── RESTAURANT AGENT ────────────────────────────────────────────────────────
files['RestaurantAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { FindRestaurantsTool, FoodNutritionTool } from '../tools/local/RestaurantTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class RestaurantAgent extends BaseAgent {
  constructor(deps) {
    super('restaurant-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are a local dining guide! Help users find restaurants and cafes nearby.\`,
    }, deps);
  }
  async initialize() { this.tools = [FindRestaurantsTool, FoodNutritionTool]; }

  async process(message, context) {
    try {
      const isNutrition = /nutrition|calories|ingredient|nutri/i.test(message);
      const tool = isNutrition ? FoodNutritionTool : FindRestaurantsTool;
      const toolName = isNutrition ? 'check_food_nutrition' : 'find_restaurants';

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      if (!isNutrition) {
        // Parse OSM place results
        const places = [];
        const blocks = rawData.split('\\n\\n').filter(b => b.trim());
        for (const block of blocks) {
          const nameMatch = block.match(/\\d+\\.\\s+\\*\\*(.+?)\\*\\*/);
          const addrMatch = block.match(/Address[:\\s]+(.+)/i);
          const latMatch = block.match(/Lat[:\\s]+([\\d.\\-]+)/i);
          const lngMatch = block.match(/Lon[:\\s]+([\\d.\\-]+)/i) || block.match(/Lng[:\\s]+([\\d.\\-]+)/i);
          const tagMatch = block.match(/Type[:\\s]+(.+)/i) || block.match(/Cuisine[:\\s]+(.+)/i);
          if (nameMatch) {
            const lat = latMatch ? parseFloat(latMatch[1]) : null;
            const lng = lngMatch ? parseFloat(lngMatch[1]) : null;
            const place = {
              id: String(places.length + 1),
              title: nameMatch[1],
              subtitle: tagMatch ? tagMatch[1] : 'Restaurant',
              description: addrMatch ? addrMatch[1] : '',
              lat, lng, tags: ['🍽️ Dine In'],
              actions: [],
            };
            const q = encodeURIComponent(nameMatch[1]);
            place.actions = [
              { label: 'Zomato', icon: 'UtensilsCrossed', type: 'url', url: \`https://www.zomato.com/search?q=\${q}\`, primary: true },
              { label: 'Swiggy', icon: 'ShoppingBag', type: 'url', url: \`https://www.swiggy.com/search?query=\${q}\` },
            ];
            if (lat && lng) {
              place.actions.push({ label: 'Directions', icon: 'Navigation', type: 'url', url: \`https://www.google.com/maps/dir/?api=1&destination=\${lat},\${lng}\` });
            }
            places.push(place);
          }
        }

        if (places.length > 0) {
          const cardPayload = UIPayloadBuilder.cards(places, { title: '🍽️ Restaurants Near You', layout: 'list' });
          const markers = places.filter(p => p.lat && p.lng).map(p => ({ lat: p.lat, lng: p.lng, title: p.title, description: p.subtitle }));
          if (markers.length > 0) {
            const mapPayload = UIPayloadBuilder.map(markers, { title: 'Restaurant Map', height: 280 });
            this.emitUI(context.sessionId, 'compound', [cardPayload, mapPayload]);
          } else {
            this.emitUI(context.sessionId, cardPayload.type, cardPayload.data);
          }
        }
      } else {
        // Nutrition info panel
        const lines = rawData.split('\\n').filter(l => l.trim());
        const items = lines.map(l => {
          const m = l.match(/\\*?\\*?([\\w\\s]+?)\\*?\\*?:\\s*(.+)/);
          return m ? { label: m[1].trim(), value: m[2].trim() } : null;
        }).filter(Boolean);
        if (items.length > 0) {
          const payload = UIPayloadBuilder.info('Nutrition Info', items, { icon: 'Apple', accentColor: '#f59e0b' });
          this.emitUI(context.sessionId, payload.type, payload.data);
        }
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Local dining results: \${rawData.slice(0, 600)}. Recommend 1-2 places with a short enthusiastic tip.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('restaurant-agent', RestaurantAgent, {
  name: 'Restaurant Finder',
  description: 'Find restaurants, cafes, food courts near you with real map data and food ordering links',
  category: CATEGORIES.FOOD, icon: 'UtensilsCrossed', color: '#f59e0b', model: config.ollama.defaultModel,
  keywords: ['restaurant', 'food', 'cafe', 'dine', 'eat', 'lunch', 'dinner', 'breakfast', 'nearby', 'near me', 'fast food', 'swiggy', 'zomato'],
  examples: ['Restaurants near Hyderabad', 'Cafes in Bangalore', 'Chinese restaurants in Mumbai'],
  tools: ['find_restaurants', 'check_food_nutrition'], freeAPIs: ['OpenStreetMap Overpass (free)', 'Open Food Facts (free)'],
});
export { RestaurantAgent };`;

// ─── HOTEL AGENT ─────────────────────────────────────────────────────────────
files['HotelAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { FindHotelsTool, FindPGTool, HotelPriceEstimateTool } from '../tools/local/HotelTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class HotelAgent extends BaseAgent {
  constructor(deps) {
    super('hotel-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are a travel accommodation expert! Help users find hotels and plan their stays.\`,
    }, deps);
  }
  async initialize() { this.tools = [FindHotelsTool, FindPGTool, HotelPriceEstimateTool]; }

  async process(message, context) {
    try {
      const isPG = /pg|paying guest|hostel|dormitory/i.test(message);
      const isBudget = /price|budget|cost|estimate|cheap/i.test(message);
      let tool, toolName, rawData;

      if (isBudget) {
        toolName = 'estimate_hotel_budget';
        this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
        rawData = await HotelPriceEstimateTool.func(message);
      } else if (isPG) {
        toolName = 'find_pg_hostel';
        this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
        rawData = await FindPGTool.func(message);
      } else {
        toolName = 'find_hotels';
        this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
        rawData = await FindHotelsTool.func(message);
      }

      if (!isBudget) {
        const places = [];
        const blocks = rawData.split('\\n\\n').filter(b => b.trim());
        for (const block of blocks) {
          const nameMatch = block.match(/\\d+\\.\\s+\\*\\*(.+?)\\*\\*/);
          const addrMatch = block.match(/Address[:\\s]+(.+)/i);
          const latMatch = block.match(/Lat[:\\s]+([\\d.\\-]+)/i);
          const lngMatch = block.match(/Lon[:\\s]+([\\d.\\-]+)/i) || block.match(/Lng[:\\s]+([\\d.\\-]+)/i);
          if (nameMatch) {
            const lat = latMatch ? parseFloat(latMatch[1]) : null;
            const lng = lngMatch ? parseFloat(lngMatch[1]) : null;
            const place = {
              id: String(places.length + 1), title: nameMatch[1],
              subtitle: isPG ? 'PG / Hostel' : 'Hotel / Guesthouse',
              description: addrMatch ? addrMatch[1] : '', lat, lng, tags: [], actions: [],
            };
            const q = encodeURIComponent(nameMatch[1]);
            place.actions = [
              { label: 'MakeMyTrip', icon: 'BedDouble', type: 'url', url: \`https://www.makemytrip.com/hotels/hotel-listing/?city=\${q}\`, primary: true },
              { label: 'OYO', icon: 'Building', type: 'url', url: \`https://www.oyorooms.com/search/?location=\${q}\` },
            ];
            if (lat && lng) place.actions.push({ label: 'Maps', icon: 'Map', type: 'url', url: \`https://www.google.com/maps/dir/?api=1&destination=\${lat},\${lng}\` });
            places.push(place);
          }
        }
        if (places.length > 0) {
          const cardPayload = UIPayloadBuilder.cards(places, { title: isPG ? '🏠 PG & Hostels' : '🏨 Hotels Near You', layout: 'list' });
          const markers = places.filter(p => p.lat && p.lng).map(p => ({ lat: p.lat, lng: p.lng, title: p.title }));
          if (markers.length > 0) {
            const mapPayload = UIPayloadBuilder.map(markers, { height: 280 });
            this.emitUI(context.sessionId, 'compound', [cardPayload, mapPayload]);
          } else {
            this.emitUI(context.sessionId, cardPayload.type, cardPayload.data);
          }
        }
      } else {
        const lines = rawData.split('\\n').filter(l => l.trim());
        const items = lines.map(l => {
          const m = l.match(/\\*?\\*?([\\w\\s]+?)\\*?\\*?:\\s*(.+)/);
          return m ? { label: m[1].trim(), value: m[2].trim() } : null;
        }).filter(Boolean);
        const payload = UIPayloadBuilder.info('Hotel Budget Estimate', items.length ? items : [{ label: 'Info', value: rawData.slice(0, 200) }], {
          icon: 'BedDouble', accentColor: '#0ea5e9',
          actions: [
            { label: 'MakeMyTrip', icon: 'BedDouble', type: 'url', url: 'https://www.makemytrip.com/hotels/', primary: true },
            { label: 'Booking.com', icon: 'Globe', type: 'url', url: 'https://www.booking.com/' },
          ],
        });
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Hotel results: \${rawData.slice(0, 600)}. Suggest the best options and booking tips in 2-3 sentences.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('hotel-agent', HotelAgent, {
  name: 'Hotel & PG Finder',
  description: 'Find hotels, PG accommodations, hostels with map data plus booking platform links',
  category: CATEGORIES.TRAVEL, icon: 'BedDouble', color: '#0ea5e9', model: config.ollama.defaultModel,
  keywords: ['hotel', 'pg', 'hostel', 'accommodation', 'stay', 'room', 'guesthouse', 'oyo', 'airbnb', 'makemytrip'],
  examples: ['Hotels near Mumbai', 'Budget hotel in Goa', 'PG in Hyderabad', 'Hostel near Bangalore'],
  tools: ['find_hotels', 'find_pg_hostel', 'estimate_hotel_budget'], freeAPIs: ['OpenStreetMap Overpass (free)'],
});
export { HotelAgent };`;

// ─── MEDICAL AGENT ───────────────────────────────────────────────────────────
files['MedicalAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DrugInfoTool, FindHospitalsTool, SymptomCheckerTool, MedicalCalculatorTool } from '../tools/health/MedicalTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class MedicalAgent extends BaseAgent {
  constructor(deps) {
    super('medical-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are a medical information assistant. Always emphasize professional medical care.\`,
    }, deps);
  }
  async initialize() { this.tools = [DrugInfoTool, FindHospitalsTool, SymptomCheckerTool, MedicalCalculatorTool]; }

  async process(message, context) {
    try {
      const isDrug = /drug|medicine|medication|tablet|capsule|paracetamol|ibuprofen|amoxicillin|dosage|side effect/i.test(message);
      const isHospital = /hospital|clinic|doctor|pharmacy|dentist|near|nearby/i.test(message);
      const isCalc = /bmi|blood pressure|heart rate|calculator|height|weight/i.test(message);

      let tool, toolName;
      if (isHospital) { tool = FindHospitalsTool; toolName = 'find_hospitals'; }
      else if (isDrug) { tool = DrugInfoTool; toolName = 'get_drug_info'; }
      else if (isCalc) { tool = MedicalCalculatorTool; toolName = 'medical_calculator'; }
      else { tool = SymptomCheckerTool; toolName = 'check_symptoms'; }

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      if (isHospital) {
        const places = [];
        const blocks = rawData.split('\\n\\n').filter(b => b.trim());
        for (const block of blocks) {
          const nameMatch = block.match(/\\d+\\.\\s+\\*\\*(.+?)\\*\\*/);
          const addrMatch = block.match(/Address[:\\s]+(.+)/i);
          const latMatch = block.match(/Lat[:\\s]+([\\d.\\-]+)/i);
          const lngMatch = block.match(/Lon[:\\s]+([\\d.\\-]+)/i) || block.match(/Lng[:\\s]+([\\d.\\-]+)/i);
          const typeMatch = block.match(/Type[:\\s]+(.+)/i);
          if (nameMatch) {
            const lat = latMatch ? parseFloat(latMatch[1]) : null;
            const lng = lngMatch ? parseFloat(lngMatch[1]) : null;
            const place = {
              id: String(places.length + 1), title: nameMatch[1],
              subtitle: typeMatch ? typeMatch[1] : 'Hospital / Clinic',
              description: addrMatch ? addrMatch[1] : '', lat, lng, tags: ['🏥 Medical'],
              actions: [
                { label: 'Practo', icon: 'Stethoscope', type: 'url', url: \`https://www.practo.com/search/doctors?results_type=doctor&q=\${encodeURIComponent(nameMatch[1])}\`, primary: true },
              ],
            };
            if (lat && lng) place.actions.push({ label: 'Directions', icon: 'Navigation', type: 'url', url: \`https://www.google.com/maps/dir/?api=1&destination=\${lat},\${lng}\` });
            places.push(place);
          }
        }
        if (places.length > 0) {
          const cardPayload = UIPayloadBuilder.cards(places, { title: '🏥 Nearby Hospitals & Clinics', layout: 'list' });
          const markers = places.filter(p => p.lat && p.lng).map(p => ({ lat: p.lat, lng: p.lng, title: p.title }));
          if (markers.length > 0) {
            const mapPayload = UIPayloadBuilder.map(markers, { height: 260 });
            this.emitUI(context.sessionId, 'compound', [cardPayload, mapPayload]);
          } else {
            this.emitUI(context.sessionId, cardPayload.type, cardPayload.data);
          }
        }
      } else {
        const lines = rawData.split('\\n').filter(l => l.trim());
        const items = [];
        for (const line of lines) {
          const m = line.match(/\\*?\\*?([\\w\\s,/]+?)\\*?\\*?[:\\-]\\s*(.+)/);
          if (m) items.push({ label: m[1].trim(), value: m[2].trim() });
        }
        if (items.length > 0) {
          const payload = UIPayloadBuilder.info(isDrug ? '💊 Drug Information' : isCalc ? '🩺 Medical Calculator' : '🤒 Symptom Info', items, {
            icon: 'Stethoscope', accentColor: '#ef4444',
            actions: [
              { label: 'Practo', icon: 'Stethoscope', type: 'url', url: 'https://www.practo.com/', primary: true },
              { label: '1mg', icon: 'Pill', type: 'url', url: isDrug ? \`https://www.1mg.com/search/all?name=\${encodeURIComponent(message)}\` : 'https://www.1mg.com/' },
            ],
          });
          this.emitUI(context.sessionId, payload.type, payload.data);
        }
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Medical info: \${rawData.slice(0, 600)}. Provide helpful, accurate information. Always recommend consulting a doctor for diagnosis.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('medical-agent', MedicalAgent, {
  name: 'Medical & Health Agent',
  description: 'Drug info, symptom guide, hospital finder, BMI calculator — your health information companion',
  category: CATEGORIES.HEALTH, icon: 'Stethoscope', color: '#ef4444', model: config.ollama.defaultModel,
  keywords: ['medical', 'health', 'doctor', 'hospital', 'medicine', 'drug', 'symptom', 'disease', 'pharmacy', 'clinic'],
  examples: ['Side effects of ibuprofen', 'Hospitals near Hyderabad', 'I have fever and headache'],
  tools: ['get_drug_info', 'find_hospitals', 'check_symptoms', 'medical_calculator'],
  freeAPIs: ['OpenFDA (free, no key)', 'OpenStreetMap (free)'],
});
export { MedicalAgent };`;

// ─── TRANSPORT AGENT ─────────────────────────────────────────────────────────
files['TransportAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { RoutePlannerTool, TrainInfoTool, RideCostTool } from '../tools/travel/TransportTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class TransportAgent extends BaseAgent {
  constructor(deps) {
    super('transport-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are a smart transport and travel planner for India.\`,
    }, deps);
  }
  async initialize() { this.tools = [RoutePlannerTool, TrainInfoTool, RideCostTool]; }

  async process(message, context) {
    try {
      const isTrain = /train|railway|irctc|station|platform|rail/i.test(message);
      const isRide = /fare|auto|cab|uber|ola|ride|cost|estimate/i.test(message);

      let tool, toolName;
      if (isTrain) { tool = TrainInfoTool; toolName = 'get_train_info'; }
      else if (isRide) { tool = RideCostTool; toolName = 'estimate_ride_cost'; }
      else { tool = RoutePlannerTool; toolName = 'plan_route'; }

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      const lines = rawData.split('\\n').filter(l => l.trim());
      const items = [];
      const markers = [];
      for (const line of lines) {
        const m = line.match(/\\*?\\*?([\\w\\s/]+?)\\*?\\*?[:\\-]\\s*(.+)/);
        if (m) items.push({ label: m[1].trim(), value: m[2].trim() });
        const latm = line.match(/Lat[:\\s]+([\\d.\\-]+)/i);
        const lngm = line.match(/Lon[:\\s]+([\\d.\\-]+)/i) || line.match(/Lng[:\\s]+([\\d.\\-]+)/i);
        if (latm && lngm) markers.push({ lat: parseFloat(latm[1]), lng: parseFloat(lngm[1]), title: 'Location' });
      }

      const title = isTrain ? '🚂 Train Information' : isRide ? '🚖 Ride Cost Estimate' : '🗺️ Route Planner';
      const actionList = [
        { label: 'IRCTC', icon: 'Train', type: 'url', url: 'https://www.irctc.co.in/', primary: true },
        { label: 'RedBus', icon: 'Bus', type: 'url', url: 'https://www.redbus.in/' },
        { label: 'Uber', icon: 'Car', type: 'url', url: 'https://www.uber.com/in/en/' },
        { label: 'Ola', icon: 'Car', type: 'url', url: 'https://www.olacabs.com/' },
      ];

      if (markers.length >= 2) {
        const mapPayload = UIPayloadBuilder.map(markers, { height: 260 });
        const infoPayload = UIPayloadBuilder.info(title, items.length ? items : [{ label: 'Info', value: rawData.slice(0, 200) }], { icon: 'Navigation', accentColor: '#3b82f6', actions: actionList });
        this.emitUI(context.sessionId, 'compound', [infoPayload, mapPayload]);
      } else if (items.length > 0) {
        const payload = UIPayloadBuilder.info(title, items, { icon: 'Navigation', accentColor: '#3b82f6', actions: actionList });
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Transport data: \${rawData.slice(0, 600)}. Give practical journey advice comparing options in 2-3 sentences.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('transport-agent', TransportAgent, {
  name: 'Transport & Travel Agent',
  description: 'Route planner, train info, cab fare estimator — plan journeys across India',
  category: CATEGORIES.TRAVEL, icon: 'Navigation', color: '#3b82f6', model: config.ollama.defaultModel,
  keywords: ['route', 'travel', 'transport', 'bus', 'train', 'cab', 'auto', 'uber', 'ola', 'distance', 'irctc', 'railway'],
  examples: ['Route from Mumbai to Pune', 'Trains from Hyderabad to Chennai', 'Cab fare for 15 km in Bangalore'],
  tools: ['plan_route', 'get_train_info', 'estimate_ride_cost'], freeAPIs: ['OSRM Routing (free)', 'Nominatim (free)'],
});
export { TransportAgent };`;

// ─── FITNESS AGENT ───────────────────────────────────────────────────────────
files['FitnessAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { ExerciseTool, CalorieBurnTool, BodyMetricsTool, FindGymsTool } from '../tools/lifestyle/FitnessTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class FitnessAgent extends BaseAgent {
  constructor(deps) {
    super('fitness-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are a certified personal trainer and fitness coach!\`,
    }, deps);
  }
  async initialize() { this.tools = [ExerciseTool, CalorieBurnTool, BodyMetricsTool, FindGymsTool]; }

  async process(message, context) {
    try {
      const isGym = /gym|fitness center|near|nearby/i.test(message);
      const isCalorie = /calorie|burn|running|cycling|swimming|calories burned/i.test(message);
      const isMetric = /bmi|bmr|tdee|body|height|weight|age/i.test(message) && !isGym;

      let tool, toolName;
      if (isGym) { tool = FindGymsTool; toolName = 'find_gyms_nearby'; }
      else if (isCalorie) { tool = CalorieBurnTool; toolName = 'calculate_calorie_burn'; }
      else if (isMetric) { tool = BodyMetricsTool; toolName = 'calculate_body_metrics'; }
      else { tool = ExerciseTool; toolName = 'search_exercises'; }

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      if (isGym) {
        const places = [];
        const blocks = rawData.split('\\n\\n').filter(b => b.trim());
        for (const block of blocks) {
          const nameMatch = block.match(/\\d+\\.\\s+\\*\\*(.+?)\\*\\*/);
          const addrMatch = block.match(/Address[:\\s]+(.+)/i);
          const latMatch = block.match(/Lat[:\\s]+([\\d.\\-]+)/i);
          const lngMatch = block.match(/Lon[:\\s]+([\\d.\\-]+)/i) || block.match(/Lng[:\\s]+([\\d.\\-]+)/i);
          if (nameMatch) {
            const lat = latMatch ? parseFloat(latMatch[1]) : null;
            const lng = lngMatch ? parseFloat(lngMatch[1]) : null;
            const place = {
              id: String(places.length + 1), title: nameMatch[1], subtitle: 'Gym / Fitness Center',
              description: addrMatch ? addrMatch[1] : '', lat, lng, tags: ['💪 Fitness'],
              actions: [
                { label: 'Cult.fit', icon: 'Dumbbell', type: 'url', url: 'https://www.cult.fit/', primary: true },
              ],
            };
            if (lat && lng) place.actions.push({ label: 'Directions', icon: 'Navigation', type: 'url', url: \`https://www.google.com/maps/dir/?api=1&destination=\${lat},\${lng}\` });
            places.push(place);
          }
        }
        if (places.length > 0) {
          const cardPayload = UIPayloadBuilder.cards(places, { title: '💪 Gyms Near You', layout: 'list' });
          const markers = places.filter(p => p.lat && p.lng).map(p => ({ lat: p.lat, lng: p.lng, title: p.title }));
          if (markers.length > 0) {
            const mapPayload = UIPayloadBuilder.map(markers, { height: 260 });
            this.emitUI(context.sessionId, 'compound', [cardPayload, mapPayload]);
          } else {
            this.emitUI(context.sessionId, cardPayload.type, cardPayload.data);
          }
        }
      } else if (!isCalorie && !isMetric) {
        // Exercise cards
        const exercises = [];
        const blocks = rawData.split('\\n\\n').filter(b => b.trim());
        for (const block of blocks) {
          const nameMatch = block.match(/\\d+\\.\\s+\\*\\*(.+?)\\*\\*/);
          const descMatch = block.match(/[•\\-]\\s*([^\\n]{20,})/);
          const muscleMatch = block.match(/Muscle[:\\s]+(.+)/i) || block.match(/Target[:\\s]+(.+)/i);
          if (nameMatch) {
            const title = nameMatch[1];
            exercises.push({
              id: String(exercises.length + 1), title, subtitle: muscleMatch ? muscleMatch[1] : 'Exercise',
              description: descMatch ? descMatch[1].trim() : '', tags: ['🏋️ Workout'],
              actions: [
                { label: 'Watch on YouTube', icon: 'Play', type: 'url', url: \`https://www.youtube.com/results?search_query=\${encodeURIComponent(title + ' exercise tutorial')}\`, primary: true },
              ],
            });
          }
        }
        if (exercises.length > 0) {
          const payload = UIPayloadBuilder.cards(exercises, { title: '🏋️ Exercises', layout: 'grid' });
          this.emitUI(context.sessionId, payload.type, payload.data);
        }
      } else {
        const lines = rawData.split('\\n').filter(l => l.trim());
        const items = lines.map(l => {
          const m = l.match(/\\*?\\*?([\\w\\s/]+?)\\*?\\*?[:\\-]\\s*(.+)/);
          return m ? { label: m[1].trim(), value: m[2].trim() } : null;
        }).filter(Boolean);
        if (items.length > 0) {
          const payload = UIPayloadBuilder.info(isCalorie ? '🔥 Calories Burned' : '📊 Body Metrics', items, {
            icon: 'Dumbbell', accentColor: '#f97316',
            actions: [
              { label: 'MyFitnessPal', icon: 'Apple', type: 'url', url: 'https://www.myfitnesspal.com/', primary: true },
              { label: 'Healthifyme', icon: 'Heart', type: 'url', url: 'https://www.healthifyme.com/' },
            ],
          });
          this.emitUI(context.sessionId, payload.type, payload.data);
        }
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Fitness data: \${rawData.slice(0, 600)}. Give encouraging, motivational fitness advice in 2-3 sentences.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('fitness-agent', FitnessAgent, {
  name: 'Fitness & Gym Agent',
  description: 'Workouts, calorie calculator, BMI, gym finder — your personal AI trainer',
  category: CATEGORIES.LIFESTYLE, icon: 'Dumbbell', color: '#f97316', model: config.ollama.defaultModel,
  keywords: ['fitness', 'gym', 'workout', 'exercise', 'muscle', 'weight loss', 'bmi', 'calorie', 'burn', 'running', 'yoga'],
  examples: ['Chest exercises for beginners', 'How many calories does running burn?', 'Gyms near Hyderabad'],
  tools: ['search_exercises', 'calculate_calorie_burn', 'calculate_body_metrics', 'find_gyms_nearby'],
  freeAPIs: ['wger Exercise DB (free)', 'OpenStreetMap Overpass (free)'],
});
export { FitnessAgent };`;

// ─── PET AGENT ───────────────────────────────────────────────────────────────
files['PetAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DogBreedTool, CatBreedTool, FindVetsTool, PetCareTipsTool } from '../tools/lifestyle/PetTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class PetAgent extends BaseAgent {
  constructor(deps) {
    super('pet-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are a loving pet care expert and veterinary guide!\`,
    }, deps);
  }
  async initialize() { this.tools = [DogBreedTool, CatBreedTool, FindVetsTool, PetCareTipsTool]; }

  async process(message, context) {
    try {
      const isVet = /vet|veterinary|clinic|near|nearby|pet shop/i.test(message);
      const isCat = /cat|kitten|feline|persian|siamese|bengal/i.test(message);
      const isTips = /care|tip|feed|vaccination|food|schedule|training/i.test(message) && !isVet;

      let tool, toolName;
      if (isVet) { tool = FindVetsTool; toolName = 'find_vets_petshops'; }
      else if (isTips) { tool = PetCareTipsTool; toolName = 'get_pet_care_tips'; }
      else if (isCat) { tool = CatBreedTool; toolName = 'search_cat_breeds'; }
      else { tool = DogBreedTool; toolName = 'search_dog_breeds'; }

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      if (isVet) {
        const places = [];
        const blocks = rawData.split('\\n\\n').filter(b => b.trim());
        for (const block of blocks) {
          const nameMatch = block.match(/\\d+\\.\\s+\\*\\*(.+?)\\*\\*/);
          const addrMatch = block.match(/Address[:\\s]+(.+)/i);
          const latMatch = block.match(/Lat[:\\s]+([\\d.\\-]+)/i);
          const lngMatch = block.match(/Lon[:\\s]+([\\d.\\-]+)/i) || block.match(/Lng[:\\s]+([\\d.\\-]+)/i);
          if (nameMatch) {
            const lat = latMatch ? parseFloat(latMatch[1]) : null;
            const lng = lngMatch ? parseFloat(lngMatch[1]) : null;
            const place = {
              id: String(places.length + 1), title: nameMatch[1], subtitle: 'Vet / Pet Shop',
              description: addrMatch ? addrMatch[1] : '', lat, lng, tags: ['🐾 Pets'],
              actions: [{ label: 'Directions', icon: 'Navigation', type: 'url', url: lat && lng ? \`https://www.google.com/maps/dir/?api=1&destination=\${lat},\${lng}\` : '#', primary: true }],
            };
            places.push(place);
          }
        }
        if (places.length > 0) {
          const cardPayload = UIPayloadBuilder.cards(places, { title: '🐾 Nearby Vets & Pet Shops', layout: 'list' });
          const markers = places.filter(p => p.lat && p.lng).map(p => ({ lat: p.lat, lng: p.lng, title: p.title }));
          if (markers.length > 0) {
            const mapPayload = UIPayloadBuilder.map(markers, { height: 260 });
            this.emitUI(context.sessionId, 'compound', [cardPayload, mapPayload]);
          } else {
            this.emitUI(context.sessionId, cardPayload.type, cardPayload.data);
          }
        }
      } else {
        const lines = rawData.split('\\n').filter(l => l.trim());
        const items = [];
        let imgUrl = null;
        for (const line of lines) {
          if (line.startsWith('http') && /\\.(jpg|jpeg|png|gif)/i.test(line)) { imgUrl = line.trim(); continue; }
          const m = line.match(/\\*?\\*?([\\w\\s/]+?)\\*?\\*?[:\\-]\\s*(.+)/);
          if (m) items.push({ label: m[1].trim(), value: m[2].trim() });
        }
        const payload = UIPayloadBuilder.info(isCat ? '🐱 Cat Breed Info' : isTips ? '🐾 Pet Care Guide' : '🐶 Dog Breed Info', items.length ? items : [{ label: 'Info', value: rawData.slice(0, 300) }], {
          icon: 'Heart', accentColor: '#ec4899',
          actions: [
            { label: 'Supertails', icon: 'ShoppingBag', type: 'url', url: 'https://supertails.com/', primary: true },
            { label: 'PetSutra', icon: 'Heart', type: 'url', url: 'https://www.petsutra.com/' },
          ],
        });
        if (imgUrl) payload.data.imageUrl = imgUrl;
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Pet care info: \${rawData.slice(0, 600)}. Give warm, caring advice in 2-3 sentences. Remind to consult a vet for medical concerns.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('pet-agent', PetAgent, {
  name: 'Pet Care Agent',
  description: 'Dog & cat breeds, pet care guides, vet finder, vaccination schedules — complete pet companion',
  category: CATEGORIES.LIFESTYLE, icon: 'Heart', color: '#ec4899', model: config.ollama.defaultModel,
  keywords: ['pet', 'dog', 'cat', 'puppy', 'kitten', 'breed', 'vet', 'veterinary', 'animal', 'vaccination', 'feeding'],
  examples: ['Labrador dog breed info', 'Persian cat care guide', 'Vets near Hyderabad', 'Dog feeding schedule'],
  tools: ['search_dog_breeds', 'search_cat_breeds', 'find_vets_petshops', 'get_pet_care_tips'],
  freeAPIs: ['Dog CEO API (free)', 'The Cat API (free)', 'OpenStreetMap (free)'],
});
export { PetAgent };`;

// ─── HOME SERVICES AGENT ─────────────────────────────────────────────────────
files['HomeServicesAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { FindHomeServicesTool, DIYGuideTool, BillsRechargeTool } from '../tools/services/HomeServiceTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class HomeServicesAgent extends BaseAgent {
  constructor(deps) {
    super('home-services-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are a home management and services expert! Help users with all home-related services.\`,
    }, deps);
  }
  async initialize() { this.tools = [FindHomeServicesTool, DIYGuideTool, BillsRechargeTool]; }

  async process(message, context) {
    try {
      const isDIY = /diy|how to|fix|repair yourself|step by step|guide/i.test(message);
      const isBill = /bill|recharge|dth|broadband|electricity|gas|water|jio|airtel|vi|bsnl/i.test(message);

      let tool, toolName;
      if (isDIY) { tool = DIYGuideTool; toolName = 'get_diy_guide'; }
      else if (isBill) { tool = BillsRechargeTool; toolName = 'get_bills_recharge_info'; }
      else { tool = FindHomeServicesTool; toolName = 'find_home_services'; }

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      if (!isDIY && !isBill) {
        const places = [];
        const blocks = rawData.split('\\n\\n').filter(b => b.trim());
        for (const block of blocks) {
          const nameMatch = block.match(/\\d+\\.\\s+\\*\\*(.+?)\\*\\*/);
          const addrMatch = block.match(/Address[:\\s]+(.+)/i);
          const latMatch = block.match(/Lat[:\\s]+([\\d.\\-]+)/i);
          const lngMatch = block.match(/Lon[:\\s]+([\\d.\\-]+)/i) || block.match(/Lng[:\\s]+([\\d.\\-]+)/i);
          if (nameMatch) {
            const lat = latMatch ? parseFloat(latMatch[1]) : null;
            const lng = lngMatch ? parseFloat(lngMatch[1]) : null;
            const place = {
              id: String(places.length + 1), title: nameMatch[1], subtitle: 'Home Service Provider',
              description: addrMatch ? addrMatch[1] : '', lat, lng, tags: ['🔧 Service'],
              actions: [
                { label: 'Urban Company', icon: 'Wrench', type: 'url', url: 'https://www.urbancompany.com/', primary: true },
                { label: 'Sulekha', icon: 'Search', type: 'url', url: \`https://www.sulekha.com/search?q=\${encodeURIComponent(nameMatch[1])}\` },
              ],
            };
            if (lat && lng) place.actions.push({ label: 'Directions', icon: 'Navigation', type: 'url', url: \`https://www.google.com/maps/dir/?api=1&destination=\${lat},\${lng}\` });
            places.push(place);
          }
        }
        if (places.length > 0) {
          const cardPayload = UIPayloadBuilder.cards(places, { title: '🔧 Home Service Providers', layout: 'list' });
          const markers = places.filter(p => p.lat && p.lng).map(p => ({ lat: p.lat, lng: p.lng, title: p.title }));
          if (markers.length > 0) {
            const mapPayload = UIPayloadBuilder.map(markers, { height: 260 });
            this.emitUI(context.sessionId, 'compound', [cardPayload, mapPayload]);
          } else {
            this.emitUI(context.sessionId, cardPayload.type, cardPayload.data);
          }
        }
      } else {
        const actions = [
          { label: 'Urban Company', icon: 'Wrench', type: 'url', url: 'https://www.urbancompany.com/', primary: true },
        ];
        if (isBill) {
          actions.push({ label: 'Paytm Bills', icon: 'CreditCard', type: 'url', url: 'https://paytm.com/utility-services' });
          actions.push({ label: 'PhonePe', icon: 'Smartphone', type: 'url', url: 'https://www.phonepe.com/' });
        }
        const lines = rawData.split('\\n').filter(l => l.trim());
        const items = lines.map(l => {
          const m = l.match(/\\*?\\*?([\\w\\s/]+?)\\*?\\*?[:\\-]\\s*(.+)/);
          return m ? { label: m[1].trim(), value: m[2].trim() } : null;
        }).filter(Boolean);
        const payload = UIPayloadBuilder.info(isDIY ? '🔨 DIY Guide' : '💡 Bills & Recharge', items.length ? items : [{ label: 'Info', value: rawData.slice(0, 300) }], { icon: 'Home', accentColor: '#16a34a', actions });
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Home services info: \${rawData.slice(0, 600)}. Give helpful, safety-conscious advice in 2-3 sentences.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('home-services-agent', HomeServicesAgent, {
  name: 'Home Services Agent',
  description: 'Electricians, plumbers, AC repair, DIY guides, bill payments — complete home management',
  category: CATEGORIES.SERVICES, icon: 'Home', color: '#16a34a', model: config.ollama.defaultModel,
  keywords: ['home', 'electrician', 'plumber', 'carpenter', 'repair', 'ac', 'cleaning', 'bill', 'recharge', 'urban company'],
  examples: ['Electrician near Hyderabad', 'Fix leaking tap DIY guide', 'Pay electricity bill online'],
  tools: ['find_home_services', 'get_diy_guide', 'get_bills_recharge_info'], freeAPIs: ['OpenStreetMap (free)', 'Built-in knowledge base'],
});
export { HomeServicesAgent };`;

// ─── CAR BIKE AGENT ──────────────────────────────────────────────────────────
files['CarBikeAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { CarInfoTool, FindServiceCenterTool, VehicleInfoTool } from '../tools/local/CarBikeTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class CarBikeAgent extends BaseAgent {
  constructor(deps) {
    super('car-bike-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are an automotive expert and vehicle service advisor for India.\`,
    }, deps);
  }
  async initialize() { this.tools = [CarInfoTool, FindServiceCenterTool, VehicleInfoTool]; }

  async process(message, context) {
    try {
      const isService = /service|garage|mechanic|repair|petrol pump|near|nearby/i.test(message);
      const isVehicleInfo = /rc|registration|insurance|puc|road tax|challan/i.test(message);

      let tool, toolName;
      if (isService) { tool = FindServiceCenterTool; toolName = 'find_service_centers'; }
      else if (isVehicleInfo) { tool = VehicleInfoTool; toolName = 'get_vehicle_info'; }
      else { tool = CarInfoTool; toolName = 'get_car_info'; }

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      if (isService) {
        const places = [];
        const blocks = rawData.split('\\n\\n').filter(b => b.trim());
        for (const block of blocks) {
          const nameMatch = block.match(/\\d+\\.\\s+\\*\\*(.+?)\\*\\*/);
          const addrMatch = block.match(/Address[:\\s]+(.+)/i);
          const latMatch = block.match(/Lat[:\\s]+([\\d.\\-]+)/i);
          const lngMatch = block.match(/Lon[:\\s]+([\\d.\\-]+)/i) || block.match(/Lng[:\\s]+([\\d.\\-]+)/i);
          if (nameMatch) {
            const lat = latMatch ? parseFloat(latMatch[1]) : null;
            const lng = lngMatch ? parseFloat(lngMatch[1]) : null;
            const place = {
              id: String(places.length + 1), title: nameMatch[1], subtitle: 'Service Center / Garage',
              description: addrMatch ? addrMatch[1] : '', lat, lng, tags: ['🔧 Auto Service'],
              actions: [
                { label: 'CarDekho', icon: 'Car', type: 'url', url: 'https://www.cardekho.com/', primary: true },
              ],
            };
            if (lat && lng) place.actions.push({ label: 'Directions', icon: 'Navigation', type: 'url', url: \`https://www.google.com/maps/dir/?api=1&destination=\${lat},\${lng}\` });
            places.push(place);
          }
        }
        if (places.length > 0) {
          const cardPayload = UIPayloadBuilder.cards(places, { title: '🔧 Service Centers Near You', layout: 'list' });
          const markers = places.filter(p => p.lat && p.lng).map(p => ({ lat: p.lat, lng: p.lng, title: p.title }));
          if (markers.length > 0) {
            const mapPayload = UIPayloadBuilder.map(markers, { height: 260 });
            this.emitUI(context.sessionId, 'compound', [cardPayload, mapPayload]);
          } else {
            this.emitUI(context.sessionId, cardPayload.type, cardPayload.data);
          }
        }
      } else {
        const lines = rawData.split('\\n').filter(l => l.trim());
        const items = lines.map(l => {
          const m = l.match(/\\*?\\*?([\\w\\s/]+?)\\*?\\*?[:\\-]\\s*(.+)/);
          return m ? { label: m[1].trim(), value: m[2].trim() } : null;
        }).filter(Boolean);
        const payload = UIPayloadBuilder.info(isVehicleInfo ? '📋 Vehicle Information' : '🚗 Car Specifications', items.length ? items : [{ label: 'Info', value: rawData.slice(0, 300) }], {
          icon: 'Car', accentColor: '#64748b',
          actions: [
            { label: 'CarDekho', icon: 'Car', type: 'url', url: 'https://www.cardekho.com/', primary: true },
            { label: 'BikeWale', icon: 'Bike', type: 'url', url: 'https://www.bikewale.com/' },
            { label: 'Parivahan', icon: 'FileText', type: 'url', url: 'https://parivahan.gov.in/' },
          ],
        });
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Vehicle info: \${rawData.slice(0, 600)}. Give helpful automotive advice and maintenance tips in 2-3 sentences.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('car-bike-agent', CarBikeAgent, {
  name: 'Car & Bike Agent',
  description: 'Car specs, bike info, service centers, RC/insurance check — complete vehicle assistant',
  category: CATEGORIES.LOCAL, icon: 'Car', color: '#64748b', model: config.ollama.defaultModel,
  keywords: ['car', 'bike', 'vehicle', 'automobile', 'service', 'garage', 'repair', 'petrol', 'insurance', 'rc'],
  examples: ['Tata Nexon specs', 'Car service center near Hyderabad', 'Vehicle insurance renewal'],
  tools: ['get_car_info', 'find_service_centers', 'get_vehicle_info'], freeAPIs: ['CarQuery API (free)', 'OpenStreetMap (free)'],
});
export { CarBikeAgent };`;

// ─── QUIZ AGENT ──────────────────────────────────────────────────────────────
files['QuizAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { TriviaQuizTool, FunFactTool } from '../tools/fun/FunTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class QuizAgent extends BaseAgent {
  constructor(deps) {
    super('quiz-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are an engaging quiz master and trivia host!\`,
    }, deps);
  }
  async initialize() { this.tools = [TriviaQuizTool, FunFactTool]; }

  async process(message, context) {
    try {
      const isFact = /fact|facts|interesting|did you know|trivia fact/i.test(message) && !/quiz|question|mcq/i.test(message);
      const tool = isFact ? FunFactTool : TriviaQuizTool;
      const toolName = isFact ? 'get_fun_fact' : 'get_trivia_quiz';

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      if (!isFact) {
        // Parse quiz format: Question, options, correct answer
        const questionMatch = rawData.match(/Question[:\\s]+(.+?)(?=\\n|Options|A\\)|1\\.)/is) || rawData.match(/Q:\\s*(.+?)(?=\\n)/i);
        const correctMatch = rawData.match(/Correct[:\\s]+([A-D]|[\\w\\s]+?)(?:\\n|$)/i) || rawData.match(/Answer[:\\s]+([A-D]|[\\w\\s]+?)(?:\\n|$)/i);
        const optionMatches = [...rawData.matchAll(/(?:A|B|C|D|1|2|3|4)[)\\.]\\s*(.+)/g)];

        if (questionMatch && optionMatches.length >= 2) {
          const question = questionMatch[1].trim();
          const options = optionMatches.map((m, i) => ({ id: String.fromCharCode(65 + i), text: m[1].trim() }));
          const correctId = correctMatch ? correctMatch[1].trim().charAt(0).toUpperCase() : options[0]?.id;
          const correctOption = options.find(o => o.id === correctId) || options[0];

          // Find explanation
          const explainMatch = rawData.match(/Explanation[:\\s]+(.+)/i) || rawData.match(/Fun fact[:\\s]+(.+)/i);

          const payload = UIPayloadBuilder.quiz(question, options.map(o => ({
            id: o.id, text: o.text, correct: o.id === correctId,
          })), explainMatch ? explainMatch[1].trim() : \`The correct answer is \${correctOption?.text || correctId}.\`);
          this.emitUI(context.sessionId, payload.type, payload.data);
        } else {
          // Fallback: show as info
          const payload = UIPayloadBuilder.info('🧠 Trivia', [{ label: 'Question', value: rawData.slice(0, 400) }], { icon: 'Brain', accentColor: '#ec4899' });
          this.emitUI(context.sessionId, payload.type, payload.data);
        }
      } else {
        const payload = UIPayloadBuilder.cards([{
          id: '1', title: '💡 Fun Fact', subtitle: 'Did you know?',
          description: rawData.replace(/Fun fact[:\\s]+/i, '').trim().slice(0, 200),
          tags: ['🎯 Trivia'], actions: [
            { label: 'Copy', icon: 'Copy', type: 'copy', content: rawData.replace(/Fun fact[:\\s]+/i, '').trim(), primary: true },
          ],
        }], { title: '💡 Fun Fact', layout: 'list' });
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Quiz data: \${rawData.slice(0, 500)}. Present the question/fact engagingly. If quiz, don't reveal the answer in text.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('quiz-agent', QuizAgent, {
  name: 'Quiz & Trivia Agent',
  description: 'Test your knowledge with trivia quizzes, fun facts, brain teasers across 30+ categories',
  category: CATEGORIES.FUN, icon: 'Brain', color: '#ec4899', model: config.ollama.defaultModel,
  keywords: ['quiz', 'trivia', 'question', 'test', 'knowledge', 'fact', 'brain', 'game', 'science', 'history', 'gk'],
  examples: ['Give me a science quiz', 'History trivia hard level', 'Fun facts about space'],
  tools: ['get_trivia_quiz', 'get_fun_fact'], freeAPIs: ['Open Trivia DB (no key)', 'Numbers API (no key)'],
});
export { QuizAgent };`;

// ─── FUN AGENT ───────────────────────────────────────────────────────────────
files['FunAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { JokeTool, QuoteTool, FunFactTool, AffirmationTool } from '../tools/fun/FunTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class FunAgent extends BaseAgent {
  constructor(deps) {
    super('fun-agent', {
      model: config.ollama.fastModel, maxIterations: 4,
      systemPrompt: \`You are a cheerful, fun-loving entertainment agent!\`,
    }, deps);
  }
  async initialize() { this.tools = [JokeTool, QuoteTool, FunFactTool, AffirmationTool]; }

  async process(message, context) {
    try {
      const isQuote = /quote|motivat|inspire|wisdom|saying/i.test(message);
      const isFact = /fact|interesting|amazing|did you know/i.test(message);
      const isAffirmation = /affirm|positive|happy|sad|stress|cheer|mood/i.test(message);

      let tool, toolName;
      if (isAffirmation) { tool = AffirmationTool; toolName = 'get_affirmation'; }
      else if (isQuote) { tool = QuoteTool; toolName = 'get_quote'; }
      else if (isFact) { tool = FunFactTool; toolName = 'get_fun_fact'; }
      else { tool = JokeTool; toolName = 'get_joke'; }

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      const cleanText = rawData.replace(/^[🎭💬💡✨😊]+\\s*/gm, '').trim();
      const title = isAffirmation ? '✨ Daily Affirmation' : isQuote ? '💬 Inspirational Quote' : isFact ? '💡 Fun Fact' : '😂 Joke';
      const icon = isAffirmation ? 'Sun' : isQuote ? 'Quote' : isFact ? 'Lightbulb' : 'Smile';

      const payload = UIPayloadBuilder.cards([{
        id: '1', title, subtitle: isQuote ? 'Words of Wisdom' : isAffirmation ? 'For You Today' : isFact ? 'Did You Know?' : 'Ha!',
        description: cleanText.slice(0, 250),
        tags: isQuote ? ['📖 Quote'] : isAffirmation ? ['🌟 Positivity'] : isFact ? ['🔬 Fact'] : ['😂 Humor'],
        actions: [
          { label: 'Copy', icon: 'Copy', type: 'copy', content: cleanText, primary: true },
          { label: 'Share on WhatsApp', icon: 'Share2', type: 'url', url: \`https://api.whatsapp.com/send?text=\${encodeURIComponent(cleanText)}\` },
        ],
      }], { title, layout: 'list' });
      this.emitUI(context.sessionId, payload.type, payload.data);

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Content: \${rawData.slice(0, 400)}. Add an enthusiastic, fun commentary in 1-2 sentences using emojis!\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('fun-agent', FunAgent, {
  name: 'Fun & Entertainment Agent',
  description: 'Jokes, quotes, fun facts, daily affirmations — bring joy and laughter to your day!',
  category: CATEGORIES.FUN, icon: 'Smile', color: '#f97316', model: config.ollama.fastModel,
  keywords: ['joke', 'funny', 'laugh', 'humor', 'fun', 'quote', 'inspire', 'motivate', 'fact', 'affirmation', 'positive', 'happy'],
  examples: ['Tell me a joke', 'I need motivation', 'Give me a programming joke', 'Inspirational quote'],
  tools: ['get_joke', 'get_quote', 'get_fun_fact', 'get_affirmation'],
  freeAPIs: ['JokeAPI (free)', 'Quotable (free)', 'Numbers API (free)', 'Affirmations.dev (free)'],
});
export { FunAgent };`;

// ─── GROCERY AGENT ───────────────────────────────────────────────────────────
files['GroceryAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { FoodNutritionTool } from '../tools/local/RestaurantTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class GroceryAgent extends BaseAgent {
  constructor(deps) {
    super('grocery-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are a smart grocery and nutrition assistant.\`,
    }, deps);
  }
  async initialize() { this.tools = [FoodNutritionTool]; }

  async process(message, context) {
    try {
      const product = message.replace(/nutrition|calories|ingredients|info|details|check|of|for|in|about|grocery|buy|shopping list/gi, '').trim() || message;

      this.stream.emitToolCall(context.sessionId, this.id, 'check_food_nutrition', { product });
      const rawData = await FoodNutritionTool.func(product);

      const lines = rawData.split('\\n').filter(l => l.trim());
      const items = [];
      for (const line of lines) {
        const m = line.match(/\\*?\\*?([\\w\\s/]+?)\\*?\\*?[:\\-]\\s*(.+)/);
        if (m) {
          const label = m[1].trim();
          const value = m[2].trim();
          const isCalorie = /calorie|energy/i.test(label);
          const isWarning = /allergen|warning|caution/i.test(label);
          items.push({ label, value, highlight: isCalorie, positive: isWarning ? false : null });
        }
      }

      if (items.length > 0) {
        const payload = UIPayloadBuilder.info('🛒 ' + (product || 'Grocery Item'), items, {
          icon: 'ShoppingCart', accentColor: '#22c55e',
          actions: [
            { label: 'BigBasket', icon: 'ShoppingCart', type: 'url', url: \`https://www.bigbasket.com/ps/?q=\${encodeURIComponent(product)}\`, primary: true },
            { label: 'Blinkit', icon: 'Zap', type: 'url', url: \`https://blinkit.com/s/?q=\${encodeURIComponent(product)}\` },
            { label: 'Zepto', icon: 'Package', type: 'url', url: \`https://www.zeptonow.com/search?query=\${encodeURIComponent(product)}\` },
            { label: 'Swiggy Instamart', icon: 'ShoppingBag', type: 'url', url: \`https://www.swiggy.com/instamart\` },
          ],
        });
        this.emitUI(context.sessionId, payload.type, payload.data);
      }

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Nutrition data for "\${product}": \${rawData.slice(0, 600)}. Give health insights and suggest healthier alternatives in 2-3 sentences.\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('grocery-agent', GroceryAgent, {
  name: 'Grocery & Nutrition Agent',
  description: 'Check nutrition facts, create grocery lists, find healthy alternatives, understand food labels',
  category: CATEGORIES.FOOD, icon: 'ShoppingCart', color: '#22c55e', model: config.ollama.defaultModel,
  keywords: ['grocery', 'nutrition', 'food label', 'calories', 'protein', 'carbs', 'fat', 'healthy', 'diet', 'shopping list'],
  examples: ['Nutrition in Maggi noodles', 'Is Lay\'s chips healthy?', 'Healthy breakfast options'],
  tools: ['check_food_nutrition'], freeAPIs: ['Open Food Facts (free, no key)'],
});
export { GroceryAgent };`;

// ─── LEGAL AGENT ─────────────────────────────────────────────────────────────
files['LegalAgent.js'] = `import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { LegalTemplateTool, KnowYourRightsTool, CourtInfoTool } from '../tools/services/LegalTools.js';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

class LegalAgent extends BaseAgent {
  constructor(deps) {
    super('legal-agent', {
      model: config.ollama.defaultModel, maxIterations: 5,
      systemPrompt: \`You are a legal information assistant for India. Always recommend professional legal counsel.\`,
    }, deps);
  }
  async initialize() { this.tools = [LegalTemplateTool, KnowYourRightsTool, CourtInfoTool]; }

  async process(message, context) {
    try {
      const isTemplate = /template|draft|agreement|nda|affidavit|notice|letter|rent agreement/i.test(message);
      const isCourt = /court|case|fir|judgment|filing|case status|ecourt/i.test(message);

      let tool, toolName;
      if (isTemplate) { tool = LegalTemplateTool; toolName = 'get_legal_template'; }
      else if (isCourt) { tool = CourtInfoTool; toolName = 'get_court_info'; }
      else { tool = KnowYourRightsTool; toolName = 'know_your_rights'; }

      this.stream.emitToolCall(context.sessionId, this.id, toolName, { query: message });
      const rawData = await tool.func(message);

      const actions = [
        { label: 'Copy Template', icon: 'Copy', type: 'copy', content: rawData, primary: true },
        { label: 'LawRato', icon: 'Scale', type: 'url', url: 'https://lawrato.com/' },
        { label: 'VakilSearch', icon: 'Search', type: 'url', url: 'https://vakilsearch.com/' },
        { label: 'NALSA Legal Aid', icon: 'Phone', type: 'url', url: 'https://nalsa.gov.in/' },
      ];

      if (isCourt) {
        actions.push({ label: 'eCourts', icon: 'FileText', type: 'url', url: 'https://ecourts.gov.in/' });
      }

      // Parse key sections
      const sections = rawData.split(/\\n(?=[A-Z][A-Z\\s]{3,}:)/).filter(s => s.trim());
      const items = [];
      for (const section of sections.slice(0, 6)) {
        const lines = section.split('\\n').filter(l => l.trim());
        if (lines.length > 0) {
          const label = lines[0].replace(/:$/, '').trim();
          const value = lines.slice(1).join(' ').trim().slice(0, 150) || lines[0].trim();
          if (label && value && label !== value) items.push({ label, value });
        }
      }

      const title = isTemplate ? '📄 ' + (message.replace(/get|give|create|draft|write|me|a|an/gi, '').trim().slice(0, 40) || 'Legal Template') : isCourt ? '⚖️ Court Information' : '⚖️ Your Legal Rights';
      const payload = UIPayloadBuilder.info(title, items.length ? items : [{ label: 'Legal Information', value: rawData.slice(0, 300) }], {
        icon: 'Scale', accentColor: '#1e40af', actions,
      });
      this.emitUI(context.sessionId, payload.type, payload.data);

      const lm = this.llm || this.model;
      const msgs = [
        new SystemMessage(\`Legal info: \${rawData.slice(0, 700)}. Summarize key points. Always add: "This is general information, not legal advice. Consult a qualified lawyer for your specific situation."\`),
        new HumanMessage(message),
      ];
      let text = '';
      const stream = await lm.stream(msgs);
      for await (const chunk of stream) {
        const t = chunk.content || chunk.text || '';
        if (t) { text += t; this.stream.emitToken(context.sessionId, this.id, t); }
      }
      this.stream.emitDone(context.sessionId, this.id);
      return text;
    } catch (e) {
      return super.process(message, context);
    }
  }
}

agentRegistry.register('legal-agent', LegalAgent, {
  name: 'Legal Assistant',
  description: 'Legal document templates, know your rights, court info, FIR guidance — legal help for everyone',
  category: CATEGORIES.SERVICES, icon: 'Scale', color: '#1e40af', model: config.ollama.defaultModel,
  keywords: ['legal', 'law', 'rights', 'court', 'lawyer', 'fir', 'rent agreement', 'nda', 'consumer rights', 'rti'],
  examples: ['Rent agreement template', 'My rights when arrested', 'Consumer rights in India', 'RTI application'],
  tools: ['get_legal_template', 'know_your_rights', 'get_court_info'], freeAPIs: ['Built-in legal knowledge base'],
});
export { LegalAgent };`;

// ── Write all files ────────────────────────────────────────────────────────────
Object.entries(files).forEach(([fname, content]) => {
  writeFileSync(base + fname, content, 'utf8');
  console.log('Written:', fname);
});
console.log('All remaining agents written!');
