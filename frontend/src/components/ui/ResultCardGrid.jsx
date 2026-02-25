import React from 'react';
import { ResultCard } from './ResultCard.jsx';

export function ResultCardGrid({ data }) {
  if (!data?.cards?.length) return null;

  return (
    <div className="mt-3">
      {data.title && (
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">{data.title}</p>
      )}
      {data.layout === 'list' ? (
        <div className="flex flex-col gap-2">
          {data.cards.map(card => (
            <ResultCard key={card.id} card={card} compact={true} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {data.cards.map(card => (
            <ResultCard key={card.id} card={card} compact={false} />
          ))}
        </div>
      )}
    </div>
  );
}
