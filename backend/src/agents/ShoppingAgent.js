import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DynamicTool } from '@langchain/core/tools';
import axios from 'axios';
import { UIPayloadBuilder } from '../core/UIPayloadBuilder.js';
import { config } from '../config/index.js';

// ── Helpers ────────────────────────────────────────────────────────────────────

const toINR = (usd) => Math.round(usd * 83);

function simulatePlatformPrices(inrPrice, productName) {
  const platforms = [
    { name: 'Amazon',          emoji: '🛒', delta:  0.02, delivery: '2-5 days',     freeAbove: 499,  color: '#FF9900' },
    { name: 'Flipkart',        emoji: '🛍️', delta: -0.05, delivery: '3-6 days',     freeAbove: 499,  color: '#2874F0' },
    { name: 'Zepto',           emoji: '⚡', delta:  0.08, delivery: '10 min',        freeAbove: null, color: '#8B5CF6' },
    { name: 'Blinkit',         emoji: '⚡', delta:  0.06, delivery: '10-15 min',     freeAbove: null, color: '#F5A623' },
    { name: 'BigBasket',       emoji: '🧺', delta: -0.03, delivery: 'Scheduled',     freeAbove: 599,  color: '#84CC16' },
    { name: 'Swiggy Instamart',emoji: '🚀', delta:  0.09, delivery: '15-30 min',     freeAbove: null, color: '#F97316' },
  ];
  const seed = productName.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return platforms
    .map((p, i) => {
      const variance = ((seed * (i + 1)) % 15 - 7) / 100;
      const price = Math.round(inrPrice * (1 + p.delta + variance));
      const inStock = (seed + i) % 7 !== 0;
      const freeDelivery = p.freeAbove ? price > p.freeAbove : false;
      const deliveryFee = freeDelivery ? 0 : (p.freeAbove ? 49 : 25);
      return { ...p, price, inStock, freeDelivery, deliveryFee };
    })
    .sort((a, b) => a.price - b.price);
}

function calcTrustScore(reviews = []) {
  if (!reviews.length) return { score: 72, label: 'No reviews yet', flags: [], color: '#F59E0B' };
  const ratings = reviews.map(r => r.rating);
  const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  const all5Ratio = ratings.filter(r => r === 5).length / ratings.length;
  const hasTextRatio = reviews.filter(r => r.body && r.body.length > 20).length / reviews.length;
  let score = 60 + Math.round(avg * 6) - Math.round(all5Ratio * 15) + Math.round(hasTextRatio * 10);
  score = Math.min(98, Math.max(40, score));
  const flags = [];
  if (all5Ratio > 0.7) flags.push('Unusually high 5-star ratio — may include incentivised reviews');
  if (hasTextRatio < 0.3) flags.push('Few detailed text reviews');
  if (reviews.length < 5) flags.push('Limited review count');
  const label = score >= 80 ? 'Highly Trusted' : score >= 65 ? 'Generally Trusted' : 'Review with Caution';
  const color = score >= 80 ? '#10B981' : score >= 65 ? '#F59E0B' : '#EF4444';
  return { score, label, flags, color };
}

function getReturnPolicy(category) {
  const policies = {
    smartphones:   '7-day return for defects',
    laptops:       '7-day manufacturer defect return',
    tablets:       '7-day return for defects',
    groceries:     'No return (perishable goods)',
    furniture:     '30-day return, assembly issues covered',
    'mens-shirts': '30-day easy return/exchange',
    'womens-dresses': '30-day easy return/exchange',
    tops:          '30-day easy return/exchange',
    'skin-care':   '15-day return, unopened only',
    beauty:        '15-day return, unopened only',
  };
  return policies[category] || '15-day easy return';
}

// ── Tools ──────────────────────────────────────────────────────────────────────

