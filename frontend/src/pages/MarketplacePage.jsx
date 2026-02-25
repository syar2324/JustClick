import React, { useState } from 'react';
import { useAgentStore } from '../store/useAgentStore.js';
import { AgentCard } from '../components/dashboard/AgentCard.jsx';
import { Search } from 'lucide-react';

const CATEGORIES = ['ALL', 'UTILITY', 'RESEARCH', 'DEVELOPER', 'FINANCE', 'MEDIA', 'PRODUCTIVITY', 'SHOPPING', 'TRAVEL', 'HEALTH', 'COMMUNICATION'];

export function MarketplacePage() {
  const { agents } = useAgentStore();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');

  const filtered = agents.filter(a => {
    const matchSearch = !search || a.name.toLowerCase().includes(search.toLowerCase()) || a.description.toLowerCase().includes(search.toLowerCase());
    const matchCat = category === 'ALL' || a.category === category;
    return matchSearch && matchCat;
  });

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-1">Agent Marketplace</h1>
        <p className="text-gray-400 text-sm">{agents.length} specialized AI agents — all free, all local</p>
      </div>

      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-48 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search agents..."
            className="w-full pl-9 pr-4 py-2 bg-gray-800 border border-gray-700 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                category === cat ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filtered.map(agent => <AgentCard key={agent.id} agent={agent} />)}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16 text-gray-500">
          No agents found for "{search}"
        </div>
      )}
    </div>
  );
}
