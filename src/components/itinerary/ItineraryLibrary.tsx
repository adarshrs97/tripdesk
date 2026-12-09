import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Copy as CopyIcon, Trash2, Star, FolderOpen } from 'lucide-react';
import { useSuppliers } from '../../context/SupplierContext';
import { useAuth } from '../../context/AuthContext';
import { ItineraryService } from '../../services/itineraryService';
import type { Itinerary } from '../../engine/itinerary/types';
import { GuideBox } from './GuideBox';
import { canDelete, filterLibrary } from './libraryLogic';

interface Props {
  onNew: () => void;
  onOpen: (it: Itinerary) => void;
}

const STATUS_STYLE: Record<Itinerary['status'], string> = {
  draft: 'bg-gray-100 text-gray-700',
  ready: 'bg-emerald-100 text-emerald-800',
  sent: 'bg-blue-100 text-blue-800',
};

export const ItineraryLibrary: React.FC<Props> = ({ onNew, onOpen }) => {
  const { activeSupplier } = useSuppliers();
  const { currentUser } = useAuth();
  const [all, setAll] = useState<Itinerary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<'' | Itinerary['status']>('');
  const [templatesOnly, setTemplatesOnly] = useState(false);
  const [linked, setLinked] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    ItineraryService.list()
      .then((l) => alive && setAll(l))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  const mine = useMemo(() => all.filter((i) => i.supplierId === activeSupplier.id), [all, activeSupplier.id]);
  const shown = useMemo(
    () => filterLibrary(mine, { query, status: status || undefined, templatesOnly, linked }),
    [mine, query, status, templatesOnly, linked],
  );

  const act = async (id: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(id);
    setError(null);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };
  const replace = (it: Itinerary) => setAll((l) => l.map((x) => (x.id === it.id ? it : x)));

  const duplicate = (it: Itinerary) => act(it.id, async () => onOpen(await ItineraryService.duplicate(it.id)));
  const toggleTemplate = (it: Itinerary) => act(it.id, async () => {
    // Save from the latest database copy so a stale list cannot overwrite newer edits.
    const latest = await ItineraryService.get(it.id);
    if (!latest) {
      setAll((l) => l.filter((x) => x.id !== it.id));
      throw new Error('This itinerary no longer exists.');
    }
    replace(await ItineraryService.save({ ...latest, isTemplate: !latest.isTemplate }, { recordHistory: false }));
  });
  const remove = (it: Itinerary) => {
    if (!window.confirm(`Delete itinerary ${it.number} "${it.title}"? This cannot be undone.`)) return;
    return act(it.id, async () => {
      await ItineraryService.remove(it.id);
      setAll((l) => l.filter((x) => x.id !== it.id));
    });
  };

  const btn = 'px-2.5 py-1 rounded-lg border border-line bg-white text-ink text-xs font-semibold inline-flex items-center gap-1 hover:border-brand disabled:opacity-40';

  return (
    <div className="space-y-4">
      <GuideBox step={1} title="Your itineraries"
        todo={<>Press <b>New itinerary</b> to write one with Claude, or <b>Open</b> a saved one to edit, print or send it. Use <b>Duplicate</b> to start from an earlier itinerary.</>}
        next="Opening or creating an itinerary takes you to the editor." />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[12rem]">
          <Search className="w-4 h-4 text-ink-soft absolute left-2.5 top-2.5" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, number, place or tag"
            className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-line bg-white" aria-label="Search itineraries" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as '' | Itinerary['status'])}
          className="px-2 py-2 text-sm rounded-lg border border-line bg-white" aria-label="Status">
          <option value="">Any status</option>
          <option value="draft">Draft</option>
          <option value="ready">Ready</option>
          <option value="sent">Sent</option>
        </select>
        <label className="text-xs text-ink flex items-center gap-1"><input type="checkbox" checked={templatesOnly} onChange={(e) => setTemplatesOnly(e.target.checked)} /> Templates</label>
        <label className="text-xs text-ink flex items-center gap-1"><input type="checkbox" checked={linked} onChange={(e) => setLinked(e.target.checked)} /> Linked to a quote</label>
        <button type="button" onClick={onNew} className="px-4 py-2 text-sm font-semibold rounded-lg bg-brand text-white inline-flex items-center gap-1">
          <Plus className="w-4 h-4" /> New itinerary
        </button>
      </div>
      {error && <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</div>}
      {loading && <div className="text-sm text-ink-soft">Loading…</div>}
      {!loading && shown.length === 0 && (
        <div className="rounded-xl border border-line bg-white p-6 text-sm text-ink-soft text-center">
          {mine.length === 0 ? 'No itineraries for this company yet. Press New itinerary to make the first one.' : 'Nothing matches your search.'}
        </div>
      )}
      <div className="space-y-2">
        {shown.map((it) => (
          <div key={it.id} className="rounded-xl border border-line bg-white p-3 flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[12rem]">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-ink-soft">{it.number}</span>
                <span className="font-bold text-ink text-sm truncate">{it.title || 'Untitled'}</span>
                {it.isTemplate && <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">Template</span>}
                <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${STATUS_STYLE[it.status]}`}>{it.status}</span>
              </div>
              <div className="text-xs text-ink-soft mt-0.5">
                {it.content ? `${it.content.days.length} days` : 'No content yet'}
                {it.tags.length > 0 && ` · ${it.tags.join(', ')}`}
                {it.quoteId && ' · linked to a quote'}
                {` · updated ${it.updatedAt.slice(0, 10)}`}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" disabled={!!busy} onClick={() => onOpen(it)} className={btn}><FolderOpen className="w-3.5 h-3.5" /> Open</button>
              <button type="button" disabled={!!busy} onClick={() => duplicate(it)} className={btn}><CopyIcon className="w-3.5 h-3.5" /> Duplicate</button>
              <button type="button" disabled={!!busy} onClick={() => toggleTemplate(it)} className={btn}><Star className="w-3.5 h-3.5" /> {it.isTemplate ? 'Unmark template' : 'Mark as template'}</button>
              {canDelete(currentUser?.role) && (
                <button type="button" disabled={!!busy} onClick={() => remove(it)} className={`${btn} text-red-700`}><Trash2 className="w-3.5 h-3.5" /> Delete</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