const SearchProductsTool = new DynamicTool({
  name: 'search_products',
  description: 'Search for products by name or description. Input: search query string.',
  func: async (query) => {
    try {
      const res = await axios.get(
        `${config.apis.dummyJSON}/products/search?q=${encodeURIComponent(query)}&limit=20`,
        { timeout: 8000 }
      );
      const products = res.data.products || [];
      if (!products.length) return `No products found for: ${query}`;
      return JSON.stringify(
        products.slice(0, 10).map(p => ({
          id: p.id,
          title: p.title,
          brand: p.brand,
          priceINR: toINR(p.price),
          discount: Math.round(p.discountPercentage),
          rating: p.rating,
          stock: p.stock,
          category: p.category,
          thumbnail: p.thumbnail,
          returnPolicy: getReturnPolicy(p.category),
        }))
      );
    } catch (e) { return `Search error: ${e.message}`; }
  },
});

const GetProductDetailsTool = new DynamicTool({
  name: 'get_product_details',
  description: 'Get full product details including reviews, trust score, and price comparison. Input: product ID.',
  func: async (id) => {
    try {
      const res = await axios.get(`${config.apis.dummyJSON}/products/${parseInt(id)}`, { timeout: 8000 });
      const p = res.data;
      const inrPrice = toINR(p.price);
      const trust = calcTrustScore(p.reviews || []);
      const platforms = simulatePlatformPrices(inrPrice, p.title);
      return JSON.stringify({
        id: p.id, title: p.title, description: p.description,
        brand: p.brand, category: p.category,
        priceINR: inrPrice, discount: Math.round(p.discountPercentage),
        rating: p.rating, stock: p.stock,
        reviews: (p.reviews || []).slice(0, 5),
        trustScore: trust,
        platformPrices: platforms,
        returnPolicy: getReturnPolicy(p.category),
        cheapestPlatform: platforms[0]?.name,
        cheapestPrice: platforms[0]?.price,
      });
    } catch (e) { return `Product error: ${e.message}`; }
  },
});

const GetDealsTool = new DynamicTool({
  name: 'get_deals',
  description: 'Get products with the highest discounts. Input: category name or "all".',
  func: async (category) => {
    try {
      const url = category && category !== 'all'
        ? `${config.apis.dummyJSON}/products/category/${encodeURIComponent(category)}?limit=30`
        : `${config.apis.dummyJSON}/products?limit=60`;
      const res = await axios.get(url, { timeout: 8000 });
      const products = (res.data.products || [])
        .sort((a, b) => b.discountPercentage - a.discountPercentage)
        .slice(0, 8);
      return JSON.stringify(
        products.map(p => ({
          id: p.id, title: p.title, brand: p.brand,
          priceINR: toINR(p.price),
          discount: Math.round(p.discountPercentage),
          rating: p.rating, category: p.category, thumbnail: p.thumbnail,
        }))
      );
    } catch (e) { return `Deals error: ${e.message}`; }
  },
});

const BudgetOptimizerTool = new DynamicTool({
  name: 'optimize_budget',
  description: 'Find best-value products within a budget in INR. Input: JSON like {"budget":50000,"category":"smartphones"}.',
  func: async (input) => {
    try {
      const { budget = 10000, category = 'all' } = JSON.parse(input);
      const url = category && category !== 'all'
        ? `${config.apis.dummyJSON}/products/category/${encodeURIComponent(category)}?limit=50`
        : `${config.apis.dummyJSON}/products?limit=100`;
      const res = await axios.get(url, { timeout: 8000 });
      const products = (res.data.products || [])
        .map(p => ({ ...p, priceINR: toINR(p.price) }))
        .filter(p => p.priceINR <= budget)
        .map(p => ({
          ...p,
          valueScore: (p.rating * 15) + p.discountPercentage - (p.priceINR / budget * 20),
        }))
        .sort((a, b) => b.valueScore - a.valueScore)
        .slice(0, 8);
      if (!products.length) return `No products found under ₹${budget}${category !== 'all' ? ` in ${category}` : ''}.`;
      return JSON.stringify(
        products.map(p => ({
          id: p.id, title: p.title, brand: p.brand,
          priceINR: p.priceINR, discount: Math.round(p.discountPercentage),
          rating: p.rating, category: p.category,
          valueScore: Math.round(p.valueScore), thumbnail: p.thumbnail,
        }))
      );
    } catch (e) { return `Budget optimizer error: ${e.message}`; }
  },
});

