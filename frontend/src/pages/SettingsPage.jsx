import React, { useEffect, useState } from 'react';
import { useAgentStore } from '../store/useAgentStore.js';
import { agentAPI } from '../api/agentAPI.js';
import { Download, RefreshCw, Check } from 'lucide-react';
import toast from 'react-hot-toast';

const RECOMMENDED_MODELS = [
  { name: 'llama3.2:latest', desc: 'Best general-purpose, 2GB', size: '2.0 GB' },
  { name: 'phi3:latest', desc: 'Fast & lightweight', size: '2.2 GB' },
  { name: 'llama3:latest', desc: 'Most capable for coding', size: '4.7 GB' },
  { name: 'codellama:latest', desc: 'Specialized for code', size: '3.8 GB' },
  { name: 'llava:latest', desc: 'Vision/image understanding', size: '4.5 GB' },
  { name: 'nomic-embed-text', desc: 'Embeddings for memory', size: '274 MB' },
];

const FREE_APIS = [
  { service: 'GNews', url: 'https://gnews.io', key: 'GNEWS_API_KEY', free: '100 req/day' },
  { service: 'Alpha Vantage', url: 'https://alphavantage.co', key: 'ALPHA_VANTAGE_API_KEY', free: '25 req/day' },
  { service: 'TMDB', url: 'https://themoviedb.org', key: 'TMDB_API_KEY', free: 'Unlimited' },
  { service: 'OMDb', url: 'https://omdbapi.com', key: 'OMDB_API_KEY', free: '1000 req/day' },
  { service: 'Google Books', url: 'https://console.cloud.google.com', key: 'GOOGLE_BOOKS_API_KEY', free: '1000 req/day' },
];

export function SettingsPage() {
  const { availableModels, checkOllama } = useAgentStore();
  const [pulling, setPulling] = useState('');

  useEffect(() => { checkOllama(); }, []);

  const pullModel = async (model) => {
    setPulling(model);
    try {
      await agentAPI.pullModel(model);
      toast.success(`Pulling ${model}... Check Ollama terminal for progress.`);
    } catch (err) {
      toast.error('Pull failed: ' + err.message);
    } finally {
      setPulling('');
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-8">
      <h1 className="text-2xl font-bold text-white">Settings</h1>

      {/* Ollama Models */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">Ollama Models</h2>
          <button onClick={checkOllama} className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition-colors">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
        <div className="space-y-2">
          {RECOMMENDED_MODELS.map(m => {
            const installed = availableModels.includes(m.name);
            return (
              <div key={m.name} className="flex items-center gap-4 p-4 bg-gray-900 border border-gray-800 rounded-xl">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm text-white">{m.name}</span>
                    {installed && <span className="text-xs bg-green-900/40 text-green-400 border border-green-700/30 px-1.5 py-0.5 rounded-full">Installed</span>}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">{m.desc} • {m.size}</p>
                </div>
                {!installed ? (
                  <button
                    onClick={() => pullModel(m.name)}
                    disabled={pulling === m.name}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs transition-colors disabled:opacity-60"
                  >
                    {pulling === m.name ? <RefreshCw size={12} className="animate-spin" /> : <Download size={12} />}
                    Pull
                  </button>
                ) : (
                  <Check size={16} className="text-green-400" />
                )}
              </div>
            );
          })}
        </div>
        <p className="text-xs text-gray-500 mt-3">
          Pull models by running <code className="bg-gray-800 px-1 rounded font-mono">ollama pull model-name</code> in your terminal.
        </p>
      </div>

      {/* Free APIs */}
      <div>
        <h2 className="text-lg font-semibold text-white mb-4">Free API Keys</h2>
        <p className="text-sm text-gray-400 mb-4">
          These APIs enhance your agents with real-time data. All are free tier — no credit card required. Add keys to your <code className="bg-gray-800 px-1 rounded font-mono text-xs">.env</code> file.
        </p>
        <div className="space-y-2">
          {FREE_APIS.map(api => (
            <div key={api.key} className="flex items-center gap-4 p-4 bg-gray-900 border border-gray-800 rounded-xl">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm text-white">{api.service}</span>
                  <span className="text-xs bg-green-900/30 text-green-400 px-1.5 py-0.5 rounded-full border border-green-700/30">Free: {api.free}</span>
                </div>
                <p className="text-xs text-gray-500 font-mono mt-0.5">{api.key}</p>
              </div>
              <a href={api.url} target="_blank" rel="noopener noreferrer" className="text-xs text-indigo-400 hover:underline whitespace-nowrap">
                Get key →
              </a>
            </div>
          ))}
        </div>
      </div>

      {/* No-key APIs */}
      <div>
        <h2 className="text-lg font-semibold text-white mb-4">APIs That Need No Key</h2>
        <div className="grid grid-cols-2 gap-2">
          {['Open-Meteo (Weather)', 'CoinGecko (Crypto)', 'REST Countries', 'Open Food Facts', 'Wikipedia', 'Hacker News', 'Reddit (public)', 'Jikan / MyAnimeList', 'Open Library'].map(api => (
            <div key={api} className="flex items-center gap-2 px-3 py-2 bg-gray-900 border border-gray-800 rounded-lg text-xs text-gray-300">
              <Check size={12} className="text-green-400 flex-shrink-0" /> {api}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
