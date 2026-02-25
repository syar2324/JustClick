import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X, Loader2 } from 'lucide-react';

const TENOR_KEY = 'LIVDSRZULELA'; // Tenor public dev key
const TRENDING_URL = `https://g.tenor.com/v1/trending?key=${TENOR_KEY}&limit=24&media_filter=minimal`;
const SEARCH_URL = (q) => `https://g.tenor.com/v1/search?q=${encodeURIComponent(q)}&key=${TENOR_KEY}&limit=24&media_filter=minimal`;

export function GifPicker({ onSelect, onClose }) {
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState([]);
  const [loading, setLoading] = useState(true);
  const ref = useRef(null);
  const timerRef = useRef(null);

  const fetchGifs = useCallback(async (q) => {
    setLoading(true);
    try {
      const url = q.trim() ? SEARCH_URL(q) : TRENDING_URL;
      const res = await fetch(url);
      const data = await res.json();
      setGifs(data.results || []);
    } catch {
      setGifs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchGifs(''); }, []);

  useEffect(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => fetchGifs(query), 400);
  }, [query]);

  // Close on outside click
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onClose]);

  const handleSelect = (gif) => {
    const url = gif.media?.[0]?.gif?.url || gif.media?.[0]?.tinygif?.url;
    if (url) { onSelect(url); onClose(); }
  };

  return (
    <div
      ref={ref}
      className="absolute bottom-full mb-2 left-0 z-50 w-80 bg-gray-900 border border-gray-700 rounded-xl shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center gap-2 p-3 border-b border-gray-800">
        <Search size={14} className="text-gray-500" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search GIFs..."
          className="flex-1 bg-transparent text-sm text-white placeholder-gray-500 focus:outline-none"
        />
        <button onClick={onClose} className="text-gray-500 hover:text-white">
          <X size={14} />
        </button>
      </div>

      {/* Grid */}
      <div className="h-64 overflow-y-auto p-2">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 size={20} className="text-indigo-400 animate-spin" />
          </div>
        ) : gifs.length === 0 ? (
          <div className="text-center text-gray-600 text-sm py-10">No GIFs found</div>
        ) : (
          <div className="grid grid-cols-3 gap-1">
            {gifs.map((gif) => {
              const url = gif.media?.[0]?.nanogif?.url || gif.media?.[0]?.tinygif?.url;
              if (!url) return null;
              return (
                <button
                  key={gif.id}
                  onClick={() => handleSelect(gif)}
                  className="aspect-square rounded-lg overflow-hidden hover:ring-2 hover:ring-indigo-500 transition-all"
                >
                  <img src={url} alt={gif.title} className="w-full h-full object-cover" loading="lazy" />
                </button>
              );
            })}
          </div>
        )}
      </div>
      <p className="text-center text-gray-700 text-[10px] py-1">Powered by Tenor</p>
    </div>
  );
}
