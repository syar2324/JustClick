import React, { useState } from 'react';
import { clsx } from 'clsx';
import toast from 'react-hot-toast';
import { Star, ExternalLink, Copy, MapPin } from 'lucide-react';
import { getLucideIcon } from '../../utils/getLucideIcon.js';

function StarRating({ rating, count }) {
  if (!rating) return null;
  const stars = Math.round(rating * 2) / 2;
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map(i => (
        <Star
          key={i}
          size={10}
          className={i <= stars ? 'text-yellow-400 fill-yellow-400' : 'text-gray-600'}
        />
      ))}
      <span className="text-[10px] text-gray-500 ml-0.5">
        {rating.toFixed(1)}{count ? ` (${count.toLocaleString()})` : ''}
      </span>
    </div>
  );
}

export function ResultCard({ card, compact = false }) {
  const [imgErr, setImgErr] = useState(false);

  const handleAction = (action) => {
    if (action.type === 'url' && action.url) {
      window.open(action.url, '_blank', 'noopener,noreferrer');
    } else if (action.type === 'copy' && action.content) {
      navigator.clipboard.writeText(action.content).then(() => toast.success('Copied!'));
    }
  };

  if (compact) {
    // Horizontal compact layout for list mode
    return (
      <div className="flex gap-3 bg-gray-800 border border-gray-700 rounded-xl p-3 hover:border-gray-600 transition-colors">
        {card.image && !imgErr && (
          <img
            src={card.image}
            alt={card.title}
            onError={() => setImgErr(true)}
            className="w-16 h-16 rounded-lg object-cover flex-shrink-0"
          />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{card.title}</p>
              {card.subtitle && <p className="text-xs text-gray-400 truncate">{card.subtitle}</p>}
            </div>
            {card.badge && (
              <span className={clsx(
                'text-[10px] font-bold px-1.5 py-0.5 rounded flex-shrink-0',
                card.badgeColor === 'green' && 'bg-green-900/50 text-green-400 border border-green-700',
                card.badgeColor === 'red' && 'bg-red-900/50 text-red-400 border border-red-700',
                card.badgeColor === 'yellow' && 'bg-yellow-900/50 text-yellow-400 border border-yellow-700',
                card.badgeColor === 'blue' && 'bg-blue-900/50 text-blue-400 border border-blue-700',
                !card.badgeColor && 'bg-gray-700 text-gray-300',
              )}>
                {card.badge}
              </span>
            )}
          </div>
          {card.description && (
            <p className="text-[11px] text-gray-500 mt-1 line-clamp-2">{card.description}</p>
          )}
          <div className="flex items-center gap-3 mt-1.5">
            <StarRating rating={card.rating} count={card.ratingCount} />
            {card.price && <span className="text-xs font-semibold text-indigo-400">{card.price}</span>}
          </div>
          {card.metadata?.length > 0 && (
            <div className="flex gap-3 mt-1">
              {card.metadata.slice(0, 2).map((m, i) => (
                <span key={i} className="text-[10px] text-gray-500">
                  <span className="text-gray-600">{m.label}: </span>{m.value}
                </span>
              ))}
            </div>
          )}
          {card.actions?.length > 0 && (
            <div className="flex gap-1.5 mt-2 flex-wrap">
              {card.actions.map((action, i) => {
                const Icon = getLucideIcon(action.icon) || ExternalLink;
                return (
                  <button
                    key={i}
                    onClick={() => handleAction(action)}
                    className={clsx(
                      'flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-all hover:scale-105 active:scale-95',
                      action.primary || action.style === 'primary'
                        ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                        : 'bg-gray-700 hover:bg-gray-600 text-gray-300 border border-gray-600'
                    )}
                  >
                    <Icon size={9} />
                    {action.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Grid card layout
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-hidden hover:border-gray-600 transition-colors flex flex-col">
      {/* Image */}
      {card.image && !imgErr ? (
        <div className="relative">
          <img
            src={card.image}
            alt={card.title}
            onError={() => setImgErr(true)}
            className="w-full h-36 object-cover"
          />
          {card.badge && (
            <span className={clsx(
              'absolute top-2 right-2 text-[10px] font-bold px-1.5 py-0.5 rounded',
              card.badgeColor === 'green' && 'bg-green-700 text-white',
              card.badgeColor === 'red' && 'bg-red-700 text-white',
              card.badgeColor === 'yellow' && 'bg-yellow-600 text-white',
              !['green', 'red', 'yellow'].includes(card.badgeColor) && 'bg-gray-700 text-gray-200',
            )}>
              {card.badge}
            </span>
          )}
        </div>
      ) : card.badge && (
        <div className="px-3 pt-3">
          <span className={clsx(
            'text-[10px] font-bold px-1.5 py-0.5 rounded',
            card.badgeColor === 'green' && 'bg-green-900/50 text-green-400 border border-green-700',
            card.badgeColor === 'red' && 'bg-red-900/50 text-red-400 border border-red-700',
            !['green', 'red', 'yellow'].includes(card.badgeColor) && 'bg-gray-700 text-gray-300',
          )}>
            {card.badge}
          </span>
        </div>
      )}

      {/* Body */}
      <div className="p-3 flex flex-col flex-1">
        <p className="text-sm font-semibold text-white leading-tight">{card.title}</p>
        {card.subtitle && <p className="text-xs text-gray-400 mt-0.5">{card.subtitle}</p>}
        {card.description && (
          <p className="text-[11px] text-gray-500 mt-1.5 line-clamp-3 leading-relaxed">{card.description}</p>
        )}

        <div className="flex items-center gap-2 mt-2">
          <StarRating rating={card.rating} count={card.ratingCount} />
          {card.price && <span className="text-xs font-bold text-indigo-400 ml-auto">{card.price}</span>}
        </div>

        {card.tags?.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {card.tags.slice(0, 4).map((tag, i) => (
              <span key={i} className="text-[10px] px-1.5 py-0.5 bg-gray-700 text-gray-400 rounded-full">{tag}</span>
            ))}
          </div>
        )}

        {card.metadata?.length > 0 && (
          <div className="mt-2 space-y-0.5">
            {card.metadata.map((m, i) => (
              <div key={i} className="flex items-center gap-1 text-[10px] text-gray-500">
                <MapPin size={8} className="text-gray-600" />
                <span className="text-gray-600">{m.label}:</span>
                <span>{m.value}</span>
              </div>
            ))}
          </div>
        )}

        {/* Actions pinned to bottom */}
        {card.actions?.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-auto pt-3">
            {card.actions.map((action, i) => {
              const Icon = getLucideIcon(action.icon) || ExternalLink;
              return (
                <button
                  key={i}
                  onClick={() => handleAction(action)}
                  className={clsx(
                    'flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all hover:scale-105 active:scale-95',
                    action.primary || action.style === 'primary'
                      ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      : 'bg-gray-700 hover:bg-gray-600 text-gray-300 border border-gray-600'
                  )}
                >
                  <Icon size={10} />
                  {action.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
