import React from 'react';
import { clsx } from 'clsx';
import { getLucideIcon } from '../../utils/getLucideIcon.js';
import { ActionButtons } from './ActionButtons.jsx';

export function InfoPanel({ data }) {
  if (!data) return null;
  const Icon = getLucideIcon(data.icon);

  return (
    <div className="mt-3 rounded-xl overflow-hidden border border-gray-700 bg-gray-800/80 backdrop-blur-sm">
      {/* Header with accent border */}
      <div
        className="px-4 py-3 flex items-center gap-2 border-b border-gray-700"
        style={{ borderLeftWidth: 3, borderLeftColor: data.accentColor || '#6366f1' }}
      >
        {Icon && <Icon size={15} style={{ color: data.accentColor || '#6366f1' }} />}
        <h3 className="text-sm font-bold text-white">{data.title}</h3>
      </div>

      {/* Key-value grid */}
      {data.items?.length > 0 && (
        <div className="px-4 py-3 grid grid-cols-2 gap-x-6 gap-y-3">
          {data.items.map((item, i) => (
            <div key={i}>
              <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">{item.label}</p>
              <p className={clsx(
                'text-sm font-semibold',
                item.highlight ? 'text-white' : 'text-gray-300',
                item.positive === true && 'text-green-400',
                item.positive === false && 'text-red-400',
              )}>
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Action buttons */}
      {data.actions?.length > 0 && (
        <div className="px-4 pb-3">
          <ActionButtons data={{ actions: data.actions }} />
        </div>
      )}
    </div>
  );
}
