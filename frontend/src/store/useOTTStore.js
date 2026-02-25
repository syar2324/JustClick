import { create } from 'zustand';
import axios from 'axios';

const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://127.0.0.1:3001';
const TVMAZE = 'https://api.tvmaze.com';
const JIKAN = 'https://api.jikan.moe/v4';

function normalizeTVMazeShow(show) {
  const s = show?.show || show || {};
  return {
    id: `tvmaze_${s.id}`,
    type: 'show',
    title: s.name || 'Unknown',
    year: s.premiered ? s.premiered.slice(0, 4) : null,
    rating: s.rating?.average || null,
    votes: null,
    genres: s.genres || [],
    runtime: s.runtime || s.averageRuntime || null,
    language: s.language || null,
    synopsis: s.summary?.replace(/<[^>]+>/g, '').slice(0, 400) || '',
    poster: s.image?.medium || s.image?.original || null,
    backdrop: s.image?.original || null,
    _source: 'tvmaze',
  };
}

function normalizeJikanAnime(anime) {
  return {
    id: `jikan_${anime?.mal_id}`,
    type: 'anime',
    title: anime?.title_english || anime?.title || 'Unknown',
    year: anime?.year || (anime?.aired?.from ? new Date(anime.aired.from).getFullYear() : null),
    rating: anime?.score || null,
    votes: anime?.scored_by || 0,
    genres: (anime?.genres || []).map(g => g.name),
    runtime: anime?.duration ? parseInt(anime.duration, 10) || null : null,
    language: 'Japanese',
    synopsis: anime?.synopsis?.slice(0, 400) || '',
    poster: anime?.images?.jpg?.large_image_url || anime?.images?.jpg?.image_url || null,
    backdrop: anime?.images?.jpg?.large_image_url || null,
    episodes: anime?.episodes || null,
    status: anime?.status || null,
    _source: 'jikan',
  };
}

// ── OTT Platform deep-links ────────────────────────────────────────────────────
export function getOTTLinks(title) {
  const q = encodeURIComponent(title);
  return [
    { name: 'Netflix',         emoji: '🔴', color: '#E50914', url: `https://www.netflix.com/search?q=${q}`,                               tier: 'Subscription' },
    { name: 'Prime Video',     emoji: '🔵', color: '#00A8E0', url: `https://www.primevideo.com/search/ref=atv_sr_sug_3?phrase=${q}`,      tier: 'Prime / Rent' },
    { name: 'Disney+ Hotstar', emoji: '🟣', color: '#1A237E', url: `https://www.hotstar.com/in/search?q=${q}`,                            tier: 'Super/Premium' },
    { name: 'JioCinema',       emoji: '💜', color: '#7B2D8B', url: `https://www.jiocinema.com/search/${q}`,                               tier: 'Free / Premium' },
    { name: 'SonyLIV',         emoji: '🟢', color: '#003087', url: `https://www.sonyliv.com/search?q=${q}`,                               tier: 'Subscription' },
    { name: 'ZEE5',            emoji: '🟡', color: '#6B22C7', url: `https://www.zee5.com/search?q=${q}`,                                  tier: 'Free / Premium' },
    { name: 'MX Player',       emoji: '⚫', color: '#F77F00', url: `https://www.mxplayer.in/search?q=${q}`,                               tier: 'Free' },
    { name: 'Voot',            emoji: '🟠', color: '#FF6E00', url: `https://www.voot.com/search?q=${q}`,                                  tier: 'Free / Select' },
  ];
}

// ── Cinema booking links ───────────────────────────────────────────────────────
export function getCinemaLinks(title) {
  const q = encodeURIComponent(title);
  return [
    { name: 'BookMyShow', emoji: '🎟️', color: '#E11B22', url: `https://in.bookmyshow.com/search?q=${q}`,       fee: '~₹30/ticket',    refund: 'Non-refundable after booking',  note: 'Largest selection of cinemas' },
    { name: 'Paytm',      emoji: '💳', color: '#00BAF2', url: `https://paytm.com/movies/search?q=${q}`,         fee: '~₹25/ticket',    refund: 'Check at time of booking',      note: 'Cashback offers available' },
    { name: 'PVR',        emoji: '🎬', color: '#F4D03F', url: `https://www.pvrcinemas.com/movies/`,             fee: '~₹40/ticket',    refund: 'No cancellation on premium',    note: 'Premium recliner seats' },
    { name: 'INOX',       emoji: '🍿', color: '#2ECC71', url: `https://www.inoxmovies.com/movies`,              fee: '~₹25/ticket',    refund: 'Limited cancellation window',   note: 'Dolby Atmos available' },
  ];
}

