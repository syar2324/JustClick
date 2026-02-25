import React from 'react';
import { useAgentStore } from '../store/useAgentStore.js';
import { AgentCard } from '../components/dashboard/AgentCard.jsx';
import { Link } from 'react-router-dom';
import { MessageSquare, Wifi, WifiOff, Bot } from 'lucide-react';

const CATEGORY_ORDER = ['UTILITY', 'RESEARCH', 'DEVELOPER', 'FINANCE', 'MEDIA', 'PRODUCTIVITY', 'SHOPPING', 'TRAVEL', 'HEALTH', 'COMMUNICATION'];

export function HomePage() {
  const { agents, ollamaStatus, availableModels } = useAgentStore();

  const byCategory = agents.reduce((acc, agent) => {
    const cat = agent.category || 'OTHER';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(agent);
    return acc;
  }, {});

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Hero */}
      <div className="mb-8 flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-indigo-600/20 flex items-center justify-center text-2xl">🤖</div>
            <h1 className="text-3xl font-bold text-white">AgentOS</h1>
          </div>
          <p className="text-gray-400 max-w-xl">
            Your AI-powered super-app — {agents.length} intelligent agents for search, finance, coding, weather, travel, health, and more. 100% local, 100% free.
          </p>
        </div>
        <Link
          to="/chat"
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-medium text-sm transition-colors"
        >
          <MessageSquare size={16} />
          Start Chatting
        </Link>
      </div>

      {/* Status bar */}
      <div className="flex flex-wrap gap-3 mb-8">
        <div className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm border ${
          ollamaStatus === 'online' ? 'bg-green-400/10 border-green-400/20 text-green-400' : 'bg-red-400/10 border-red-400/20 text-red-400'
        }`}>
          {ollamaStatus === 'online' ? <Wifi size={14} /> : <WifiOff size={14} />}
          Ollama {ollamaStatus}
          {ollamaStatus === 'online' && ` • ${availableModels.length} models`}
        </div>
        <div className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm border bg-indigo-400/10 border-indigo-400/20 text-indigo-400">
          <Bot size={14} />
          {agents.length} Agents Active
        </div>
        {ollamaStatus !== 'online' && (
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm border bg-yellow-400/10 border-yellow-400/20 text-yellow-400">
            Run <code className="font-mono bg-yellow-900/30 px-1 rounded">ollama serve</code> to start Ollama
          </div>
        )}
      </div>

      {/* Agent grid by category */}
      {CATEGORY_ORDER.filter(cat => byCategory[cat]?.length).map(category => (
        <div key={category} className="mb-8">
          <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <div className="w-1 h-5 bg-indigo-500 rounded-full" />
            {category.charAt(0) + category.slice(1).toLowerCase()} Agents
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {byCategory[category].map(agent => (
              <AgentCard key={agent.id} agent={agent} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
