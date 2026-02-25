import React, { useEffect, useState } from 'react';
import { agentAPI } from '../api/agentAPI.js';
import { useChatStore } from '../store/useChatStore.js';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, Trash2, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';

export function HistoryPage() {
  const [sessions, setSessions] = useState([]);
  const { deleteSession } = useChatStore();
  const navigate = useNavigate();

  const load = async () => {
    try { setSessions(await agentAPI.listSessions()); }
    catch {}
  };

  useEffect(() => { load(); }, []);

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    await deleteSession(id);
    await load();
    toast.success('Conversation deleted');
  };

  const openSession = async (session) => {
    const { loadSession } = useChatStore.getState();
    await loadSession(session.id);
    navigate('/chat');
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-6">Conversation History</h1>

      {sessions.length === 0 ? (
        <div className="text-center py-16">
          <MessageSquare size={40} className="text-gray-600 mx-auto mb-3" />
          <p className="text-gray-400">No conversations yet. Start chatting!</p>
        </div>
      ) : (
        <div className="space-y-2">
          {sessions.map(session => (
            <div
              key={session.id}
              onClick={() => openSession(session)}
              className="group flex items-center gap-4 p-4 bg-gray-900 border border-gray-800 rounded-xl cursor-pointer hover:border-gray-600 transition-colors"
            >
              <div className="w-10 h-10 rounded-lg bg-indigo-600/20 flex items-center justify-center flex-shrink-0">
                <MessageSquare size={16} className="text-indigo-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-white text-sm truncate">{session.title || 'New Chat'}</p>
                <div className="flex items-center gap-1 text-xs text-gray-500 mt-0.5">
                  <Clock size={10} />
                  {formatDistanceToNow(new Date(session.updated_at || Date.now()), { addSuffix: true })}
                </div>
              </div>
              <button
                onClick={e => handleDelete(session.id, e)}
                className="hidden group-hover:flex text-gray-600 hover:text-red-400 transition-colors"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
