import React from 'react';
import { getLucideIcon } from '../../utils/getLucideIcon.js';
import { CheckCircle } from 'lucide-react';

export function ListPanel({ data }) {
  if (!data?.items?.length) return null;

  return (
    <div className="mt-3 bg-gray-800 border border-gray-700 rounded-xl p-4">
      {data.title && (
        <h3 className="text-xs font-semibold text-gray-300 uppercase tracking-wider mb-3">{data.title}</h3>
      )}
      <div className="space-y-2">
        {data.items.map((item, i) => {
          const Icon = getLucideIcon(item.icon) || CheckCircle;
          return (
            <div key={i} className="flex items-start gap-2.5">
              <Icon size={14} className="text-indigo-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-gray-200">{item.text}</p>
                {item.subtext && <p className="text-xs text-gray-500 mt-0.5">{item.subtext}</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
