import { BaseAgent } from './BaseAgent.js';
import { agentRegistry, CATEGORIES } from '../core/AgentRegistry.js';
import { DynamicTool } from '@langchain/core/tools';
import axios from 'axios';
import { config } from '../config/index.js';

// ── API bases ──────────────────────────────────────────────────────────────────
const TMDB     = 'https://api.themoviedb.org/3';
const TVMAZE   = 'https://api.tvmaze.com';
const JIKAN    = 'https://api.jikan.moe/v4';
const IMG_BASE = 'https://image.tmdb.org/t/p/w500';

const hasTmdb  = () => !!(config.apis.tmdb);
const tmdbKey  = () => config.apis.tmdb;

// ── TMDB genre map ─────────────────────────────────────────────────────────────
const GENRE_MAP = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
  99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
  27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance',
  878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
};

// ── OTT Platform deep-links (India) ───────────────────────────────────────────
function ottLinks(title) {
  const q = encodeURIComponent(title);
  return [
    { name: 'Netflix',         url: `https://www.netflix.com/search?q=${q}`,                                color: '#E50914' },
    { name: 'Prime Video',     url: `https://www.primevideo.com/search/ref=atv_sr_sug_3?phrase=${q}`,       color: '#00A8E0' },
    { name: 'Disney+ Hotstar', url: `https://www.hotstar.com/in/search?q=${q}`,                             color: '#1A237E' },
    { name: 'JioCinema',       url: `https://www.jiocinema.com/search/${q}`,                                color: '#7B2D8B' },
    { name: 'SonyLIV',         url: `https://www.sonyliv.com/search?q=${q}`,                                color: '#003087' },
    { name: 'ZEE5',            url: `https://www.zee5.com/search?q=${q}`,                                   color: '#6B22C7' },
    { name: 'MX Player',       url: `https://www.mxplayer.in/search?q=${q}`,                                color: '#F77F00' },
    { name: 'Voot',            url: `https://www.voot.com/search?q=${q}`,                                   color: '#FF6E00' },
  ];
}

// ── Cinema booking links ───────────────────────────────────────────────────────
function cinemaLinks(title) {
  const q = encodeURIComponent(title);
  return [
    { name: 'BookMyShow', url: `https://in.bookmyshow.com/search?q=${q}`, fee: '~₹30/ticket', refund: 'Non-refundable after booking' },
    { name: 'Paytm',      url: `https://paytm.com/movies/search?q=${q}`,  fee: '~₹25/ticket', refund: 'Check refund at booking time' },
    { name: 'PVR',        url: `https://www.pvrcinemas.com/movies/`,       fee: '~₹40/ticket', refund: 'No cancellation for premium' },
    { name: 'INOX',       url: `https://www.inoxmovies.com/movies`,        fee: '~₹25/ticket', refund: 'Limited cancellation window' },
  ];
}

// ── Tools ──────────────────────────────────────────────────────────────────────
const SearchTitleTool = new DynamicTool({
  name: 'search_movie_show',
  description: 'Search for movies or TV shows. Input: title or keyword.',
  func: async (query) => {
    try {
      if (hasTmdb()) {
        const [mRes, sRes] = await Promise.allSettled([
          axios.get(`${TMDB}/search/movie?query=${encodeURIComponent(query)}&api_key=${tmdbKey()}&region=IN`),
          axios.get(`${TMDB}/search/tv?query=${encodeURIComponent(query)}&api_key=${tmdbKey()}`),
        ]);
        const movies = mRes.status === 'fulfilled' ? (mRes.value.data.results || []).slice(0, 5) : [];
        const shows  = sRes.status === 'fulfilled' ? (sRes.value.data.results || []).slice(0, 5) : [];
        let out = `Search results for "${query}":\n\n`;
        movies.forEach(m => {
          const genres = (m.genre_ids || []).map(id => GENRE_MAP[id]).filter(Boolean).join(', ');
          out += `🎬 ${m.title} (${m.release_date?.slice(0,4) || '?'}) ⭐${m.vote_average?.toFixed(1)} — ${genres}\n${m.overview?.slice(0,120)}...\n\n`;
        });
        shows.forEach(s => {
          out += `📺 ${s.name} (${s.first_air_date?.slice(0,4) || '?'}) ⭐${s.vote_average?.toFixed(1)}\n${s.overview?.slice(0,120)}...\n\n`;
        });
        return out || `No results found for "${query}".`;
      }
      // Fallback: TVmaze for shows
      const res = await axios.get(`${TVMAZE}/search/shows?q=${encodeURIComponent(query)}`);
      const shows = (res.data || []).slice(0, 8);
      let out = `TV Shows matching "${query}":\n\n`;
      shows.forEach(({ show: s }) => {
        const genres = (s.genres || []).join(', ');
        const summary = s.summary?.replace(/<[^>]+>/g, '').slice(0, 100) || '';
        out += `📺 ${s.name} (${s.premiered?.slice(0,4) || '?'}) ⭐${s.rating?.average || 'N/A'} — ${genres}\n${summary}...\n\n`;
      });
      return out || 'No shows found.';
    } catch (e) {
      return `Search failed: ${e.message}`;
    }
  },
});

