import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Search, Mic, MicOff, X, Star, Heart, Bot, Film, Tv, BookOpen,
  Calendar, Clock, ChevronRight, ExternalLink, Play, Bookmark,
  BookmarkCheck, AlertTriangle, CheckCircle, Info, Send, Trash2,
  Popcorn, Clapperboard, Globe, Zap, RefreshCw, Filter,
} from 'lucide-react';
import {
  useOTTStore, getCinemaLinks, MOODS, LANGUAGES, DURATIONS,
} from '../store/useOTTStore.js';
import toast from 'react-hot-toast';

// â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const fmtRuntime = (min) => {
  if (!min) return null;
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
};

const ratingColor = (r) => {
  if (!r) return '#6B7280';
  if (r >= 7.5) return '#10B981';
  if (r >= 6)   return '#F59E0B';
  return '#EF4444';
};

const typeLabel = (type) =>
  type === 'movie' ? 'ðŸŽ¬ Movie' : type === 'show' ? 'ðŸ“º Show' : 'ðŸŽŒ Anime';

// â”€â”€ WhereToWatch section â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Shows real JustWatch data (if providers available) or all-platform search links
function WhereToWatch({ title, providers, hasTmdbKey }) {
  if (providers && (providers.flatrate?.length || providers.ads?.length)) {
    const KNOWN = {
      'Netflix': { emoji: '🔴', color: '#E50914' },
      'Amazon Prime Video': { emoji: '🔵', color: '#00A8E0' },
      'Disney+ Hotstar':    { emoji: '🟣', color: '#1A237E' },
      'JioCinema':          { emoji: '💜', color: '#7B2D8B' },
      'SonyLIV':            { emoji: '🟢', color: '#003087' },
      'ZEE5':               { emoji: '🟡', color: '#6B22C7' },
      'MX Player':          { emoji: '⚫', color: '#F77F00' },
      'Voot':               { emoji: '🟠', color: '#FF6E00' },
      'Apple TV':           { emoji: '🍎', color: '#555' },
      'Google Play Movies': { emoji: '▶️', color: '#4285F4' },
    };

    const streaming = [...(providers.flatrate || []), ...(providers.ads || [])]
      .filter((p, i, arr) => arr.findIndex(x => x.provider_id === p.provider_id) === i);

    const makeBtn = (p) => {
      const meta = KNOWN[p.provider_name] || { emoji: '▶️', color: '#6366F1' };
      const q = encodeURIComponent(`${title} ${p.provider_name} watch`);
      const url = `https://www.google.com/search?q=${q}`;
      return (
        <a key={p.provider_name} href={url} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:opacity-90 hover:scale-105 transition-all"
          style={{ backgroundColor: meta.color + '22', color: meta.color, border: `1px solid ${meta.color}44` }}>
          {meta.emoji} {p.provider_name} <ExternalLink size={8} />
        </a>
      );
    };

    return (
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 mb-1">
          <CheckCircle size={12} className="text-green-400" />
          <span className="text-xs font-semibold text-green-400">Currently streaming in India (verified)</span>
        </div>
        <div>
          <p className="text-[10px] text-gray-500 mb-1.5">✅ Stream now:</p>
          <div className="flex flex-wrap gap-1.5">{streaming.map(makeBtn)}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 bg-amber-500/8 border border-amber-500/25 rounded-lg px-3 py-2">
        <AlertTriangle size={11} className="text-amber-400 mt-0.5 shrink-0" />
        <p className="text-[11px] text-amber-300/80 leading-snug">
          {hasTmdbKey
            ? 'No verified streaming provider available for this title in India right now.'
            : <>Add a free <span className="font-semibold text-amber-400">TMDB API key</span> in your <code>.env</code> to see verified streaming providers.</>
          }
        </p>
      </div>
    </div>
  );
}
// â”€â”€ Cinema Booking card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function CinemaBookingSection({ title }) {
  const links = getCinemaLinks(title);
  return (
    <div className="bg-gray-800/60 rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Clapperboard size={14} className="text-violet-400" />
        <h4 className="text-sm font-semibold text-white">Book Cinema Tickets</h4>
      </div>
      {/* Pain-point upfront disclosure */}
      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="flex items-center gap-1 text-amber-400">
          <AlertTriangle size={9} />Convenience fee applies
        </div>
        <div className="flex items-center gap-1 text-red-400">
          <Info size={9} />Usually non-refundable
        </div>
        <div className="flex items-center gap-1 text-green-400">
          <CheckCircle size={9} />Seat category shown upfront
        </div>
        <div className="flex items-center gap-1 text-blue-400">
          <Info size={9} />All cinemas in one search
        </div>
      </div>
      <div className="space-y-1.5">
        {links.map(link => (
          <a
            key={link.name}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between px-3 py-2 rounded-lg bg-gray-900 hover:bg-gray-800 border border-gray-700 hover:border-violet-500/40 transition-all group"
          >
            <div className="flex items-center gap-2">
              <span className="text-base leading-none">{link.emoji}</span>
              <div>
                <p className="text-xs font-semibold text-white group-hover:text-violet-300">{link.name}</p>
                <p className="text-[10px] text-gray-500">{link.fee} Â· {link.note}</p>
              </div>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-red-400/80 shrink-0">
              <AlertTriangle size={8} />
              <span className="hidden group-hover:inline">{link.refund}</span>
              <ExternalLink size={9} className="text-gray-500 group-hover:text-violet-400" />
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}

function CinemaQuickActions({ title }) {
  const links = getCinemaLinks(title);
  const bookMyShow = links.find(l => l.name === 'BookMyShow');
  const paytm = links.find(l => l.name === 'Paytm');

  return (
    <div className="flex gap-1.5" onClick={e => e.stopPropagation()}>
      {bookMyShow && (
        <a
          href={bookMyShow.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-lg bg-red-500/15 border border-red-500/35 text-red-300 hover:bg-red-500/25 transition-colors"
        >
          {bookMyShow.emoji} BookMyShow <ExternalLink size={9} />
        </a>
      )}
      {paytm && (
        <a
          href={paytm.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 hover:bg-cyan-500/25 transition-colors"
        >
          {paytm.emoji} Paytm <ExternalLink size={9} />
        </a>
      )}
    </div>
  );
}

// â”€â”€ Rating badge â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function RatingBadge({ rating }) {
  if (!rating) return null;
  return (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold"
      style={{ backgroundColor: ratingColor(rating) + '22', color: ratingColor(rating) }}>
      <Star size={8} fill="currentColor" />
      {rating}
    </span>
  );
}

// â”€â”€ Title Card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function TitleCard({ title, showCinemaActions = false }) {
  const { selectTitle, toggleWatchlist, isInWatchlist } = useOTTStore();
  const watchlisted = isInWatchlist(title.id);

  return (
    <div
      onClick={() => selectTitle(title)}
      className="group relative bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden cursor-pointer hover:border-violet-500/40 hover:-translate-y-0.5 transition-all duration-200"
    >
      {/* Poster */}
      <div className="relative h-52 bg-gray-800 overflow-hidden">
        {title.poster ? (
          <img
            src={title.poster}
            alt={title.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            onError={e => { e.target.style.display = 'none'; }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gray-800">
            <Film size={32} className="text-gray-600" />
          </div>
        )}
        {/* Overlay gradient */}
        <div className="absolute inset-0 bg-gradient-to-t from-gray-900/80 via-transparent to-transparent" />

        {/* Top badges */}
        <div className="absolute top-2 left-2 flex flex-col gap-1">
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-violet-600/80 text-white leading-none backdrop-blur-sm">
            {typeLabel(title.type)}
          </span>
          {title.year && (
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/60 text-gray-300 leading-none backdrop-blur-sm">
              {title.year}
            </span>
          )}
        </div>

        {/* Watchlist button */}
        <button
          onClick={e => { e.stopPropagation(); toggleWatchlist(title); }}
          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center hover:scale-110 transition-transform"
        >
          {watchlisted
            ? <BookmarkCheck size={13} className="text-violet-400" />
            : <Bookmark size={13} className="text-gray-300" />}
        </button>

        {/* Rating bottom-left */}
        <div className="absolute bottom-2 left-2">
          <RatingBadge rating={title.rating} />
        </div>

        {/* Runtime bottom-right */}
        {title.runtime && (
          <span className="absolute bottom-2 right-2 text-[9px] text-gray-400 bg-black/50 px-1.5 py-0.5 rounded leading-none backdrop-blur-sm flex items-center gap-0.5">
            <Clock size={8} />{fmtRuntime(title.runtime)}
          </span>
        )}
      </div>

      {/* Info */}
      <div className="p-3 space-y-2">
        <h3 className="text-sm text-white font-semibold line-clamp-1 group-hover:text-violet-300 transition-colors">
          {title.title}
        </h3>
        {title.genres?.length > 0 && (
          <div className="flex gap-1 flex-wrap">
            {title.genres.slice(0, 2).map(g => (
              <span key={g} className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-800 text-gray-400">{g}</span>
            ))}
          </div>
        )}

        {showCinemaActions && title.type === 'movie' && (
          <CinemaQuickActions title={title.title} />
        )}
      </div>
    </div>
  );
}

// â”€â”€ Panel wrapper â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function SlidePanel({ title, icon, onClose, children, width = 'w-[480px]' }) {
  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="flex-1 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className={`${width} max-w-full h-full bg-gray-900 border-l border-gray-800 flex flex-col overflow-hidden`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800 shrink-0">
          <div className="flex items-center gap-2 text-white font-semibold">
            {icon}{title}
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// â”€â”€ Title Detail Panel â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function TitleDetailPanel() {
  const { selectedTitle: t, setPanel, toggleWatchlist, isInWatchlist, titleLoading, hasTmdbKey } = useOTTStore();
  if (!t) return null;
  const watchlisted = isInWatchlist(t.id);
  const isMovie     = t.type === 'movie';

  return (
    <SlidePanel
      title="Title Details"
      icon={<Film size={16} className="text-violet-400" />}
      onClose={() => setPanel('none')}
      width="w-[500px]"
    >
      {/* Backdrop */}
      <div className="relative h-52 bg-gray-800 overflow-hidden shrink-0">
        {t.backdrop || t.poster ? (
          <img src={t.backdrop || t.poster} alt={t.title}
            className="w-full h-full object-cover"
            onError={e => { e.target.style.display = 'none'; }} />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <Film size={48} className="text-gray-700" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-gray-900/60 to-transparent" />
        {/* Poster overlay */}
        <div className="absolute bottom-3 left-4 flex items-end gap-3">
          {t.poster && (
            <img src={t.poster} alt="" className="w-16 h-24 object-cover rounded-lg border border-gray-700 shadow-xl" />
          )}
          <div>
            <h2 className="text-lg font-bold text-white leading-tight">{t.title}</h2>
            {t.tagline && <p className="text-xs text-gray-400 italic mt-0.5">"{t.tagline}"</p>}
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="text-[10px] bg-violet-600/80 text-white px-1.5 py-0.5 rounded">{typeLabel(t.type)}</span>
              {t.year && <span className="text-[10px] text-gray-400">{t.year}</span>}
              {t.runtime && <span className="text-[10px] text-gray-400 flex items-center gap-0.5"><Clock size={9} />{fmtRuntime(t.runtime)}</span>}
              {t.seasons && <span className="text-[10px] text-gray-400">{t.seasons} Seasons</span>}
            </div>
          </div>
        </div>
        <div className="absolute top-3 right-3 flex gap-2">
          {t.rating && <RatingBadge rating={t.rating} />}
        </div>
      </div>

      <div className="p-5 space-y-5">
        {titleLoading && (
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <div className="w-3 h-3 border border-violet-400 border-t-transparent rounded-full animate-spin" />
            Loading full detailsâ€¦
          </div>
        )}

        {/* Genres + Language + Status */}
        <div className="flex flex-wrap gap-1.5">
          {(t.genres || []).map(g => (
            <span key={g} className="text-xs px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-500/25 text-violet-300">{g}</span>
          ))}
          {t.language && (
            <span className="text-xs px-2 py-0.5 rounded-full bg-gray-800 text-gray-400 flex items-center gap-1">
              <Globe size={9} />{t.language.toUpperCase()}
            </span>
          )}
          {t.status && (
            <span className={`text-xs px-2 py-0.5 rounded-full ${t.status === 'Running' || t.status === 'Released' ? 'bg-green-500/15 text-green-400' : 'bg-gray-800 text-gray-500'}`}>
              {t.status}
            </span>
          )}
        </div>

        {/* Synopsis */}
        {t.synopsis && (
          <div>
            <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1.5">Synopsis</h4>
            <p className="text-sm text-gray-300 leading-relaxed">{t.synopsis}</p>
          </div>
        )}

        {/* Director + Cast */}
        {(t.director || t.cast?.length > 0) && (
          <div>
            {t.director && (
              <p className="text-xs text-gray-500 mb-2">ðŸŽ¬ Directed by <span className="text-white font-medium">{t.director}</span></p>
            )}
            {t.cast?.length > 0 && (
              <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1">
                {t.cast.map((c, i) => (
                  <div key={i} className="shrink-0 flex flex-col items-center gap-1 w-14">
                    {c.image
                      ? <img src={c.image} alt={c.name} className="w-10 h-10 rounded-full object-cover border border-gray-700" onError={e => { e.target.style.display = 'none'; }} />
                      : <div className="w-10 h-10 rounded-full bg-gray-700 flex items-center justify-center text-gray-500 text-xs">{c.name?.[0]}</div>
                    }
                    <p className="text-[9px] text-gray-400 text-center leading-tight line-clamp-2">{c.name}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* â”€â”€ Where to Watch â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div>
          <h4 className="text-sm font-semibold text-white mb-2.5 flex items-center gap-1.5">
            <Play size={13} className="text-violet-400" />Where to Watch
          </h4>
          <WhereToWatch title={t.title} providers={t.providers} hasTmdbKey={hasTmdbKey} />
        </div>

        {/* â”€â”€ Cinema Booking (movies only) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        {isMovie && <CinemaBookingSection title={t.title} />}

        {/* â”€â”€ Pain Points Fixed â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
        <div className="bg-green-500/5 border border-green-500/20 rounded-xl p-3">
          <p className="text-[10px] font-bold text-green-400 mb-2">âœ… CineSync Promise</p>
          <div className="space-y-1">
            {[
              isMovie && 'ðŸŽŸï¸ Booking fees shown before you click (no surprises)',
              isMovie && 'âŒ Non-refundable policy disclosed upfront',
              'âœ… "Free with subscription" clearly labeled',
              'ðŸ’° Rent/Buy pricing shown separately from included content',
              'ðŸ“± All 8 OTT platforms searchable in one place',
              t.type === 'show' && t.status === 'Ended' && 'âš ï¸ This show has ended â€” all episodes available',
            ].filter(Boolean).map((item, i) => (
              <p key={i} className="text-[10px] text-gray-400">{item}</p>
            ))}
          </div>
        </div>

        {/* Watchlist button */}
        <button
          onClick={() => { toggleWatchlist(t); toast.success(watchlisted ? 'Removed from watchlist' : 'Added to watchlist!'); }}
          className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
            watchlisted
              ? 'bg-violet-500/20 border border-violet-500/40 text-violet-300'
              : 'bg-violet-600 hover:bg-violet-500 text-white'
          }`}
        >
          {watchlisted ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
          {watchlisted ? 'In Watchlist' : 'Add to Watchlist'}
        </button>
      </div>
    </SlidePanel>
  );
}

// â”€â”€ Watchlist Panel â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function WatchlistPanel() {
  const { watchlist, toggleWatchlist, selectTitle, setPanel } = useOTTStore();
  return (
    <SlidePanel
      title={`Watchlist (${watchlist.length})`}
      icon={<BookmarkCheck size={16} className="text-violet-400" />}
      onClose={() => setPanel('none')}
    >
      {watchlist.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-64 text-gray-500 gap-3">
          <Bookmark size={40} className="opacity-30" />
          <p className="text-sm">Your watchlist is empty</p>
          <p className="text-xs text-gray-600">Click the bookmark icon on any title to save it</p>
        </div>
      ) : (
        <div className="p-4 space-y-3">
          {watchlist.map(title => (
            <div
              key={title.id}
              className="flex items-center gap-3 p-3 rounded-xl bg-gray-800 hover:bg-gray-700/80 transition-colors cursor-pointer group"
              onClick={() => { selectTitle(title); setPanel('detail'); }}
            >
              {title.poster
                ? <img src={title.poster} alt="" className="w-12 h-16 object-cover rounded-lg shrink-0" />
                : <div className="w-12 h-16 rounded-lg bg-gray-700 flex items-center justify-center shrink-0"><Film size={16} className="text-gray-500" /></div>
              }
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white font-medium line-clamp-1 group-hover:text-violet-300">{title.title}</p>
                <p className="text-xs text-gray-500 mt-0.5">{typeLabel(title.type)} Â· {title.year || '?'}</p>
                {title.rating && <RatingBadge rating={title.rating} />}
              </div>
              <button
                onClick={e => { e.stopPropagation(); toggleWatchlist(title); }}
                className="shrink-0 text-gray-500 hover:text-red-400 transition-colors"
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </SlidePanel>
  );
}

// â”€â”€ AI Panel â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function AIPanel() {
  const { aiMessages, isAiLoading, sendAIMessage, clearAIChat, setPanel } = useOTTStore();
  const [input, setInput] = useState('');
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [aiMessages]);

  const send = useCallback(() => {
    if (!input.trim()) return;
    sendAIMessage(input.trim());
    setInput('');
  }, [input, sendAIMessage]);

  const QUICK = [
    'What\'s trending on Netflix India?',
    'Best thrillers under 2 hours',
    'Is Dune on any OTT?',
    'Recommend something for a date night',
    'Top Korean dramas of 2025',
    'Best horror movies to watch tonight',
  ];

  return (
    <SlidePanel
      title="CineSync AI"
      icon={<Bot size={16} className="text-violet-400" />}
      onClose={() => setPanel('none')}
    >
      <div className="flex flex-col h-full">
        {/* Quick prompts */}
        <div className="p-4 border-b border-gray-800 bg-violet-500/5 shrink-0">
          <p className="text-xs font-semibold text-violet-400 mb-2">ðŸ’¡ Quick Ask</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK.map((q, i) => (
              <button key={i} onClick={() => sendAIMessage(q)}
                className="text-[10px] px-2 py-1 rounded-lg bg-violet-500/10 border border-violet-500/20 text-violet-300 hover:bg-violet-500/20 transition-colors whitespace-nowrap">
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {aiMessages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-48 text-gray-500 gap-3">
              <Bot size={36} className="opacity-30 text-violet-400" />
              <p className="text-sm">Ask me anything about movies & shows!</p>
              <p className="text-xs text-gray-600">Mood picks Â· where to watch Â· recommendations</p>
            </div>
          )}
          {aiMessages.map(msg => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-violet-600 text-white rounded-br-md'
                  : 'bg-gray-800 text-gray-200 rounded-bl-md'
              }`}>
                {msg.content}
              </div>
            </div>
          ))}
          {isAiLoading && (
            <div className="flex justify-start">
              <div className="bg-gray-800 rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-2">
                {[0,1,2].map(i => (
                  <div key={i} className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
                <span className="text-xs text-gray-500 ml-1">CineSync AI is thinking...</span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input */}
        <div className="p-4 border-t border-gray-800 shrink-0 flex items-center gap-2">
          {aiMessages.length > 0 && (
            <button onClick={clearAIChat} className="text-gray-600 hover:text-red-400 transition-colors shrink-0">
              <Trash2 size={15} />
            </button>
          )}
          <textarea
            rows={1}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Ask CineSync AI anything..."
            className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-violet-500 transition-colors resize-none"
          />
          <button onClick={send}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-violet-600 hover:bg-violet-500 text-white transition-colors shrink-0">
            <Send size={15} />
          </button>
        </div>
      </div>
    </SlidePanel>
  );
}

// â”€â”€ Schedule Row â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function ScheduleRow({ show }) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-900 border border-gray-800 hover:border-violet-500/30 transition-colors">
      {show.poster
        ? <img src={show.poster} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
        : <div className="w-10 h-10 rounded-lg bg-gray-800 flex items-center justify-center shrink-0"><Tv size={14} className="text-gray-600" /></div>
      }
      <div className="flex-1 min-w-0">
        <p className="text-sm text-white font-medium line-clamp-1">{show.showTitle}</p>
        <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">
          {show.epTitle && `"${show.epTitle}" Â· `}S{show.season}E{show.episode} Â· {show.platform}
        </p>
      </div>
      <span className="text-xs text-violet-400 shrink-0">{show.airtime}</span>
    </div>
  );
}

// â”€â”€ Main OTTPage â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function OTTPage() {
  const {
    activeTab, activePanel, isLoading, isSearching, searchQuery, searchResults,
    trendingMovies, trendingShows, trendingAnime, nowPlaying, upcoming, schedule,
    watchlist, activeMood, hasTmdbKey, apiError,
    durationFilter, languageFilter,
    init, fetchNowPlaying, fetchUpcoming, fetchSchedule, searchTitles,
    setActiveTab, setPanel, setDurationFilter, setLanguageFilter,
    clearFilters, getVisibleTitles, pickMood,
  } = useOTTStore();

  const [searchInput, setSearchInput]   = useState('');
  const [listening, setListening]       = useState(false);
  const [showFilters, setShowFilters]   = useState(false);
  const [showMoodBar, setShowMoodBar]   = useState(true);
  const searchRef  = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    init();
  }, []);

  // Lazy-load tab data
  useEffect(() => {
    if (activeTab === 'cinema' && nowPlaying.length === 0) fetchNowPlaying();
    if (activeTab === 'cinema' && upcoming.length === 0) fetchUpcoming();
    if (activeTab === 'schedule' && schedule.length === 0) fetchSchedule();
  }, [activeTab]);

  // Voice search
  const startVoice = useCallback(() => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      toast.error('Voice search not supported'); return;
    }
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new Rec();
    rec.lang = 'en-IN';
    rec.onstart = () => setListening(true);
    rec.onend   = () => setListening(false);
    rec.onresult = (e) => {
      const text = e.results[0][0].transcript;
      setSearchInput(text);
      searchTitles(text);
    };
    recognitionRef.current = rec;
    rec.start();
  }, [searchTitles]);

  const stopVoice = () => { recognitionRef.current?.stop(); setListening(false); };

  const handleSearch = (e) => {
    e.preventDefault();
    searchTitles(searchInput);
  };

  const clearSearch = () => {
    setSearchInput('');
    searchTitles('');
  };

  const visibleTitles = getVisibleTitles();

  const TABS = [
    { id: 'trending', icon: <Zap size={13} />,        label: 'ðŸ”¥ Trending' },
    { id: 'movies',   icon: <Film size={13} />,        label: 'ðŸŽ¬ Movies' },
    { id: 'shows',    icon: <Tv size={13} />,          label: 'ðŸ“º Shows' },
    { id: 'anime',    icon: <span className="text-xs">ðŸŽŒ</span>, label: 'ðŸŽŒ Anime' },
    { id: 'cinema',   icon: <Clapperboard size={13} />, label: 'ðŸŽª Cinema' },
    { id: 'schedule', icon: <Calendar size={13} />,    label: 'ðŸ“… Schedule' },
  ];

  return (
    <div className="flex flex-col h-full bg-gray-950 overflow-hidden">

      {/* â”€â”€ Header â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="shrink-0 bg-gray-900 border-b border-gray-800 px-4 py-3">
        <div className="flex items-center gap-3 max-w-6xl mx-auto">
          {/* Logo */}
          <div className="shrink-0 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-violet-500/20 flex items-center justify-center text-lg">ðŸŽ¬</div>
            <span className="font-bold text-white text-base hidden sm:block">CineSync</span>
          </div>

          {/* Search */}
          <form onSubmit={handleSearch} className="flex-1 flex items-center gap-2 bg-gray-800 border border-gray-700 rounded-xl px-3 py-2 focus-within:border-violet-500 transition-colors">
            <Search size={15} className="text-gray-400 shrink-0" />
            <input
              ref={searchRef}
              type="text"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder="Search movies, shows, anime..."
              className="flex-1 bg-transparent text-sm text-white placeholder-gray-500 outline-none min-w-0"
            />
            {searchInput && (
              <button type="button" onClick={clearSearch} className="text-gray-500 hover:text-white transition-colors shrink-0">
                <X size={13} />
              </button>
            )}
            <button type="button" onClick={listening ? stopVoice : startVoice}
              className={`shrink-0 transition-colors ${listening ? 'text-red-400 animate-pulse' : 'text-gray-400 hover:text-violet-400'}`}>
              {listening ? <MicOff size={15} /> : <Mic size={15} />}
            </button>
          </form>

          {/* Action buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {/* TMDB key status */}
            {!hasTmdbKey && (
              <div title="Add TMDB_API_KEY to .env for real OTT data"
                className="hidden md:flex items-center gap-1 text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-1 rounded-lg cursor-help">
                <AlertTriangle size={9} />No TMDB key
              </div>
            )}
            {hasTmdbKey && (
              <div className="hidden md:flex items-center gap-1 text-[10px] text-green-400 bg-green-500/10 border border-green-500/20 px-2 py-1 rounded-lg">
                <CheckCircle size={9} />Live data
              </div>
            )}

            <button onClick={() => setPanel('ai')}
              className="w-9 h-9 flex items-center justify-center rounded-xl bg-violet-500/10 border border-violet-500/30 text-violet-400 hover:bg-violet-500/20 transition-colors"
              title="CineSync AI">
              <Bot size={16} />
            </button>

            <button onClick={() => setPanel('watchlist')}
              className="relative w-9 h-9 flex items-center justify-center rounded-xl bg-gray-800 border border-gray-700 text-gray-400 hover:text-violet-400 transition-colors"
              title="Watchlist">
              <Bookmark size={16} />
              {watchlist.length > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-violet-600 rounded-full text-white text-[9px] font-bold flex items-center justify-center">
                  {watchlist.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* â”€â”€ Mood Bar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {showMoodBar && (
        <div className="shrink-0 bg-gray-900/60 border-b border-gray-800 px-4 py-2">
          <div className="flex items-center gap-2 max-w-6xl mx-auto">
            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider shrink-0">ðŸŽ­ Mood</span>
            <div className="flex-1 flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
              {MOODS.map(mood => (
                <button
                  key={mood.label}
                  onClick={() => pickMood(mood)}
                  className={`shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-all ${
                    activeMood?.label === mood.label
                      ? 'text-white scale-105'
                      : 'bg-gray-800/80 border border-gray-700 text-gray-400 hover:text-white'
                  }`}
                  style={activeMood?.label === mood.label ? { backgroundColor: mood.color + '33', borderColor: mood.color + '66', color: mood.color } : {}}
                >
                  {mood.emoji} {mood.label}
                </button>
              ))}
              {activeMood && (
                <button onClick={clearFilters}
                  className="shrink-0 px-2 py-1 rounded-full text-[10px] text-red-400 bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 transition-colors">
                  âœ• Clear
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* â”€â”€ Tab Bar â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="shrink-0 bg-gray-900/50 border-b border-gray-800 px-4">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide py-2 max-w-6xl mx-auto">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                activeTab === tab.id
                  ? 'bg-violet-600 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* â”€â”€ Filters Row â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="shrink-0 px-4 py-2 bg-gray-950 border-b border-gray-800/50">
        <div className="flex items-center gap-3 max-w-6xl mx-auto">
          <span className="text-xs text-gray-500 shrink-0">
            {isLoading || isSearching
              ? 'Loadingâ€¦'
              : searchQuery
                ? `${visibleTitles.length} results for "${searchQuery}"`
                : `${visibleTitles.length} titles`}
          </span>
          <div className="flex-1" />

          {/* Duration filter */}
          <select
            value={durationFilter?.label || 'Any'}
            onChange={e => {
              const d = DURATIONS.find(d => d.label === e.target.value);
              setDurationFilter(d?.max ? d : null);
            }}
            className="text-xs bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-gray-300 outline-none cursor-pointer"
          >
            {DURATIONS.map(d => <option key={d.label} value={d.label}>â± {d.label}</option>)}
          </select>

          {/* Language filter */}
          <select
            value={languageFilter}
            onChange={e => setLanguageFilter(e.target.value)}
            className="text-xs bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-gray-300 outline-none cursor-pointer"
          >
            {LANGUAGES.map(l => <option key={l}>{l}</option>)}
          </select>
        </div>
      </div>

      {apiError && (
        <div className="shrink-0 bg-amber-500/8 border-b border-amber-500/25 px-4 py-2">
          <div className="max-w-6xl mx-auto flex items-start gap-2 text-amber-300">
            <AlertTriangle size={13} className="mt-0.5 shrink-0" />
            <p className="text-xs">{apiError}</p>
          </div>
        </div>
      )}

      {/* â”€â”€ Pain Points Fixed Banner â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="shrink-0 bg-green-500/5 border-b border-green-500/20 px-4 py-1.5">
        <div className="flex items-center gap-4 max-w-6xl mx-auto overflow-x-auto scrollbar-hide">
          {[
            'âœ… Real OTT availability (with TMDB key)',
            'ðŸŽŸï¸ Cinema fees shown upfront',
            'âŒ Non-refundable policy disclosed',
            'ðŸ’° "Free with Sub" vs "Rent" clearly labeled',
            'ðŸ” All 8 OTT platforms in one search',
            'ðŸŽ­ Mood-based AI recommendations',
            'â±ï¸ Filter by how long you have',
            'ðŸš« No auto-play â€¢ No forced subscriptions',
          ].map((item, i) => (
            <span key={i} className="text-[10px] text-green-400/80 whitespace-nowrap shrink-0">{item}</span>
          ))}
        </div>
      </div>

      {/* â”€â”€ Content Area â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="max-w-6xl mx-auto">

          {/* Schedule tab â€” different layout */}
          {activeTab === 'schedule' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-white">ðŸ“… Today's TV Schedule (India)</h2>
                <button onClick={fetchSchedule} className="text-gray-500 hover:text-violet-400 transition-colors">
                  <RefreshCw size={13} />
                </button>
              </div>
              {isLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="h-14 bg-gray-900 rounded-xl animate-pulse" />
                  ))}
                </div>
              ) : schedule.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 text-gray-500 gap-3">
                  <Calendar size={36} className="opacity-30" />
                  <p>No schedule data available</p>
                </div>
              ) : (
                schedule.map((show, i) => <ScheduleRow key={i} show={show} />)
              )}
            </div>
          )}

          {/* No-TMDB-key message for cinema tab */}
          {activeTab === 'cinema' && !hasTmdbKey && (
            <div className="mb-4 flex items-start gap-3 bg-amber-500/8 border border-amber-500/25 rounded-xl p-4">
              <AlertTriangle size={16} className="text-amber-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-amber-400">Set up TMDB API Key for Cinema Data</p>
                <p className="text-xs text-gray-400 mt-1">
                  Add <code className="bg-gray-800 px-1 rounded text-amber-300">TMDB_API_KEY=your_key</code> to your backend <code className="bg-gray-800 px-1 rounded">.env</code> file.
                  Get a free key at <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer" className="text-violet-400 hover:underline">themoviedb.org</a> (free account, no credit card).
                </p>
                <p className="text-xs text-gray-500 mt-1.5">In the meantime, book tickets directly:</p>
                <div className="flex gap-2 mt-2 flex-wrap">
                  {getCinemaLinks('').slice(0, 4).map(l => (
                    <a key={l.name} href={l.url} target="_blank" rel="noopener noreferrer"
                      className="text-xs px-2.5 py-1 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-400 hover:bg-violet-500/25 transition-colors flex items-center gap-1">
                      {l.emoji} {l.name} <ExternalLink size={9} />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Loading skeletons */}
          {(isLoading || isSearching) && activeTab !== 'schedule' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="bg-gray-900 rounded-2xl overflow-hidden animate-pulse">
                  <div className="h-52 bg-gray-800" />
                  <div className="p-3 space-y-2">
                    <div className="h-3 bg-gray-800 rounded w-2/3" />
                    <div className="h-3 bg-gray-800 rounded w-full" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Empty state */}
          {!isLoading && !isSearching && visibleTitles.length === 0 && activeTab !== 'schedule' && (
            <div className="flex flex-col items-center justify-center h-64 text-gray-500 gap-4">
              <Film size={48} className="opacity-30" />
              <p className="text-base font-medium">
                {searchQuery ? `No results for "${searchQuery}"` : 'No titles available'}
              </p>
              <p className="text-sm text-gray-600">
                {!hasTmdbKey && activeTab !== 'shows' && activeTab !== 'anime'
                  ? 'Add a free TMDB API key for movie data'
                  : 'Try a different search or filter'}
              </p>
              {searchQuery && (
                <button onClick={clearSearch} className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white text-sm rounded-xl font-semibold transition-colors">
                  Clear Search
                </button>
              )}
            </div>
          )}

          {/* Trending section header */}
          {!isLoading && !isSearching && !searchQuery && activeTab === 'trending' && (
            <>
              {trendingMovies.length > 0 && (
                <div className="mb-4">
                  <h2 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
                    ðŸŽ¬ Trending Movies
                    {activeMood && <span className="text-xs font-normal text-violet-400">Â· {activeMood.emoji} {activeMood.label} picks</span>}
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 mb-6">
                    {trendingMovies.map(t => <TitleCard key={t.id} title={t} />)}
                  </div>
                </div>
              )}
              {trendingShows.length > 0 && (
                <div className="mb-4">
                  <h2 className="text-sm font-bold text-white mb-3">ðŸ“º Trending Shows</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 mb-6">
                    {trendingShows.map(t => <TitleCard key={t.id} title={t} />)}
                  </div>
                </div>
              )}
              {trendingAnime.length > 0 && (
                <div>
                  <h2 className="text-sm font-bold text-white mb-3">ðŸŽŒ Trending Anime</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {trendingAnime.map(t => <TitleCard key={t.id} title={t} />)}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Cinema tab â€” two sections */}
          {!isLoading && !isSearching && activeTab === 'cinema' && (nowPlaying.length > 0 || upcoming.length > 0) && (
            <>
              {nowPlaying.length > 0 && (
                <div className="mb-6">
                  <h2 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
                    <Clapperboard size={14} className="text-violet-400" />Now Playing in Cinemas
                    <span className="text-[10px] text-gray-500 font-normal">Â· Click title to book tickets</span>
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {nowPlaying.map(t => <TitleCard key={t.id} title={t} showCinemaActions />)}
                  </div>
                </div>
              )}
              {upcoming.length > 0 && (
                <div>
                  <h2 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
                    <Calendar size={14} className="text-violet-400" />Coming Soon
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {upcoming.map(t => <TitleCard key={t.id} title={t} showCinemaActions />)}
                  </div>
                </div>
              )}
            </>
          )}

          {/* All other tabs â€” flat grid */}
          {!isLoading && !isSearching && activeTab !== 'trending' && activeTab !== 'cinema' && activeTab !== 'schedule' && visibleTitles.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {visibleTitles.map(t => <TitleCard key={t.id} title={t} />)}
            </div>
          )}

          {/* Search results â€” sectioned */}
          {!isLoading && !isSearching && searchQuery && visibleTitles.length > 0 && (
            <div className="space-y-6">
              {searchResults.movies?.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-white mb-3">ðŸŽ¬ Movies ({searchResults.movies.length})</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {searchResults.movies.map(t => <TitleCard key={t.id} title={t} />)}
                  </div>
                </div>
              )}
              {searchResults.shows?.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-white mb-3">ðŸ“º Shows ({searchResults.shows.length})</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {searchResults.shows.map(t => <TitleCard key={t.id} title={t} />)}
                  </div>
                </div>
              )}
              {searchResults.anime?.length > 0 && (
                <div>
                  <h3 className="text-sm font-bold text-white mb-3">ðŸŽŒ Anime ({searchResults.anime.length})</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {searchResults.anime.map(t => <TitleCard key={t.id} title={t} />)}
                  </div>
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      {/* â”€â”€ Panels â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {activePanel === 'detail'    && <TitleDetailPanel />}
      {activePanel === 'watchlist' && <WatchlistPanel />}
      {activePanel === 'ai'        && <AIPanel />}
    </div>
  );
}