const GetGroceryInfoTool = new DynamicTool({
  name: 'get_grocery_info',
  description: 'Get nutritional info and labels for grocery/food items. Input: food item name.',
  func: async (query) => {
    try {
      const res = await axios.get(
        `${config.apis.openFoodFacts}/cgi/search.pl?search_terms=${encodeURIComponent(query)}&json=1&page_size=5`,
        { timeout: 10000, headers: { 'User-Agent': 'AgentOS/2.0 (agentOS shopping assistant)' } }
      );
      const products = (res.data.products || []).filter(p => p.product_name);
      if (!products.length) return `No grocery info found for: ${query}`;
      return JSON.stringify(
        products.slice(0, 4).map(p => ({
          name: p.product_name,
          brand: p.brands,
          nutriscore: p.nutriscore_grade?.toUpperCase(),
          labels: p.labels?.split(',').slice(0, 5).map(l => l.trim()),
          ingredients: p.ingredients_text?.slice(0, 200),
          allergens: p.allergens_tags?.map(a => a.replace('en:', '')),
          calories: p.nutriments?.['energy-kcal_100g'],
          vegan: p.labels?.toLowerCase().includes('vegan'),
          glutenFree: p.labels?.toLowerCase().includes('gluten-free'),
        }))
      );
    } catch (e) { return `Grocery info error: ${e.message}`; }
  },
});

const ComparePricesTool = new DynamicTool({
  name: 'compare_prices',
  description: 'Compare prices of a product across 6 platforms. Input: JSON like {"productId":1,"productName":"iPhone","priceINR":80000}.',
  func: async (input) => {
    try {
      const { productId, productName, priceINR } = JSON.parse(input);
      let finalPrice = priceINR;
      let finalName = productName;
      if (productId && !priceINR) {
        const res = await axios.get(`${config.apis.dummyJSON}/products/${productId}`, { timeout: 6000 });
        finalPrice = toINR(res.data.price);
        finalName = res.data.title;
      }
      const platforms = simulatePlatformPrices(finalPrice, finalName);
      return JSON.stringify({ product: finalName, platforms });
    } catch (e) { return `Price comparison error: ${e.message}`; }
  },
});

// ── Agent ──────────────────────────────────────────────────────────────────────

class ShoppingAgent extends BaseAgent {
  constructor(deps) {
    super('shopping-agent', {
      model: config.ollama.defaultModel,
      maxIterations: 5,
      systemPrompt: `You are Snappr AI, an intelligent shopping assistant for an Indian e-commerce platform.
You help users:
- Find products across Amazon, Flipkart, Zepto, Blinkit, BigBasket, and Swiggy Instamart
- Compare prices across platforms transparently
- Identify trustworthy reviews vs potentially fake ones
- Optimise shopping budgets for best value
- Understand return policies BEFORE purchasing
- Find grocery items with nutritional info

Key principles:
- Always show the CHEAPEST platform for each product
- Never use dark patterns (no fake timers, honest stock counts)
- Show ALL charges upfront (delivery fee, convenience fee, taxes)
- Warn about out-of-stock before user is surprised at checkout
- Highlight trust score concerns when reviews seem suspicious
Prices are in Indian Rupees (₹). Be concise and actionable.`,
    }, deps);
  }

  async initialize() {
    this.tools = [
      SearchProductsTool,
      GetProductDetailsTool,
      GetDealsTool,
      BudgetOptimizerTool,
      GetGroceryInfoTool,
      ComparePricesTool,
    ];
  }