const TrendingTool = new DynamicTool({
  name: 'get_trending',
  description: 'Get currently trending movies and TV shows. Input: "movies" or "shows" or "all".',
  func: async (type = 'all') => {
    try {
      if (hasTmdb()) {
        const kind = type === 'shows' ? 'tv' : 'movie';
        const res = await axios.get(`${TMDB}/trending/${kind}/week?api_key=${tmdbKey()}`);
        const items = (res.data.results || []).slice(0, 10);
        let out = `🔥 Trending ${type === 'shows' ? 'Shows' : 'Movies'} this week:\n\n`;
        items.forEach((item, i) => {
          const title = item.title || item.name;
          const year  = (item.release_date || item.first_air_date || '').slice(0,4);
          const genres = (item.genre_ids || []).map(id => GENRE_MAP[id]).filter(Boolean).join(', ');
          out += `${i+1}. ${title} (${year}) ⭐${item.vote_average?.toFixed(1)} — ${genres}\n`;
        });
        return out;
      }
      // Fallback TVmaze popular
      const res = await axios.get(`${TVMAZE}/shows?page=0`);
      const items = (res.data || []).slice(0, 10);
      let out = `🔥 Popular TV Shows:\n\n`;
      items.forEach((s, i) => {
        out += `${i+1}. ${s.name} ⭐${s.rating?.average || 'N/A'} — ${(s.genres||[]).join(', ')}\n`;
      });
      return out;
    } catch (e) {
      return `Could not fetch trending: ${e.message}`;
    }
  },
});

