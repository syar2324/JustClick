import express from 'express';

const router = express.Router();

// ── API bases ──────────────────────────────────────────────────────────────────
const TMDB   = 'https://api.themoviedb.org/3';
const TVMAZE = 'https://api.tvmaze.com';
const JIKAN  = 'https://api.jikan.moe/v4';

const hasTmdb  = () => !!(process.env.TMDB_API_KEY);
const tmdbKey  = () => process.env.TMDB_API_KEY || '';

// ── In-memory cache ────────────────────────────────────────────────────────────
const cache = {};
function getCached(key) {
  const e = cache[key];
  return (e && Date.now() - e.ts < e.ttl) ? e.data : null;
}
function setCache(key, data, ttl = 60 * 60 * 1000) { cache[key] = { ts: Date.now(), data, ttl }; }

// ── Normalizers ────────────────────────────────────────────────────────────────
const IMG = (path, size = 'w500') =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

const TMDB_GENRES = {
  28:'Action',12:'Adventure',16:'Animation',35:'Comedy',80:'Crime',99:'Documentary',
  18:'Drama',10751:'Family',14:'Fantasy',36:'History',27:'Horror',10402:'Music',
  9648:'Mystery',10749:'Romance',878:'Sci-Fi',53:'Thriller',10752:'War',37:'Western',
  10759:'Action & Adventure',10762:'Kids',10763:'News',10764:'Reality',
  10765:'Sci-Fi & Fantasy',10766:'Soap',10767:'Talk',10768:'War & Politics',
};

function normalizeTMDB(item, type = 'movie') {
  const isMovie = type === 'movie';
  return {
    id:          `tmdb_${type}_${item.id}`,
    tmdbId:      item.id,
    type,
    title:       item.title || item.name || 'Unknown',
    year:        (item.release_date || item.first_air_date || '').slice(0, 4) || null,
    rating:      item.vote_average ? +item.vote_average.toFixed(1) : null,
    votes:       item.vote_count || 0,
    genres:      (item.genre_ids || []).map(id => TMDB_GENRES[id]).filter(Boolean),
    runtime:     item.runtime || null,
    language:    item.original_language || null,
    synopsis:    item.overview || '',
    poster:      IMG(item.poster_path),
    backdrop:    IMG(item.backdrop_path, 'w1280'),
    tagline:     item.tagline || null,
    popularity:  item.popularity || 0,
    seasons:     item.number_of_seasons || null,
    episodes:    item.number_of_episodes || null,
    status:      item.status || null,
    _source:     'tmdb',
  };
}

function normalizeTVMaze(show) {
  const s = show.show || show;
  return {
    id:       `tvmaze_${s.id}`,
    tvmazeId: s.id,
    type:     'show',
    title:    s.name || 'Unknown',
    year:     s.premiered ? s.premiered.slice(0, 4) : null,
    rating:   s.rating?.average || null,
    votes:    null,
    genres:   s.genres || [],
    runtime:  s.runtime || s.averageRuntime || null,
    language: s.language || null,
    synopsis: s.summary?.replace(/<[^>]+>/g, '').slice(0, 400) || '',
    poster:   s.image?.medium || s.image?.original || null,
    backdrop: s.image?.original || null,
    network:  s.network?.name || s.webChannel?.name || null,
    status:   s.status || null,
    seasons:  null,
    _source:  'tvmaze',
  };
}

function normalizeJikan(anime) {
  return {
    id:       `jikan_${anime.mal_id}`,
    malId:    anime.mal_id,
    type:     'anime',
    title:    anime.title_english || anime.title || 'Unknown',
    year:     anime.year || (anime.aired?.from ? new Date(anime.aired.from).getFullYear() : null),
    rating:   anime.score || null,
    votes:    anime.scored_by || 0,
    genres:   (anime.genres || []).map(g => g.name),
    runtime:  anime.duration ? parseInt(anime.duration) || null : null,
    language: 'Japanese',
    synopsis: anime.synopsis?.slice(0, 400) || '',
    poster:   anime.images?.jpg?.large_image_url || anime.images?.jpg?.image_url || null,
    backdrop: anime.images?.jpg?.large_image_url || null,
    episodes: anime.episodes || null,
    status:   anime.status || null,
    _source:  'jikan',
  };
}

