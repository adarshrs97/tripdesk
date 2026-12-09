import React, { useEffect, useState } from 'react';
import { Map as MapIcon } from 'lucide-react';
import { ItineraryService } from '../../services/itineraryService';
import type { Itinerary } from '../../engine/itinerary/types';

/** Small box on a saved quote: itineraries already linked to it, and a shortcut to make one. */
export const QuoteItinerariesBox: React.FC<{ quoteId: string }> = ({ quoteId }) => {
  const [list, setList] = useState<Itinerary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setError(null);
    ItineraryService.listForQuote(quoteId)
      .then((l) => alive && setList(l))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => { alive = false; };
  }, [quoteId]);

  return (
    <div className="print:hidden rounded-lg border border-line bg-paper p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="font-bold text-ink flex items-center gap-1.5"><MapIcon className="w-4 h-4 text-brand" /> Itineraries</div>
        <button type="button" onClick={() => { window.location.hash = `itineraries?quote=${quoteId}`; }}
          className="px-2.5 py-1 rounded-lg bg-brand text-white font-semibold">Create itinerary from this quote</button>
      </div>
      {error && <div className="text-red-700">{error}</div>}
      {!error && list.length === 0 && <div className="text-ink-soft">No itinerary is linked to this quote yet.</div>}
      {list.map((it) => (
        <div key={it.id} className="flex items-center gap-2">
          <span className="font-mono text-ink-soft">{it.number}</span>
          <span className="flex-1 truncate text-ink">{it.title}</span>
          <span className="capitalize text-ink-soft">{it.status}</span>
          <button type="button" onClick={() => { window.location.hash = `itineraries?open=${it.id}`; }}
            className="px-2 py-0.5 rounded border border-line bg-white font-semibold hover:border-brand">Open</button>
        </div>
      ))}
    </div>
  );
};