// ── Mood → Genre mapping ───────────────────────────────────────────────────────
export const MOODS = [
  { emoji: '😂', label: 'Funny',       genres: ['Comedy', 'Animation'],              color: '#F59E0B', tmdbIds: [35, 16] },
  { emoji: '😢', label: 'Emotional',   genres: ['Drama', 'Romance'],                 color: '#3B82F6', tmdbIds: [18, 10749] },
  { emoji: '😱', label: 'Thrilled',    genres: ['Thriller', 'Mystery'],              color: '#EF4444', tmdbIds: [53, 9648] },
  { emoji: '❤️', label: 'Romantic',   genres: ['Romance'],                           color: '#EC4899', tmdbIds: [10749] },
  { emoji: '🚀', label: 'Pumped',      genres: ['Action', 'Adventure'],              color: '#F97316', tmdbIds: [28, 12] },
  { emoji: '🧠', label: 'Mind-blown',  genres: ['Science Fiction', 'Mystery'],       color: '#8B5CF6', tmdbIds: [878, 9648] },
  { emoji: '👹', label: 'Scared',      genres: ['Horror'],                           color: '#6B7280', tmdbIds: [27] },
  { emoji: '🌍', label: 'Inspired',    genres: ['Documentary', 'History'],           color: '#10B981', tmdbIds: [99, 36] },
  { emoji: '✨', label: 'Fantasy',     genres: ['Fantasy', 'Animation'],             color: '#A78BFA', tmdbIds: [14, 16] },
  { emoji: '🕵️', label: 'Mystery',   genres: ['Crime', 'Mystery'],                  color: '#6366F1', tmdbIds: [80, 9648] },
];

export const LANGUAGES = ['All', 'Hindi', 'English', 'Tamil', 'Telugu', 'Malayalam', 'Kannada', 'Bengali', 'Korean', 'Japanese', 'Spanish'];

export const DURATIONS = [
  { label: 'Any',       max: null },
  { label: '< 90 min',  max: 90 },
  { label: '< 2 hrs',   max: 120 },
  { label: '< 2.5 hrs', max: 150 },
  { label: 'Long (+)',  max: 999, min: 150 },
];