const RecommendationTool = new DynamicTool({
  name: 'get_recommendations',
  description: 'Get movie/show recommendations by mood, genre, or similar to a title. Input: "mood:happy" or "genre:thriller" or "similar:Inception".',
  func: async (input) => {
    const MOOD_GENRES = {
      happy: 'Comedy,Animation', funny: 'Comedy', sad: 'Drama', cry: 'Drama,Romance',
      scary: 'Horror', thrilling: 'Thriller', romantic: 'Romance', action: 'Action,Adventure',
      scifi: 'Science Fiction', mystery: 'Mystery,Crime', documentary: 'Documentary',
      fantasy: 'Fantasy', mind: 'Science Fiction,Mystery', bored: 'Action,Comedy,Adventure',
    };
    try {
      if (hasTmdb()) {
        if (input.startsWith('similar:')) {
          const title = input.replace('similar:', '').trim();
          const searchRes = await axios.get(`${TMDB}/search/movie?query=${encodeURIComponent(title)}&api_key=${tmdbKey()}`);
          const movie = searchRes.data.results?.[0];
          if (!movie) return `Could not find "${title}" for recommendations.`;
          const recRes = await axios.get(`${TMDB}/movie/${movie.id}/recommendations?api_key=${tmdbKey()}`);
          const recs = (recRes.data.results || []).slice(0, 8);
          let out = `If you liked ${movie.title}, you'll enjoy:\n\n`;
          recs.forEach((m, i) => {
            const genres = (m.genre_ids || []).map(id => GENRE_MAP[id]).filter(Boolean).join(', ');
            out += `${i+1}. ${m.title} (${m.release_date?.slice(0,4)}) ⭐${m.vote_average?.toFixed(1)} — ${genres}\n`;
          });
          return out || 'No similar titles found.';
        }
        // Mood or genre based
        const [, value] = input.split(':');
        const genreStr = MOOD_GENRES[value?.toLowerCase()] || value || 'Drama';
        const genreRes = await axios.get(`${TMDB}/genre/movie/list?api_key=${tmdbKey()}`);
        const genreList = genreRes.data.genres || [];
        const genreIds = genreStr.split(',').map(g => {
          const found = genreList.find(gl => gl.name.toLowerCase().includes(g.trim().toLowerCase()));
          return found?.id;
        }).filter(Boolean).join(',');
        const discoverRes = await axios.get(`${TMDB}/discover/movie?api_key=${tmdbKey()}&with_genres=${genreIds}&sort_by=vote_average.desc&vote_count.gte=500`);
        const movies = (discoverRes.data.results || []).slice(0, 8);
        let out = `🎬 Top picks for "${value}" mood:\n\n`;
        movies.forEach((m, i) => {
          const genres = (m.genre_ids || []).map(id => GENRE_MAP[id]).filter(Boolean).join(', ');
          out += `${i+1}. ${m.title} (${m.release_date?.slice(0,4)}) ⭐${m.vote_average?.toFixed(1)} — ${genres}\n${m.overview?.slice(0,80)}...\n\n`;
        });
        return out || 'No recommendations found.';
      }
      // TVmaze fallback — genre search
      const [, value] = input.split(':');
      const genre = value || 'Drama';
      const res = await axios.get(`${TVMAZE}/shows?page=0`);
      const shows = (res.data || []).filter(s => s.genres?.some(g => g.toLowerCase().includes(genre.toLowerCase()))).slice(0, 6);
      let out = `📺 ${genre} shows to watch:\n\n`;
      shows.forEach((s, i) => {
        out += `${i+1}. ${s.name} ⭐${s.rating?.average || 'N/A'} — ${s.genres?.join(', ')}\n`;
      });
      return out || 'No shows found for this mood.';
    } catch (e) {
      return `Recommendations failed: ${e.message}`;
    }
  },
});

const WhereToWatchTool = new DynamicTool({
  name: 'where_to_watch',
  description: 'Find which OTT platforms have a movie or show available. Input: movie or show title.',
  func: async (title) => {
    const platforms = ottLinks(title);
    const cinemas   = cinemaLinks(title);
    let out = `📍 Where to watch "${title}":\n\n`;
    if (hasTmdb()) {
      try {
        const searchRes = await axios.get(`${TMDB}/search/movie?query=${encodeURIComponent(title)}&api_key=${tmdbKey()}`);
        const movie = searchRes.data.results?.[0];
        if (movie) {
          const provRes = await axios.get(`${TMDB}/movie/${movie.id}/watch/providers?api_key=${tmdbKey()}`);
          const india = provRes.data.results?.IN;
          if (india) {
            const sub = (india.flatrate || []).map(p => p.provider_name).join(', ');
            const rent = (india.rent || []).map(p => p.provider_name).join(', ');
            const buy = (india.buy || []).map(p => p.provider_name).join(', ');
            if (sub)  out += `✅ Free with subscription: ${sub}\n`;
            if (rent) out += `💰 Available to rent: ${rent}\n`;
            if (buy)  out += `🛒 Available to buy: ${buy}\n`;
            if (!sub && !rent && !buy) out += `❓ Not found on Indian OTT platforms yet.\n`;
            out += `\n(Data from JustWatch via TMDB)\n`;
            return out;
          }
        }
      } catch { /* fall through to generic */ }
    }
    out += `Search on these platforms:\n`;
    platforms.forEach(p => { out += `• ${p.name}: ${p.url}\n`; });
    out += `\n🎬 Book cinema tickets:\n`;
    cinemas.forEach(c => { out += `• ${c.name}: ${c.url} (${c.fee})\n`; });
    return out;
  },
});

