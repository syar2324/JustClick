import React from 'react';
import { ResultCardGrid } from './ResultCardGrid.jsx';
import { MapEmbed } from './MapEmbed.jsx';
import { InlineForm } from './InlineForm.jsx';
import { ActionButtons } from './ActionButtons.jsx';
import { InfoPanel } from './InfoPanel.jsx';
import { ListPanel } from './ListPanel.jsx';
import { QuizCard } from './QuizCard.jsx';

export function UIRenderer({ payload }) {
  if (!payload) return null;
  const { type, data } = payload;

  // Handle compound payloads (array of UI elements, e.g. cards + map)
  if (type === 'compound' && Array.isArray(data)) {
    return (
      <div className="space-y-0">
        {data.map((item, i) => (
          <UIRenderer key={i} payload={item} />
        ))}
      </div>
    );
  }

  switch (type) {
    case 'cards':
      return <ResultCardGrid data={data} />;
    case 'map':
      return <MapEmbed data={data} />;
    case 'form':
      return <InlineForm data={data} />;
    case 'actions':
      return <ActionButtons data={data} />;
    case 'info':
      return <InfoPanel data={data} />;
    case 'list':
      return <ListPanel data={data} />;
    case 'quiz':
      return <QuizCard data={data} />;
    default:
      return null;
  }
}
