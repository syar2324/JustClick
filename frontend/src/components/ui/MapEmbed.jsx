import React from 'react';
import { MapPin, Navigation, ExternalLink } from 'lucide-react';

export function MapEmbed({ data }) {
  if (!data) return null;
  const { center, zoom = 13, markers = [], height = 300 } = data;

  // Use first marker or center for the main embed
  const primary = markers[0];
  const lat = primary?.lat || center?.lat || 20.5937;
  const lng = primary?.lng || center?.lng || 78.9629;
  const delta = Math.max(0.005, 0.02 * (16 - zoom));

  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;

  return (
    <div className="mt-3">
      {/* Map iframe */}
      <div className="rounded-xl overflow-hidden border border-gray-700 shadow-lg">
        <iframe
          src={src}
          width="100%"
          height={height}
          style={{ border: 'none', display: 'block' }}
          loading="lazy"
          title="Location Map"
        />
      </div>

      {/* Marker list — all locations as clickable rows */}
      {markers.length > 0 && (
        <div className="mt-2 bg-gray-800/60 border border-gray-700 rounded-xl overflow-hidden">
          {markers.map((m, i) => (
            <div
              key={m.id || i}
              className="flex items-center gap-3 px-3 py-2.5 hover:bg-gray-700/50 transition-colors border-b border-gray-700/50 last:border-0"
            >
              <div className="flex-shrink-0 w-5 h-5 rounded-full bg-red-500/20 border border-red-500/40 flex items-center justify-center">
                <MapPin size={10} className="text-red-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-gray-200 truncate">{m.title}</p>
                {m.description && (
                  <p className="text-[10px] text-gray-500 truncate">{m.description}</p>
                )}
              </div>
              <div className="flex gap-1.5 flex-shrink-0">
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-2 py-1 bg-indigo-600/80 hover:bg-indigo-600 text-white text-[10px] rounded-md transition-colors"
                >
                  <Navigation size={9} />
                  Directions
                </a>
                <a
                  href={`https://www.openstreetmap.org/?mlat=${m.lat}&mlon=${m.lng}&zoom=16`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-2 py-1 bg-gray-700 hover:bg-gray-600 text-gray-300 text-[10px] rounded-md transition-colors border border-gray-600"
                >
                  <ExternalLink size={9} />
                  Maps
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
