import { create } from 'zustand';
import axios from 'axios';

const DUMMYJSON  = 'https://dummyjson.com';
const PLATZI     = 'https://api.escuelajs.co/api/v1';
const BACKEND    = import.meta.env.VITE_BACKEND_URL || 'http://127.0.0.1:3001';

export const toINR = (usd) => Math.round((usd || 0) * 83);

const QUICK_CATEGORIES = ['groceries', 'beauty', 'fragrances', 'skin-care'];

const RETURN_POLICIES = {
  smartphones:      '7-day return for manufacturing defects',
  laptops:          '7-day return for manufacturing defects',
  tablets:          '7-day return for defects',
  groceries:        'No return (perishable goods) — check freshness on delivery',
  furniture:        '30-day return, assembly issues covered',
  'mens-shirts':    '30-day easy return or exchange',
  'womens-dresses': '30-day easy return or exchange',
  tops:             '30-day easy return or exchange',
  'skin-care':      '15-day return (unopened & unused only)',
  beauty:           '15-day return (unopened & unused only)',
  fragrances:       '15-day return (unopened & unused only)',
};
export const getReturnPolicy = (cat) => RETURN_POLICIES[cat] || '15-day easy return';

// ── Platzi product normalizer ──────────────────────────────────────────────────
// Platzi images are sometimes stored as `["url1","url2"]` strings — extract real URLs
function extractPlatziImage(raw) {
  if (!raw) return '';
  const str = String(raw);
  const match = str.match(/https?:\/\/[^\s"'\]\[,]+/);
  return match ? match[0] : '';
}

function normalizePlatziProduct(p) {
  const imgs = (p.images || []).map(extractPlatziImage).filter(u => u.startsWith('http'));
  const catName = (p.category?.name || 'general').toLowerCase().replace(/\s+/g, '-');
  // Deterministic pseudo-random values seeded by product id so they stay stable
  const seed = p.id || 1;
  return {
    id:                 `platzi_${p.id}`,
    title:              p.title || 'Product',
    description:        p.description || '',
    price:              Math.max(5, p.price || 50),   // keep as USD; toINR will scale
    brand:              p.category?.name || 'Various',
    category:           catName,
    thumbnail:          imgs[0] || `https://picsum.photos/seed/platzi${p.id}/300/300`,
    images:             imgs.length ? imgs : [`https://picsum.photos/seed/platzi${p.id}/400/400`],
    rating:             parseFloat((3.0 + ((seed * 7) % 20) / 10).toFixed(1)),
    stock:              5 + ((seed * 13) % 95),
    discountPercentage: (seed * 3) % 35,
    reviews:            [],
    _source:            'platzi',
  };
}

// ── Shared helpers exported to components ─────────────────────────────────────
export function simulatePlatformPrices(inrPrice, productName) {
  const platforms = [
    { name: 'Amazon',           emoji: '🛒', delta:  0.02, delivery: '2-5 days',   freeAbove: 499,  color: '#FF9900' },
    { name: 'Flipkart',         emoji: '🛍️', delta: -0.05, delivery: '3-6 days',   freeAbove: 499,  color: '#2874F0' },
    { name: 'Zepto',            emoji: '⚡', delta:  0.08, delivery: '10 min',      freeAbove: null, color: '#8B5CF6' },
    { name: 'Blinkit',          emoji: '⚡', delta:  0.06, delivery: '10-15 min',   freeAbove: null, color: '#F5A623' },
    { name: 'BigBasket',        emoji: '🧺', delta: -0.03, delivery: 'Scheduled',   freeAbove: 599,  color: '#84CC16' },
    { name: 'Swiggy Instamart', emoji: '🚀', delta:  0.09, delivery: '15-30 min',   freeAbove: null, color: '#F97316' },
  ];
  const seed = (productName || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return platforms
    .map((p, i) => {
      const variance    = ((seed * (i + 1)) % 15 - 7) / 100;
      const price       = Math.round(inrPrice * (1 + p.delta + variance));
      const inStock     = (seed + i) % 7 !== 0;
      const freeDelivery = p.freeAbove ? price > p.freeAbove : false;
      const deliveryFee  = freeDelivery ? 0 : (p.freeAbove ? 49 : 25);
      return { ...p, price, inStock, freeDelivery, deliveryFee };
    })
    .sort((a, b) => a.price - b.price);
}

export function calcTrustScore(reviews = []) {
  if (!reviews.length) return { score: 72, label: 'No reviews yet', flags: [], color: '#F59E0B' };
  const ratings      = reviews.map(r => r.rating);
  const avg          = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  const all5Ratio    = ratings.filter(r => r === 5).length / ratings.length;
  const hasTextRatio = reviews.filter(r => r.body && r.body.length > 20).length / ratings.length;
  let score = 60 + Math.round(avg * 6) - Math.round(all5Ratio * 15) + Math.round(hasTextRatio * 10);
  score = Math.min(98, Math.max(40, score));
  const flags = [];
  if (all5Ratio > 0.7)    flags.push('Unusually high 5★ ratio — may include paid reviews');
  if (hasTextRatio < 0.3) flags.push('Few detailed written reviews');
  if (reviews.length < 5) flags.push('Very low review count');
  const label = score >= 80 ? 'Highly Trusted' : score >= 65 ? 'Generally Trusted' : 'Review with Caution';
  const color = score >= 80 ? '#10B981' : score >= 65 ? '#F59E0B' : '#EF4444';
  return { score, label, flags, color };
}

export function generateReviewSummary(reviews = []) {
  if (!reviews.length) return { pros: [], cons: [] };
  const positiveWords = ['great', 'excellent', 'good', 'love', 'perfect', 'amazing', 'recommend', 'happy', 'best', 'fast', 'quality'];
  const negativeWords = ['bad', 'poor', 'terrible', 'waste', 'broken', 'disappointed', 'slow', 'cheap', 'damaged', 'never', 'horrible'];
  const highRated = reviews.filter(r => r.rating >= 4);
  const lowRated  = reviews.filter(r => r.rating <= 2);
  const pros = [], cons = [];
  for (const r of highRated.slice(0, 5)) {
    const words = (r.body || '').toLowerCase();
    for (const w of positiveWords) {
      if (words.includes(w) && pros.length < 3) {
        const s = r.body?.split('.').find(s => s.toLowerCase().includes(w));
        if (s) { pros.push(s.trim()); break; }
      }
    }
  }
  for (const r of lowRated.slice(0, 5)) {
    const words = (r.body || '').toLowerCase();
    for (const w of negativeWords) {
      if (words.includes(w) && cons.length < 3) {
        const s = r.body?.split('.').find(s => s.toLowerCase().includes(w));
        if (s) { cons.push(s.trim()); break; }
      }
    }
  }
  if (!pros.length && highRated.length) pros.push(highRated[0].body?.slice(0, 80) || 'Generally well rated by buyers');
  if (!cons.length && lowRated.length)  cons.push(lowRated[0].body?.slice(0, 80) || 'Some buyers had issues');
  return { pros, cons };
}

// ── Store ──────────────────────────────────────────────────────────────────────
export const useShoppingStore = create((set, get) => ({
  // ── Data ─────────────────────────────────────────────────────────────────────
  products:        [],
  categories:      [],
  selectedProduct: null,
  cart:            [],
  wishlist:        [],
  comparison:      [],

  // ── Pagination (Platzi) ───────────────────────────────────────────────────────
  platziOffset: 0,
  hasMore:      false,
  isLoadingMore: false,

  // ── UI State ─────────────────────────────────────────────────────────────────
  searchQuery:       '',
  activeCategory:    'all',
  activePanel:       'none',
  isLoading:         false,
  sortBy:            'default',
  quickDeliveryOnly: false,
  inStockOnly:       false,

  // ── Trending / New Arrivals ───────────────────────────────────────────────────
  trending:         null,   // { posts, searchTerms, fetchedAt }
  trendsIndia:      [],     // string[]
  newArrivals:      [],     // product[]
  trendingLoading:  false,
  trendingFetchedAt: 0,

  // ── AI Chat ───────────────────────────────────────────────────────────────────
  aiMessages:  [],
  isAiLoading: false,

  // ── Fetch categories ──────────────────────────────────────────────────────────
  fetchCategories: async () => {
    try {
      const res = await axios.get(`${DUMMYJSON}/products/category-list`);
      set({ categories: ['all', ...(res.data || [])] });
    } catch { /* silent */ }
  },

  // ── Fetch products (multi-source) ─────────────────────────────────────────────
  fetchProducts: async (category = 'all') => {
    set({ isLoading: true, activeCategory: category, searchQuery: '' });
    try {
      if (category === 'all') {
        // ── Fetch ALL DummyJSON (194) + first 200 Platzi in parallel ──────────
        const [dummyRes, platziRes] = await Promise.allSettled([
          axios.get(`${DUMMYJSON}/products?limit=194&skip=0`),
          axios.get(`${PLATZI}/products?limit=200&offset=0`),
        ]);

        const dummyProducts = dummyRes.status === 'fulfilled'
          ? (dummyRes.value.data.products || [])
          : [];

        const platziRaw = platziRes.status === 'fulfilled'
          ? (platziRes.value.data || [])
          : [];
        const platziProducts = platziRaw.filter(p => p && p.title).map(normalizePlatziProduct);

        set({
          products:     [...dummyProducts, ...platziProducts],
          platziOffset: 200,
          hasMore:      platziRaw.length === 200,   // if we got exactly 200 there may be more
          isLoading:    false,
        });
      } else {
        // ── DummyJSON category — get ALL products in that category ────────────
        const res = await axios.get(
          `${DUMMYJSON}/products/category/${encodeURIComponent(category)}?limit=500`
        );
        set({
          products:     res.data.products || [],
          platziOffset: 0,
          hasMore:      false,
          isLoading:    false,
        });
      }
    } catch {
      set({ isLoading: false });
    }
  },

  // ── Load more Platzi products (pagination) ────────────────────────────────────
  loadMore: async () => {
    const { platziOffset, hasMore, isLoadingMore, activeCategory } = get();
    if (!hasMore || isLoadingMore || activeCategory !== 'all') return;
    set({ isLoadingMore: true });
    try {
      const res = await axios.get(`${PLATZI}/products?limit=100&offset=${platziOffset}`);
      const platziRaw = res.data || [];
      const newProducts = platziRaw.filter(p => p && p.title).map(normalizePlatziProduct);
      set(state => ({
        products:     [...state.products, ...newProducts],
        platziOffset: platziOffset + 100,
        hasMore:      platziRaw.length === 100,
        isLoadingMore: false,
      }));
    } catch {
      set({ isLoadingMore: false });
    }
  },

  // ── Search (both sources) ─────────────────────────────────────────────────────
  searchProducts: async (query) => {
    if (!query.trim()) { get().fetchProducts('all'); return; }
    set({ isLoading: true, searchQuery: query, hasMore: false });
    try {
      const [dummyRes, platziRes] = await Promise.allSettled([
        axios.get(`${DUMMYJSON}/products/search?q=${encodeURIComponent(query)}&limit=194`),
        axios.get(`${PLATZI}/products?title=${encodeURIComponent(query)}`),
      ]);
      const dummyProducts = dummyRes.status === 'fulfilled'
        ? (dummyRes.value.data.products || [])
        : [];
      const platziRaw = platziRes.status === 'fulfilled'
        ? (platziRes.value.data || [])
        : [];
      const platziProducts = platziRaw.filter(p => p && p.title).map(normalizePlatziProduct);
      set({
        products:     [...dummyProducts, ...platziProducts],
        activeCategory: 'all',
        platziOffset: 0,
        isLoading:    false,
      });
    } catch {
      set({ isLoading: false });
    }
  },

  // ── Select / open product detail ──────────────────────────────────────────────
  selectProduct: async (product) => {
    const inrPrice = product.priceINR || toINR(product.price);
    // Show immediately (works for both sources)
    set({
      activePanel: 'detail',
      selectedProduct: {
        ...product,
        priceINR:       inrPrice,
        platformPrices: simulatePlatformPrices(inrPrice, product.title),
        returnPolicy:   getReturnPolicy(product.category),
        trustScore:     calcTrustScore(product.reviews || []),
        reviewSummary:  generateReviewSummary(product.reviews || []),
      },
    });
    // Enrich with full reviews only for DummyJSON products
    const isPlatzi = String(product.id).startsWith('platzi_');
    if (!isPlatzi) {
      try {
        const res = await axios.get(`${DUMMYJSON}/products/${product.id}`);
        const full = res.data;
        const fullINR = toINR(full.price);
        set({
          selectedProduct: {
            ...full,
            priceINR:       fullINR,
            platformPrices: simulatePlatformPrices(fullINR, full.title),
            returnPolicy:   getReturnPolicy(full.category),
            trustScore:     calcTrustScore(full.reviews || []),
            reviewSummary:  generateReviewSummary(full.reviews || []),
          },
        });
      } catch { /* keep initial data */ }
    }
  },

  // ── Cart ──────────────────────────────────────────────────────────────────────
  addToCart: (product, qty = 1) => {
    set(state => {
      const existing = state.cart.find(i => i.id === product.id);
      const inr = product.priceINR || toINR(product.price);
      if (existing) {
        return { cart: state.cart.map(i => i.id === product.id ? { ...i, qty: i.qty + qty } : i) };
      }
      return { cart: [...state.cart, { ...product, priceINR: inr, qty }] };
    });
  },

  removeFromCart: (productId) =>
    set(state => ({ cart: state.cart.filter(i => i.id !== productId) })),

  updateQty: (productId, qty) => {
    if (qty < 1) { get().removeFromCart(productId); return; }
    set(state => ({ cart: state.cart.map(i => i.id === productId ? { ...i, qty } : i) }));
  },

  clearCart: () => set({ cart: [] }),

  getCartTotals: () => {
    const cart        = get().cart;
    const subtotal    = cart.reduce((s, i) => s + (i.priceINR || toINR(i.price)) * i.qty, 0);
    const deliveryFee    = subtotal > 499 ? 0 : 49;
    const convenienceFee = Math.round(subtotal * 0.02);
    const taxes          = Math.round(subtotal * 0.05);
    return { subtotal, deliveryFee, convenienceFee, taxes, total: subtotal + deliveryFee + convenienceFee + taxes };
  },

  // ── Wishlist ──────────────────────────────────────────────────────────────────
  toggleWishlist: (product) =>
    set(state => {
      const exists = state.wishlist.find(i => i.id === product.id);
      return {
        wishlist: exists
          ? state.wishlist.filter(i => i.id !== product.id)
          : [...state.wishlist, { ...product, priceINR: product.priceINR || toINR(product.price) }],
      };
    }),

  isWishlisted: (productId) => get().wishlist.some(i => i.id === productId),

  // ── Comparison ────────────────────────────────────────────────────────────────
  addToComparison: (product) =>
    set(state => {
      if (state.comparison.find(i => i.id === product.id)) return state;
      if (state.comparison.length >= 4) return state;
      const inrPrice = product.priceINR || toINR(product.price);
      return {
        comparison: [...state.comparison, {
          ...product,
          priceINR:       inrPrice,
          platformPrices: simulatePlatformPrices(inrPrice, product.title),
          trustScore:     calcTrustScore(product.reviews || []),
        }],
      };
    }),

  removeFromComparison: (productId) =>
    set(state => ({ comparison: state.comparison.filter(i => i.id !== productId) })),

  clearComparison: () => set({ comparison: [] }),

  // ── UI setters ────────────────────────────────────────────────────────────────
  setPanel:         (panel) => set({ activePanel: panel }),
  setSortBy:        (sortBy) => set({ sortBy }),
  setQuickDelivery: (v) => set({ quickDeliveryOnly: v }),
  setInStockOnly:   (v) => set({ inStockOnly: v }),
  setSearchQuery:   (q) => set({ searchQuery: q }),

  getFilteredProducts: () => {
    const { products, sortBy, quickDeliveryOnly, inStockOnly } = get();
    let list = [...products];
    if (inStockOnly)       list = list.filter(p => p.stock > 0);
    if (quickDeliveryOnly) list = list.filter(p => QUICK_CATEGORIES.includes(p.category));
    switch (sortBy) {
      case 'price-asc':  list.sort((a, b) => a.price - b.price); break;
      case 'price-desc': list.sort((a, b) => b.price - a.price); break;
      case 'rating':     list.sort((a, b) => b.rating - a.rating); break;
      case 'discount':   list.sort((a, b) => b.discountPercentage - a.discountPercentage); break;
    }
    return list;
  },

  // ── Trending & New Arrivals ───────────────────────────────────────────────────
  fetchTrending: async (force = false) => {
    const { trendingFetchedAt, trendingLoading } = get();
    const AGE = Date.now() - trendingFetchedAt;
    // Refresh every 5 minutes; skip if already loading or fresh
    if (trendingLoading) return;
    if (!force && AGE < 5 * 60 * 1000 && trendingFetchedAt > 0) return;

    set({ trendingLoading: true });
    try {
      const [trendingRes, indiaRes, arrivalsRes] = await Promise.allSettled([
        axios.get(`${BACKEND}/api/shopping/trending`),
        axios.get(`${BACKEND}/api/shopping/trends-india`),
        axios.get(`${BACKEND}/api/shopping/new-arrivals`),
      ]);

      const trending = trendingRes.status === 'fulfilled' ? trendingRes.value.data : null;
      const trendsIndia = indiaRes.status === 'fulfilled'
        ? (indiaRes.value.data.terms || [])
        : [];
      const newArrivals = arrivalsRes.status === 'fulfilled'
        ? (arrivalsRes.value.data.products || [])
        : [];

      set({
        trending,
        trendsIndia,
        newArrivals,
        trendingLoading:  false,
        trendingFetchedAt: Date.now(),
      });
    } catch {
      set({ trendingLoading: false });
    }
  },

  // Returns products whose title matches any trending search term
  getTrendingProducts: () => {
    const { products, trending, trendsIndia } = get();
    if (!products.length) return [];
    const allTerms = [
      ...(trending?.searchTerms || []),
      ...trendsIndia,
    ].map(t => t.toLowerCase());

    if (!allTerms.length) return products.slice(0, 12);

    const scored = products.map(p => {
      const title = (p.title || '').toLowerCase();
      const cat   = (p.category || '').toLowerCase();
      let hits = 0;
      for (const term of allTerms) {
        const words = term.split(' ');
        if (words.some(w => w.length > 3 && (title.includes(w) || cat.includes(w)))) hits++;
      }
      return { ...p, _trendHits: hits };
    });

    // Sort by trend hits × (rating × discount), return top 24
    return scored
      .filter(p => p._trendHits > 0)
      .sort((a, b) => {
        const scoreA = a._trendHits * (a.rating || 1) * (1 + (a.discountPercentage || 0) / 100);
        const scoreB = b._trendHits * (b.rating || 1) * (1 + (b.discountPercentage || 0) / 100);
        return scoreB - scoreA;
      })
      .slice(0, 24);
  },

  // ── AI Chat ───────────────────────────────────────────────────────────────────
  sendAIMessage: async (message) => {
    const userMsg = { role: 'user', content: message, id: Date.now() };
    set(state => ({ aiMessages: [...state.aiMessages, userMsg], isAiLoading: true }));
    try {
      const res = await axios.post(`${BACKEND}/api/agents/shopping-agent/chat`, {
        message,
        sessionId: `shopping-ai-${Date.now()}`,
      });
      const reply = res.data?.response || res.data?.message || 'Let me help you find the best products!';
      set(state => ({
        aiMessages: [...state.aiMessages, { role: 'ai', content: reply, id: Date.now() + 1 }],
        isAiLoading: false,
      }));
    } catch {
      set(state => ({
        aiMessages: [...state.aiMessages, {
          role: 'ai',
          content: 'Having trouble connecting right now — try browsing products directly above!',
          id: Date.now() + 1,
        }],
        isAiLoading: false,
      }));
    }
  },

  clearAIChat: () => set({ aiMessages: [] }),
}));
