import React from 'react';
import { Menu, Wifi, WifiOff, Sun, Moon } from 'lucide-react';
import { useAgentStore } from '../../store/useAgentStore.js';
import { useThemeStore } from '../../store/useThemeStore.js';
import { AgentIcon } from '../shared/AgentIcon.jsx';
import { clsx } from 'clsx';

export function TopBar({ onMenuToggle }) {
  const { ollamaStatus, agents, activeAgentId, getAgent } = useAgentStore();
  const { theme, toggleTheme } = useThemeStore();
  const activeAgent = getAgent(activeAgentId);

  return (
    <header className="h-14 flex items-center justify-between px-4 border-b border-gray-800 bg-gray-900/80 backdrop-blur-sm">
      <div className="flex items-center gap-3">
        <button onClick={onMenuToggle} className="text-gray-400 hover:text-white lg:hidden">
          <Menu size={20} />
        </button>
        {activeAgent && (
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md flex items-center justify-center" style={{ backgroundColor: activeAgent.color + '33', color: activeAgent.color }}>
              <AgentIcon iconName={activeAgent.icon} size={14} />
            </div>
            <span className="font-medium text-white text-sm">{activeAgent.name}</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        {/* Theme toggle */}
        <button
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
          className="w-8 h-8 rounded-lg bg-gray-800 border border-gray-700 text-gray-400 hover:text-white hover:border-gray-500 flex items-center justify-center transition-all duration-200"
        >
          {theme === 'dark'
            ? <Sun size={14} className="text-yellow-400" />
            : <Moon size={14} className="text-indigo-500" />}
        </button>

        {/* Ollama status */}
        <div className={clsx('flex items-center gap-1.5 text-xs px-2 py-1 rounded-full border', {
          'text-green-400 border-green-400/30 bg-green-400/10': ollamaStatus === 'online',
          'text-red-400 border-red-400/30 bg-red-400/10': ollamaStatus === 'offline',
          'text-yellow-400 border-yellow-400/30 bg-yellow-400/10': ollamaStatus === 'unknown',
        })}>
          {ollamaStatus === 'online' ? <Wifi size={10} /> : <WifiOff size={10} />}
          Ollama {ollamaStatus}
        </div>
      </div>
    </header>
  );
}
