import React from 'react';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';
import { getLucideIcon } from '../../utils/getLucideIcon.js';
import { ExternalLink } from 'lucide-react';

export function ActionButtons({ data }) {
  if (!data?.actions?.length) return null;

  const handleAction = (action) => {
    if (action.type === 'url' && action.url) {
      window.open(action.url, '_blank', 'noopener,noreferrer');
    } else if (action.type === 'copy' && action.content) {
      navigator.clipboard.writeText(action.content).then(() => toast.success('Copied!'));
    }
  };

  return (
    <div className="mt-2">
      {data.title && <p className="text-xs text-gray-500 mb-2">{data.title}</p>}
      <div className="flex flex-wrap gap-2">
        {data.actions.map((action, i) => {
          const Icon = getLucideIcon(action.icon) || ExternalLink;
          const isPrimary = action.style === 'primary' || (!action.style && i === 0);
          return (
            <button
              key={i}
              onClick={() => handleAction(action)}
              className={clsx(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all hover:scale-105 active:scale-95',
                isPrimary
                  ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
                  : 'bg-gray-700 hover:bg-gray-600 text-gray-300 border border-gray-600'
              )}
            >
              <Icon size={11} />
              {action.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
