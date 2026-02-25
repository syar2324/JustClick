import express from 'express';

const router = express.Router();

// ── In-memory cache ────────────────────────────────────────────────────────────
const cache = {};
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes

function getCached(key) {
  const entry = cache[key];
  if (entry && Date.now() - entry.ts < CACHE_TTL) return entry.data;
  return null;
}
function setCache(key, data) {
  cache[key] = { ts: Date.now(), data };
}

// ── Helpers ────────────────────────────────────────────────────────────────────
const REDDIT_SUBS = [
  { sub: 'deals',            label: 'Deals' },
  { sub: 'buildapc',         label: 'Tech' },
  { sub: 'frugalmalefashion',label: 'Fashion' },
  { sub: 'gadgets',          label: 'Gadgets' },
  { sub: 'onlineshopping',   label: 'Shopping' },
];

// Common words to strip from product title extraction
const STOP_WORDS = new Set([
  'the','a','an','and','or','but','in','on','at','to','for','of','with',
  'is','it','its','this','that','these','are','was','be','been','has',
  'have','had','get','got','just','now','new','from','off','up','deal',
  'sale','price','under','only','best','top','free','cheap','buy','use',
  'good','great','amazon','flipkart','zepto','blinkit','bigbasket','swiggy',
  'instamart','online','india','indian','rs','inr','usd','per','review',
  'review','reviews','shipping','delivery','discount','offer','off','how',
  'my','your','can','need','using','looking','found','anyone','anyone',
  'does','will','what','why','when','where','which','who','reddit','x','y',
]);

function extractKeywords(title) {
  return title
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .map(w => w.toLowerCase())
    .filter(w => w.length > 3 && !STOP_WORDS.has(w))
    .slice(0, 4)
    .join(' ')
    .trim();
}

async function fetchRedditHot(sub, limit = 15) {
  try {
    const url = `https://www.reddit.com/r/${sub}/hot.json?limit=${limit}&t=day`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'AgentOS-Snappr/2.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json?.data?.children || []).map(c => c.data);
  } catch {
    return [];
  }
}

// ── GET /api/shopping/trending ─────────────────────────────────────────────────
router.get('/trending', async (req, res) => {
  try {
    const cached = getCached('reddit_trending');
    if (cached) return res.json(cached);

    // Fetch all subreddits in parallel
    const results = await Promise.allSettled(
      REDDIT_SUBS.map(({ sub }) => fetchRedditHot(sub, 12))
    );

    const posts = [];
    const searchTerms = new Set();

    results.forEach((result, i) => {
      if (result.status !== 'fulfilled') return;
      result.value.forEach(post => {
        const kw = extractKeywords(post.title || '');
        if (kw.length < 3) return; // skip too-short keywords
        posts.push({
          id:       post.id,
          title:    post.title,
          url:      `https://reddit.com${post.permalink}`,
          score:    post.score,
          label:    REDDIT_SUBS[i].label,
          keyword:  kw,
          thumbnail: (post.thumbnail && post.thumbnail.startsWith('http')) ? post.thumbnail : null,
        });
        searchTerms.add(kw);
      });
    });

    // Deduplicate search terms, keep top 20 by first occurrence
    const terms = [...searchTerms].slice(0, 20);

    const payload = {
      posts:       posts.slice(0, 40),
      searchTerms: terms,
      fetchedAt:   Date.now(),
      source:      'reddit',
    };

    setCache('reddit_trending', payload);
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/shopping/trends-india ────────────────────────────────────────────
router.get('/trends-india', async (req, res) => {
  try {
    const cached = getCached('google_trends_india');
    if (cached) return res.json(cached);

    const rssUrl = 'https://trends.google.com/trends/trendingsearches/daily/rss?geo=IN';
    const rssRes = await fetch(rssUrl, {
      signal: AbortSignal.timeout(8000),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AgentOS/2.0)' },
    });

    let terms = [];

    if (rssRes.ok) {
      const xml = await rssRes.text();
      // Extract titles from <item> blocks (they're in CDATA or plain)
      const titleMatches = xml.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>|<title>(.*?)<\/title>/g) || [];
      terms = titleMatches
        .map(t => t.replace(/<title><!\[CDATA\[/, '').replace(/\]\]><\/title>/, '')
                    .replace(/<title>/, '').replace(/<\/title>/, '').trim())
        .filter(t => t && t !== 'Google Trends' && t.length > 2)
        .slice(0, 25);
    }

    // Fallback: hardcoded popular India shopping trends if RSS fails
    if (terms.length === 0) {
      terms = [
        'iPhone 16 price', 'Samsung Galaxy S25', 'OnePlus 13', 'laptop under 50000',
        'smartwatch 2025', 'wireless earbuds', 'mixer grinder', 'air fryer',
        'running shoes', 'kurti design 2025', 'gaming chair', 'mechanical keyboard',
        'protein powder', 'yoga mat', 'electric scooter', 'bluetooth speaker',
        'refrigerator 5 star', 'LED TV 55 inch', 'instant pot', 'face serum',
      ];
    }

    const payload = {
      terms,
      fetchedAt: Date.now(),
      source:    terms.length > 5 ? 'google-trends' : 'fallback',
    };

    setCache('google_trends_india', payload);
    res.json(payload);
  } catch (err) {
    // Always return fallback on error
    const payload = {
      terms: [
        'iPhone 16 price', 'Samsung Galaxy S25', 'OnePlus 13', 'laptop under 50000',
        'smartwatch 2025', 'wireless earbuds', 'mixer grinder', 'air fryer',
        'running shoes', 'gaming chair',
      ],
      fetchedAt: Date.now(),
      source:    'fallback',
    };
    res.json(payload);
  }
});

// ── GET /api/shopping/new-arrivals ────────────────────────────────────────────
// Returns newest DummyJSON products (id > 150) as "new arrivals"
router.get('/new-arrivals', async (req, res) => {
  try {
    const cached = getCached('new_arrivals');
    if (cached) return res.json(cached);

    const r = await fetch('https://dummyjson.com/products?limit=50&skip=150&sortBy=id&order=desc', {
      signal: AbortSignal.timeout(6000),
    });
    const json = await r.json();
    const products = (json.products || []).map(p => ({ ...p, isNew: true }));

    const payload = { products, fetchedAt: Date.now() };
    setCache('new_arrivals', payload);
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