const NowPlayingTool = new DynamicTool({
  name: 'now_playing_cinemas',
  description: 'Get movies currently playing in cinemas. Input: anything.',
  func: async () => {
    if (!hasTmdb()) return 'Please configure TMDB API key for cinema listings. Check bookmyshow.com for now playing movies.';
    try {
      const res = await axios.get(`${TMDB}/movie/now_playing?api_key=${tmdbKey()}&region=IN`);
      const movies = (res.data.results || []).slice(0, 10);
      let out = `🎬 Currently in Indian cinemas:\n\n`;
      movies.forEach((m, i) => {
        out += `${i+1}. ${m.title} (${m.release_date?.slice(0,4)}) ⭐${m.vote_average?.toFixed(1)}\n`;
        out += `   Book: https://in.bookmyshow.com/search?q=${encodeURIComponent(m.title)}\n\n`;
      });
      return out;
    } catch (e) {
      return `Could not fetch now playing: ${e.message}`;
    }
  },
});

// ── Agent class ────────────────────────────────────────────────────────────────
class OTTAgent extends BaseAgent {
  constructor(deps) {
    super('ott-agent', {
      model: config.ollama.defaultModel,
      maxIterations: 5,
      systemPrompt: `You are CineSync AI, an intelligent OTT and cinema assistant for India.
You help users:
- Discover movies and shows across Netflix, Prime Video, Disney+ Hotstar, JioCinema, SonyLIV, ZEE5, MX Player & Voot
- Find the best mood-matched content (comedy, thriller, romance, horror, sci-fi, documentary)
- Book cinema tickets via BookMyShow and Paytm with full fee transparency
- Understand what's trending, now playing in cinemas, and upcoming releases
- Get AI-powered "where to watch" (JustWatch data when available)
- Find similar titles and get recommendations

Pain points you solve:
- Always show cinema booking fees UPFRONT (₹25-40/ticket convenience fee + GST)
- Always clarify what's "Free with subscription" vs "Rent/Buy"
- Always show cancellation policy for cinema bookings (usually non-refundable)
- Hotstar subscription tier clearly shown (Mobile/Super/Premium)
- No confusion between what Prime includes vs extra-rental

Be concise, enthusiastic, and helpful. Use emojis. Recommend specific titles.`,
    }, [SearchTitleTool, TrendingTool, RecommendationTool, WhereToWatchTool, NowPlayingTool]);
  }
}

// ── Registration ───────────────────────────────────────────────────────────────
agentRegistry.register('ott-agent', OTTAgent, {
  name: 'CineSync',
  description: 'Movies, shows & OTT in one place — discover, stream or book cinema tickets across Netflix, Prime, Hotstar, BookMyShow & more',
  category: CATEGORIES.MEDIA,
  icon: 'Film',
  color: '#8B5CF6',
  model: config.ollama.defaultModel,
  examples: [
    'What\'s trending on Netflix India?',
    'Find thrillers under 2 hours',
    'Is Dune available on any OTT?',
    'Book tickets for latest movies',
  ],
  keywords: [
    'movie', 'movies', 'film', 'series', 'show', 'shows', 'watch', 'streaming',
    'netflix', 'prime', 'hotstar', 'jiocinema', 'sonyliv', 'zee5', 'ott',
    'cinema', 'theatre', 'bookmyshow', 'paytm movies', 'ticket', 'book ticket',
    'trending series', 'new release', 'now playing', 'coming soon', 'anime',
    'bollywood', 'hollywood', 'web series', 'season', 'episode', 'trailer',
    'recommend movie', 'what to watch', 'mood', 'horror', 'comedy', 'thriller',
  ],
  freeAPIs: ['TVmaze (no key)', 'Jikan/anime (no key)', 'TMDB (optional key)'],
});

export default OTTAgent;
