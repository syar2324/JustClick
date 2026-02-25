import React from 'react';
import { Link } from 'react-router-dom';
import { AgentIcon } from '../shared/AgentIcon.jsx';
import { ArrowRight, Zap } from 'lucide-react';

export function AgentCard({ agent }) {
  const DEDICATED_ROUTES = { 'social-agent': '/social', 'shopping-agent': '/shopping', 'ott-agent': '/ott' };
  const to = DEDICATED_ROUTES[agent.id] ?? `/chat?agent=${agent.id}`;
  return (
    <Link
      to={to}
      className="group relative flex flex-col gap-3 p-5 rounded-2xl bg-gray-900 border border-gray-800 hover:border-gray-600 transition-all duration-200 hover:-translate-y-0.5"
    >
      {/* Glow effect */}
      <div
        className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ boxShadow: `0 0 30px ${agent.color}15` }}
      />

      <div className="flex items-start justify-between">
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center"
          style={{ backgroundColor: agent.color + '20', color: agent.color }}
        >
          <AgentIcon iconName={agent.icon} size={22} />
        </div>
        <ArrowRight size={16} className="text-gray-600 group-hover:text-gray-400 group-hover:translate-x-0.5 transition-all mt-1" />
      </div>

      <div>
        <h3 className="font-semibold text-white text-sm">{agent.name}</h3>
        <p className="text-gray-400 text-xs mt-1 leading-relaxed line-clamp-2">{agent.description}</p>
      </div>

      <div className="flex flex-wrap gap-1">
        {agent.examples?.slice(0, 2).map((ex, i) => (
          <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-gray-800 text-gray-500 truncate max-w-[140px]">
            {ex}
          </span>
        ))}
      </div>

      <div className="flex items-center justify-between text-xs text-gray-600">
        <span className="flex items-center gap-1">
          <Zap size={10} style={{ color: agent.color }} />
          {agent.category}
        </span>
        <span className="font-mono bg-gray-800 px-1.5 py-0.5 rounded text-gray-500">
          {agent.model?.split(':')[0]}
        </span>
      </div>
    </Link>
  );
}