// ── Store ──────────────────────────────────────────────────────────────────────
export const useOTTStore = create((set, get) => ({
  // ── Content ───────────────────────────────────────────────────────────────────
  trendingMovies: [],
  trendingShows:  [],
  trendingAnime:  [],
  nowPlaying:     [],
  upcoming:       [],
  searchResults:  { movies: [], shows: [], anime: [] },

  // ── Selected title ────────────────────────────────────────────────────────────
  selectedTitle:  null,
  titleLoading:   false,

  // ── Config ────────────────────────────────────────────────────────────────────
  hasTmdbKey:     false,
  apiError:       null,

  // ── Filters ───────────────────────────────────────────────────────────────────
  activeMood:       null,
  activeGenreIds:   [],
  durationFilter:   null,   // max minutes
  languageFilter:   'All',
  platformFilter:   null,
  activeTab:        'trending',  // trending | movies | shows | anime | cinema | schedule
  searchQuery:      '',

  // ── UI ────────────────────────────────────────────────────────────────────────
  isLoading:    false,
  isSearching:  false,
  activePanel:  'none',   // detail | watchlist | ai

  // ── Watchlist ─────────────────────────────────────────────────────────────────
  watchlist: [],

  // ── AI Chat ───────────────────────────────────────────────────────────────────
  aiMessages:  [],
  isAiLoading: false,

  // ── Schedule ──────────────────────────────────────────────────────────────────
  schedule:    [],

  // ── Init: check TMDB key + fetch trending ─────────────────────────────────────
  init: async () => {
    try {
      const cfg = await axios.get(`${BACKEND}/api/ott/config`);
      set({ hasTmdbKey: cfg.data.hasTmdbKey, apiError: null });
    } catch {
      set({ hasTmdbKey: false, apiError: 'CineSync backend is offline. Loading public fallback data.' });
    }
    get().fetchTrending();
  },

  // ── Fetch trending content ────────────────────────────────────────────────────
  fetchTrending: async () => {
    set({ isLoading: true, apiError: null });
    try {
      const res = await axios.get(`${BACKEND}/api/ott/trending`);
      set({
        trendingMovies: res.data.movies || [],
        trendingShows:  res.data.shows  || [],
        trendingAnime:  res.data.anime  || [],
        isLoading:      false,
        apiError:       null,
      });
    } catch {
      try {
        const [showsRes, animeRes, animeMoviesRes] = await Promise.allSettled([
          fetch(`${TVMAZE}/shows?page=0`),
          fetch(`${JIKAN}/top/anime?limit=20&filter=airing`),
          fetch(`${JIKAN}/top/anime?type=movie&limit=20&filter=bypopularity`),
        ]);

        const shows = (showsRes.status === 'fulfilled' && showsRes.value.ok)
          ? (await showsRes.value.json()).slice(0, 20).map(normalizeTVMazeShow)
          : [];
        const anime = (animeRes.status === 'fulfilled' && animeRes.value.ok)
          ? (await animeRes.value.json()).data?.slice(0, 20).map(normalizeJikanAnime) || []
          : [];
        const movies = (animeMoviesRes.status === 'fulfilled' && animeMoviesRes.value.ok)
          ? (await animeMoviesRes.value.json()).data?.slice(0, 20).map(normalizeJikanAnime) || []
          : [];

        const hasFallbackData = Boolean(movies.length || shows.length || anime.length);
        set({
          trendingMovies: movies,
          trendingShows: shows,
          trendingAnime: anime,
          isLoading: false,
          apiError: hasFallbackData
            ? 'Using fallback sources (TVMaze/Jikan) because backend is unreachable.'
            : `Could not load CineSync data. Start backend on ${BACKEND}.`,
        });
      } catch {
        set({
          isLoading: false,
          apiError: `Could not load CineSync data. Start backend on ${BACKEND}.`,
        });
      }
    }
  },

  // ── Fetch now playing (cinema) ────────────────────────────────────────────────
  fetchNowPlaying: async () => {
    set({ isLoading: true });
    try {
      const res = await axios.get(`${BACKEND}/api/ott/now-playing`);
      set({ nowPlaying: res.data.movies || [], isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  // ── Fetch upcoming cinema ─────────────────────────────────────────────────────
  fetchUpcoming: async () => {
    set({ isLoading: true });
    try {
      const res = await axios.get(`${BACKEND}/api/ott/upcoming`);
      set({ upcoming: res.data.movies || [], isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  // ── Search ────────────────────────────────────────────────────────────────────
  searchTitles: async (q) => {
    if (!q.trim()) {
      set({ searchResults: { movies: [], shows: [], anime: [] }, searchQuery: '' });
      return;
    }
    set({ isSearching: true, searchQuery: q });
    try {
      const res = await axios.get(`${BACKEND}/api/ott/search?q=${encodeURIComponent(q)}&type=all`);
      set({ searchResults: res.data, isSearching: false });
    } catch {
      set({ isSearching: false });
    }
  },

  // ── Fetch full title details ───────────────────────────────────────────────────
  selectTitle: async (title) => {
    // Show immediately with what we have
    set({ selectedTitle: title, activePanel: 'detail', titleLoading: true });
    try {
      const res = await axios.get(`${BACKEND}/api/ott/detail/${title.type}/${title.id}`);
      set({ selectedTitle: { ...title, ...res.data }, titleLoading: false });
    } catch {
      set({ titleLoading: false });
    }
  },

  // ── Mood picker → fetch genre movies ─────────────────────────────────────────
  pickMood: async (mood) => {
    set({ activeMood: mood, activeTab: 'movies', isLoading: true });
    try {
      const genreId = mood.tmdbIds?.[0];
      if (genreId) {
        const res = await axios.get(`${BACKEND}/api/ott/genre-movies?genre_id=${genreId}`);
        set({ trendingMovies: res.data.movies || [], isLoading: false });
      } else {
        set({ isLoading: false });
      }
    } catch {
      set({ isLoading: false });
    }
  },

  // ── Fetch schedule ────────────────────────────────────────────────────────────
  fetchSchedule: async () => {
    set({ isLoading: true });
    try {
      const res = await axios.get(`${BACKEND}/api/ott/schedule`);
      set({ schedule: res.data.shows || [], isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  // ── Filters ───────────────────────────────────────────────────────────────────
  setActiveTab:      (tab)  => set({ activeTab: tab, activeMood: null }),
  setDurationFilter: (d)    => set({ durationFilter: d }),
  setLanguageFilter: (l)    => set({ languageFilter: l }),
  setPlatformFilter: (p)    => set({ platformFilter: p }),
  clearFilters:      ()     => set({ activeMood: null, durationFilter: null, languageFilter: 'All', platformFilter: null }),
  setPanel:          (p)    => set({ activePanel: p }),
  setSearchQuery:    (q)    => set({ searchQuery: q }),

  // ── Computed: get visible titles with filters applied ─────────────────────────
  getVisibleTitles: () => {
    const {
      activeTab, searchQuery, searchResults,
      trendingMovies, trendingShows, trendingAnime,
      nowPlaying, upcoming, schedule,
      durationFilter, languageFilter,
    } = get();

    if (searchQuery.trim()) {
      // Merge search results
      return [
        ...searchResults.movies,
        ...searchResults.shows,
        ...searchResults.anime,
      ];
    }

    let list = [];
    switch (activeTab) {
      case 'trending': list = [...trendingMovies, ...trendingShows, ...trendingAnime]; break;
      case 'movies':   list = trendingMovies; break;
      case 'shows':    list = trendingShows;  break;
      case 'anime':    list = trendingAnime;  break;
      case 'cinema':   list = [...nowPlaying, ...upcoming]; break;
      case 'schedule': return schedule;
      default:         list = [...trendingMovies, ...trendingShows];
    }

    // Duration filter
    if (durationFilter) {
      list = list.filter(t => {
        if (!t.runtime) return true;
        if (durationFilter.min) return t.runtime >= durationFilter.min;
        return t.runtime <= durationFilter.max;
      });
    }

    // Language filter
    if (languageFilter && languageFilter !== 'All') {
      const lang = languageFilter.toLowerCase();
      const LANG_MAP = { hindi: 'hi', english: 'en', tamil: 'ta', telugu: 'te', malayalam: 'ml', kannada: 'kn', bengali: 'bn', korean: 'ko', japanese: 'ja', spanish: 'es' };
      const code = LANG_MAP[lang] || lang;
      list = list.filter(t => !t.language || t.language === code || t.language === lang);
    }

    return list;
  },

  // ── Watchlist ─────────────────────────────────────────────────────────────────
  toggleWatchlist: (title) =>
    set(state => {
      const exists = state.watchlist.find(t => t.id === title.id);
      return { watchlist: exists ? state.watchlist.filter(t => t.id !== title.id) : [...state.watchlist, title] };
    }),

  isInWatchlist: (titleId) => get().watchlist.some(t => t.id === titleId),

  // ── AI Chat ───────────────────────────────────────────────────────────────────
  sendAIMessage: async (message) => {
    const userMsg = { role: 'user', content: message, id: Date.now() };
    set(state => ({ aiMessages: [...state.aiMessages, userMsg], isAiLoading: true }));
    try {
      const res = await axios.post(`${BACKEND}/api/agents/ott-agent/chat`, {
        message,
        sessionId: `ott-ai-${Date.now()}`,
      });
      const reply = res.data?.response || res.data?.message || 'Let me help you find something great to watch!';
      set(state => ({
        aiMessages: [...state.aiMessages, { role: 'ai', content: reply, id: Date.now() + 1 }],
        isAiLoading: false,
      }));
    } catch {
      set(state => ({
        aiMessages: [...state.aiMessages, {
          role: 'ai',
          content: 'Having trouble connecting right now — try browsing content above!',
          id: Date.now() + 1,
        }],
        isAiLoading: false,
      }));
    }
  },

  clearAIChat: () => set({ aiMessages: [] }),
}));
