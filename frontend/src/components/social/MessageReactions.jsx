import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { clsx } from 'clsx';

const QUICK_EMOJIS = ['❤️', '😂', '👍', '😮', '😢', '🔥'];

export function MessageReactions({ reactions = {}, myUsername, onReact }) {
  const [showQuick, setShowQuick] = useState(false);

  const entries = Object.entries(reactions).filter(([, users]) => users.length > 0);
  if (entries.length === 0 && !showQuick) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1 mt-1">
      {entries.map(([emoji, users]) => {
        const isMine = users.includes(myUsername);
        return (
          <button
            key={emoji}
            onClick={() => onReact(emoji)}
            title={users.join(', ')}
            className={clsx(
              'flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-xs border transition-all',
              isMine
                ? 'bg-indigo-600/30 border-indigo-500/60 text-white'
                : 'bg-gray-800 border-gray-700 text-gray-300 hover:border-gray-500'
            )}
          >
            <span>{emoji}</span>
            <span className="text-[10px] font-medium">{users.length}</span>
          </button>
        );
      })}

      {/* Add reaction button */}
      <div className="relative">
        <button
          onClick={() => setShowQuick(p => !p)}
          className="w-6 h-5 rounded-full bg-gray-800 border border-gray-700 text-gray-500 hover:text-white hover:border-gray-500 flex items-center justify-center transition-colors"
        >
          <Plus size={10} />
        </button>
        {showQuick && (
          <div className="absolute bottom-full mb-1 left-0 z-50 flex gap-1 bg-gray-800 border border-gray-700 rounded-xl px-2 py-1.5 shadow-xl">
            {QUICK_EMOJIS.map((e) => (
              <button
                key={e}
                onClick={() => { onReact(e); setShowQuick(false); }}
                className="text-base hover:scale-125 transition-transform"
              >
                {e}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