// ── GET /api/ott/config ────────────────────────────────────────────────────────
router.get('/config', (req, res) => {
  res.json({ hasTmdbKey: hasTmdb() });
});

// ── GET /api/ott/trending ──────────────────────────────────────────────────────
router.get('/trending', async (req, res) => {
  const { type = 'all' } = req.query;
  const cKey = `trending_${type}`;
  const cached = getCached(cKey);
  if (cached) return res.json(cached);

  try {
    const results = { movies: [], shows: [], anime: [] };

    // ── Try TMDB first (if key exists) ───────────────────────────────────────
    if (hasTmdb()) {
      const [movRes, showRes] = await Promise.allSettled([
        type !== 'shows' ? fetch(`${TMDB}/trending/movie/week?api_key=${tmdbKey()}`, { signal: AbortSignal.timeout(8000) }) : Promise.resolve(null),
        type !== 'movies' ? fetch(`${TMDB}/trending/tv/week?api_key=${tmdbKey()}`, { signal: AbortSignal.timeout(8000) }) : Promise.resolve(null),
      ]);
      if (movRes.status === 'fulfilled' && movRes.value?.ok) {
        const data = await movRes.value.json();
        results.movies = (data.results || []).slice(0, 20).map(m => normalizeTMDB(m, 'movie'));
      }
      if (showRes.status === 'fulfilled' && showRes.value?.ok) {
        const data = await showRes.value.json();
        results.shows = (data.results || []).slice(0, 20).map(s => normalizeTMDB(s, 'show'));
      }
    }

    // ── TVMaze fallback for shows (runs when TMDB key absent OR TMDB returned nothing) ──
    if (results.shows.length === 0 && type !== 'movies') {
      try {
        const r = await fetch(`${TVMAZE}/shows?page=0`, { signal: AbortSignal.timeout(8000) });
        if (r.ok) {
          const data = await r.json();
          results.shows = (data || []).slice(0, 20).map(normalizeTVMaze);
        }
      } catch { /* TVmaze unavailable */ }
    }

    // ── Jikan anime movies fallback for movies tab (always free) ─────────────
    if (results.movies.length === 0 && type !== 'shows' && type !== 'anime') {
      try {
        const r = await fetch(`${JIKAN}/top/anime?type=movie&limit=20&filter=bypopularity`, { signal: AbortSignal.timeout(6000) });
        if (r.ok) {
          const data = await r.json();
          results.movies = (data.data || []).slice(0, 20).map(normalizeJikan);
        }
      } catch { /* skip */ }
    }

    // ── Anime (Jikan — always free, always fetch) ─────────────────────────────
    if (type !== 'movies' && type !== 'shows') {
      try {
        const r = await fetch(`${JIKAN}/top/anime?limit=20&filter=airing`, { signal: AbortSignal.timeout(6000) });
        if (r.ok) {
          const data = await r.json();
          results.anime = (data.data || []).slice(0, 20).map(normalizeJikan);
        }
      } catch { /* skip anime if Jikan times out */ }
    }

    setCache(cKey, results, 60 * 60 * 1000); // 1 hour
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/ott/now-playing ───────────────────────────────────────────────────
router.get('/now-playing', async (req, res) => {
  if (!hasTmdb()) return res.json({ movies: [], noKey: true });
  const cached = getCached('now_playing');
  if (cached) return res.json(cached);
  try {
    const r = await fetch(`${TMDB}/movie/now_playing?api_key=${tmdbKey()}&region=IN`);
    const data = await r.json();
    const movies = (data.results || []).slice(0, 20).map(m => normalizeTMDB(m, 'movie'));
    const payload = { movies };
    setCache('now_playing', payload, 2 * 60 * 60 * 1000); // 2 hours
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/ott/upcoming ──────────────────────────────────────────────────────
router.get('/upcoming', async (req, res) => {
  if (!hasTmdb()) return res.json({ movies: [], noKey: true });
  const cached = getCached('upcoming');
  if (cached) return res.json(cached);
  try {
    const r = await fetch(`${TMDB}/movie/upcoming?api_key=${tmdbKey()}&region=IN`);
    const data = await r.json();
    const movies = (data.results || []).slice(0, 20).map(m => normalizeTMDB(m, 'movie'));
    const payload = { movies };
    setCache('upcoming', payload, 4 * 60 * 60 * 1000); // 4 hours
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/ott/search?q=&type= ──────────────────────────────────────────────
router.get('/search', async (req, res) => {
  const { q, type = 'all' } = req.query;
  if (!q) return res.json({ movies: [], shows: [], anime: [] });
  const cKey = `search_${q}_${type}`;
  const cached = getCached(cKey);
  if (cached) return res.json(cached);

  try {
    const results = { movies: [], shows: [], anime: [] };

    if (hasTmdb() && type !== 'anime') {
      const [movRes, showRes] = await Promise.allSettled([
        type !== 'shows' ? fetch(`${TMDB}/search/movie?query=${encodeURIComponent(q)}&api_key=${tmdbKey()}&region=IN`) : Promise.resolve(null),
        type !== 'movies' ? fetch(`${TMDB}/search/tv?query=${encodeURIComponent(q)}&api_key=${tmdbKey()}`) : Promise.resolve(null),
      ]);
      if (movRes.status === 'fulfilled' && movRes.value?.ok) {
        const data = await movRes.value.json();
        results.movies = (data.results || []).slice(0, 15).map(m => normalizeTMDB(m, 'movie'));
      }
      if (showRes.status === 'fulfilled' && showRes.value?.ok) {
        const data = await showRes.value.json();
        results.shows = (data.results || []).slice(0, 15).map(s => normalizeTMDB(s, 'show'));
      }
    } else if (!hasTmdb()) {
      try {
        const r = await fetch(`${TVMAZE}/search/shows?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(6000) });
        if (r.ok) {
          const data = await r.json();
          results.shows = (data || []).slice(0, 15).map(normalizeTVMaze);
        }
      } catch { /* TVmaze unavailable */ }
    }

    // Anime search (always try)
    if (type === 'all' || type === 'anime') {
      try {
        const r = await fetch(`${JIKAN}/anime?q=${encodeURIComponent(q)}&limit=10`, { signal: AbortSignal.timeout(5000) });
        if (r.ok) {
          const data = await r.json();
          results.anime = (data.data || []).slice(0, 10).map(normalizeJikan);
        }
      } catch { /* skip */ }
    }

    setCache(cKey, results, 30 * 60 * 1000); // 30 min
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/ott/detail/:type/:id ─────────────────────────────────────────────
// type = 'movie' | 'show'   id = TMDB numeric id (or tvmaze_id for shows)
router.get('/detail/:type/:id', async (req, res) => {
  const { type, id } = req.params;
  const cKey = `detail_${type}_${id}`;
  const cached = getCached(cKey);
  if (cached) return res.json(cached);

  try {
    // ── Jikan anime detail ─────────────────────────────────────────────────────
    if (id.startsWith('jikan_')) {
      const malId = id.replace('jikan_', '');
      const [animeRes, charsRes] = await Promise.allSettled([
        fetch(`${JIKAN}/anime/${malId}/full`, { signal: AbortSignal.timeout(6000) }),
        fetch(`${JIKAN}/anime/${malId}/characters`, { signal: AbortSignal.timeout(5000) }),
      ]);
      if (animeRes.status === 'fulfilled' && animeRes.value.ok) {
        const data = (await animeRes.value.json()).data;
        const normalized = {
          ...normalizeJikan(data),
          synopsis: data.synopsis || '',
          episodes: data.episodes || null,
          status:   data.status || null,
          studio:   (data.studios || [])[0]?.name || null,
          themes:   (data.themes || []).map(t => t.name),
          trailer:  data.trailer?.url || null,
          score:    data.score || null,
          rank:     data.rank || null,
          cast: [],
        };
        // Characters (limited)
        if (charsRes.status === 'fulfilled' && charsRes.value.ok) {
          const chars = (await charsRes.value.json()).data || [];
          normalized.cast = chars.slice(0, 8).map(c => ({
            name:      c.character?.name || '',
            character: c.role || 'Supporting',
            image:     c.character?.images?.jpg?.image_url || null,
          }));
        }
        setCache(cKey, normalized, 2 * 60 * 60 * 1000);
        return res.json(normalized);
      }
    }

    if (id.startsWith('tvmaze_')) {
      const numId = id.replace('tvmaze_', '');
      const [sRes, castRes] = await Promise.allSettled([
        fetch(`${TVMAZE}/shows/${numId}?embed[]=cast&embed[]=seasons`),
        fetch(`${TVMAZE}/shows/${numId}/cast`),
      ]);
      if (sRes.status === 'fulfilled' && sRes.value.ok) {
        const data = await sRes.value.json();
        const normalized = {
          ...normalizeTVMaze(data),
          seasons: data._embedded?.seasons?.length || null,
          cast: (data._embedded?.cast || []).slice(0, 8).map(c => ({
            name: c.person?.name, character: c.character?.name, image: c.person?.image?.medium,
          })),
        };
        setCache(cKey, normalized, 2 * 60 * 60 * 1000);
        return res.json(normalized);
      }
    }

    if (hasTmdb() && id.startsWith('tmdb_')) {
      const parts = id.split('_');
      const tmdbType = parts[1]; // movie or show(tv)
      const tmdbId   = parts[2];
      const endpoint = tmdbType === 'movie' ? 'movie' : 'tv';
      const [detailRes, creditsRes, provRes] = await Promise.allSettled([
        fetch(`${TMDB}/${endpoint}/${tmdbId}?api_key=${tmdbKey()}`),
        fetch(`${TMDB}/${endpoint}/${tmdbId}/credits?api_key=${tmdbKey()}`),
        fetch(`${TMDB}/${endpoint}/${tmdbId}/watch/providers?api_key=${tmdbKey()}`),
      ]);
      let detail = {};
      if (detailRes.status === 'fulfilled' && detailRes.value.ok) {
        const data = await detailRes.value.json();
        detail = normalizeTMDB(data, tmdbType === 'movie' ? 'movie' : 'show');
        detail.genres = (data.genres || []).map(g => g.name);
        detail.runtime = data.runtime || data.episode_run_time?.[0] || null;
      }
      if (creditsRes.status === 'fulfilled' && creditsRes.value.ok) {
        const data = await creditsRes.value.json();
        detail.cast = (data.cast || []).slice(0, 8).map(c => ({
          name: c.name, character: c.character,
          image: c.profile_path ? IMG(c.profile_path, 'w185') : null,
        }));
        detail.director = (data.crew || []).find(c => c.job === 'Director')?.name || null;
      }
      if (provRes.status === 'fulfilled' && provRes.value.ok) {
        const data = await provRes.value.json();
        detail.providers = data.results?.IN || null;  // JustWatch India data
      }
      setCache(cKey, detail, 2 * 60 * 60 * 1000);
      return res.json(detail);
    }

    res.status(404).json({ error: 'Title not found' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/ott/genre-movies?genre_id= ───────────────────────────────────────
router.get('/genre-movies', async (req, res) => {
  if (!hasTmdb()) return res.json({ movies: [] });
  const { genre_id, sort = 'popularity.desc' } = req.query;
  const cKey = `genre_movies_${genre_id}_${sort}`;
  const cached = getCached(cKey);
  if (cached) return res.json(cached);
  try {
    const r = await fetch(`${TMDB}/discover/movie?api_key=${tmdbKey()}&with_genres=${genre_id}&sort_by=${sort}&vote_count.gte=200`);
    const data = await r.json();
    const movies = (data.results || []).slice(0, 20).map(m => normalizeTMDB(m, 'movie'));
    const payload = { movies };
    setCache(cKey, payload, 60 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/ott/schedule ─────────────────────────────────────────────────────
// Today's TV schedule (TVmaze – always free)
router.get('/schedule', async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const cKey  = `schedule_${today}`;
  const cached = getCached(cKey);
  if (cached) return res.json(cached);
  try {
    const r = await fetch(`${TVMAZE}/schedule/web?date=${today}&country=IN`);
    const data = r.ok ? await r.json() : [];
    const shows = data.slice(0, 30).map(ep => ({
      showTitle:  ep.show?.name || ep._embedded?.show?.name || 'Unknown',
      epTitle:    ep.name || '',
      season:     ep.season, episode: ep.number,
      airtime:    ep.airtime,
      summary:    ep.summary?.replace(/<[^>]+>/g, '').slice(0, 100) || '',
      poster:     ep.show?.image?.medium || ep._embedded?.show?.image?.medium || null,
      platform:   ep.show?.webChannel?.name || ep._embedded?.show?.webChannel?.name || 'TV',
    }));
    const payload = { shows, date: today };
    setCache(cKey, payload, 2 * 60 * 60 * 1000);
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
