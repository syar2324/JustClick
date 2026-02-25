import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAgentStore } from '../../store/useAgentStore.js';
import { useChatStore } from '../../store/useChatStore.js';
import { AgentIcon } from '../shared/AgentIcon.jsx';
import { LayoutDashboard, MessageSquare, Store, CheckSquare, History, Settings, Trash2, Plus, ShoppingCart, Film } from 'lucide-react';
import { clsx } from 'clsx';

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/chat', icon: MessageSquare, label: 'Chat' },
  { path: '/shopping', icon: ShoppingCart, label: 'Snappr' },
  { path: '/ott', icon: Film, label: 'CineSync' },
  { path: '/marketplace', icon: Store, label: 'Agents' },
  { path: '/tasks', icon: CheckSquare, label: 'Tasks' },
  { path: '/history', icon: History, label: 'History' },
  { path: '/settings', icon: Settings, label: 'Settings' },
];

export function Sidebar({ open, onClose }) {
  const location = useLocation();
  const { agents, activeAgentId, setActiveAgent } = useAgentStore();
  const { sessions, activeSessionId, setActiveSession, createSession, deleteSession } = useChatStore();

  const sessionList = Object.values(sessions).sort((a, b) => b.createdAt - a.createdAt).slice(0, 10);

  return (
    <>
      {/* Overlay for mobile */}
      {open && <div className="fixed inset-0 z-20 bg-black/50 lg:hidden" onClick={onClose} />}

      <aside className={clsx(
        'fixed left-0 top-0 h-full z-30 flex flex-col transition-all duration-300',
        'bg-gray-900 border-r border-gray-800 w-64',
        open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      )}>
        {/* Logo */}
        <div className="flex items-center gap-3 p-4 border-b border-gray-800">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-lg">🤖</div>
          <span className="font-bold text-white text-lg">AgentOS</span>
        </div>

        {/* Nav */}
        <nav className="p-3 space-y-1">
          {navItems.map(({ path, icon: Icon, label }) => (
            <Link
              key={path}
              to={path}
              onClick={onClose}
              className={clsx(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                location.pathname === path
                  ? 'bg-indigo-600 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-gray-800'
              )}
            >
              <Icon size={16} />
              {label}
            </Link>
          ))}
        </nav>

        <div className="border-t border-gray-800 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-gray-500 font-medium uppercase tracking-wider">Recent Chats</span>
            <button
              onClick={() => { createSession(); }}
              className="text-gray-400 hover:text-white transition-colors"
              title="New Chat"
            >
              <Plus size={14} />
            </button>
          </div>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {sessionList.map(session => (
              <div
                key={session.id}
                className={clsx(
                  'group flex items-center gap-2 px-2 py-1.5 rounded text-xs cursor-pointer transition-colors',
                  activeSessionId === session.id ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                )}
              >
                <span className="flex-1 truncate" onClick={() => setActiveSession(session.id)}>
                  {session.title || 'New Chat'}
                </span>
                <button
                  onClick={(e) => { e.stopPropagation(); deleteSession(session.id); }}
                  className="hidden group-hover:block text-gray-500 hover:text-red-400"
                >
                  <Trash2 size={10} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Agent Quick List */}
        <div className="flex-1 overflow-y-auto border-t border-gray-800 p-3">
          <span className="text-xs text-gray-500 font-medium uppercase tracking-wider">Agents</span>
          <div className="mt-2 space-y-0.5">
            {agents.map(agent => {
              const AGENT_ROUTES = { 'social-agent': '/social', 'shopping-agent': '/shopping', 'ott-agent': '/ott' };
              const agentTo = AGENT_ROUTES[agent.id] ?? `/chat?agent=${agent.id}`;
              return (
              <Link
                key={agent.id}
                to={agentTo}
                onClick={onClose}
                className={clsx(
                  'flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors',
                  activeAgentId === agent.id ? 'bg-gray-700 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                )}
              >
                <div className="w-4 h-4 rounded flex items-center justify-center" style={{ backgroundColor: agent.color + '33', color: agent.color }}>
                  <AgentIcon iconName={agent.icon} size={10} />
                </div>
                <span className="truncate">{agent.name}</span>
              </Link>
              );
            })}
          </div>
        </div>
      </aside>
    </>
  );
}