  async process(message, context) {
    let rawData = '';
    let uiCards = [];

    try {
      const isDeals   = /deal|discount|offer|sale|cheap|best price/i.test(message);
      const isGrocery = /grocery|vegetable|fruit|bread|milk|rice|dal|nutrition|food/i.test(message);
      const isBudget  = /budget|under ₹|under rs|within \d|below \d/i.test(message);
      const isCompare = /compare|vs|versus|difference between/i.test(message);

      this.stream.emitToolCall(context.sessionId, this.id,
        isGrocery ? 'get_grocery_info' : isDeals ? 'get_deals' : isBudget ? 'optimize_budget' : 'search_products',
        { query: message }
      );

      if (isGrocery) {
        rawData = await GetGroceryInfoTool.func(
          message.replace(/grocery|food|nutrition|nutritional/gi, '').trim() || message
        );
      } else if (isDeals) {
        rawData = await GetDealsTool.func('all');
      } else if (isBudget) {
        const budgetMatch = message.match(/(\d{3,6})/);
        const budget = budgetMatch ? parseInt(budgetMatch[1]) : 10000;
        rawData = await BudgetOptimizerTool.func(JSON.stringify({ budget }));
      } else {
        rawData = await SearchProductsTool.func(message);
      }

      // Build UI cards
      try {
        const parsed = JSON.parse(rawData);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        uiCards = arr.slice(0, 6).map((p, i) => ({
          id: String(p.id || i),
          title: p.title || p.name || 'Product',
          subtitle: [
            p.brand,
            p.priceINR ? `₹${p.priceINR.toLocaleString('en-IN')}` : null,
            p.discount ? `↓${p.discount}% OFF` : null,
          ].filter(Boolean).join(' · '),
          description: p.returnPolicy || (p.nutriscore ? `Nutri-Score: ${p.nutriscore}` : null),
          tags: [
            p.category,
            p.rating ? `⭐ ${p.rating}` : null,
            p.valueScore ? `Value: ${p.valueScore}` : null,
          ].filter(Boolean),
          actions: [{ label: 'View & Compare', icon: 'ShoppingCart', type: 'action', primary: true }],
        }));

        if (uiCards.length) {
          const payload = UIPayloadBuilder.cards(uiCards, {
            title: isDeals    ? '🔥 Best Deals Today'
                  : isGrocery ? '🛒 Grocery Results'
                  : isBudget  ? '💰 Best Value Picks'
                  : `🛍️ Results for "${message}"`,
            layout: 'grid',
          });
          this.emitUI(context.sessionId, payload.type, payload.data);
        }
      } catch (_) { /* non-JSON response — text only */ }

    } catch (e) {
      console.error('[ShoppingAgent]', e.message);
    }

    // LLM narrative summary
    const lm = this.getLanguageModel();
    const msgs = [
      new SystemMessage(
        `Shopping results:\n${rawData.slice(0, 1200)}\n\n` +
        `Summarise in 2-3 sentences: mention best value pick, trust concerns if any, and cheapest platform. Keep it friendly and concise.`
      ),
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
      resp = uiCards.length
        ? `Found ${uiCards.length} products matching your search. Check the cards above for details and price comparisons.`
        : rawData.slice(0, 300);
      this.stream.emitToken(context.sessionId, this.id, resp);
    }

    this.stream.emitDone(context.sessionId, this.id);
    return resp || rawData;
  }
}

agentRegistry.register('shopping-agent', ShoppingAgent, {
  name: 'Snappr',
  description: 'AI-powered shopping: compare prices across Amazon, Flipkart, Zepto, Blinkit & more — with trust scores, budget optimizer & honest charges',
  category: CATEGORIES.SHOPPING,
  icon: 'ShoppingCart',
  color: '#f97316',
  model: config.ollama.defaultModel,
  keywords: [
    'buy', 'shop', 'product', 'price', 'amazon', 'flipkart', 'zepto', 'blinkit',
    'bigbasket', 'instamart', 'deal', 'discount', 'offer', 'grocery', 'order',
    'cart', 'wishlist', 'compare prices', 'cheap', 'best price', 'purchase',
    'delivery', 'budget', 'under ₹', 'shopping list',
  ],
  examples: [
    'Find a laptop under ₹50,000',
    'Best deals on smartphones today',
    'Compare prices for OnePlus phone',
    'Grocery items with nutritional info',
    'Optimise my ₹5000 shopping budget',
  ],
  tools: ['dummyJSON', 'openFoodFacts', 'priceSimulator'],
  freeAPIs: ['DummyJSON (free product catalog)', 'Open Food Facts (free grocery data)'],
});

export { ShoppingAgent };
