import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Undo2 } from 'lucide-react';
import { useSuppliers } from '../../context/SupplierContext';
import { Itinerary, ItineraryContent } from '../../engine/itinerary/types';
import { ItineraryService } from '../../services/itineraryService';
import { ItineraryPreview } from './ItineraryPreview';
import { EditWithAiDialog } from './EditWithAiDialog';
import { ShareBar } from './ShareBar';
import { EditScope, brandFrom, undoView } from './editorLogic';

interface Props {
  itinerary: Itinerary;
  /** Always receives the latest saved copy; save again only from this copy. */
  onChange: (it: Itinerary) => void;
  /** Read-only preview (share step). */
  readOnly?: boolean;
  /** Told whether there are unsaved edits. */
  onDirtyChange?: (dirty: boolean) => void;
}

export const ItineraryEditor: React.FC<Props> = ({ itinerary, onChange, readOnly, onDirtyChange }) => {
  const { suppliers, activeSupplier } = useSuppliers();
  const supplier = suppliers.find((s) => s.id === itinerary.supplierId) ?? activeSupplier;
  const brand = useMemo(() => brandFrom(supplier), [supplier]);
  const [draft, setDraft] = useState<ItineraryContent | null>(null);
  const [aiScope, setAiScope] = useState<EditScope | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  useEffect(() => { onDirtyChange?.(!!draft); }, [draft, onDirtyChange]);

  const content = draft ?? itinerary.content;
  if (!content) return <div className="text-sm text-ink-soft">This itinerary has no content yet.</div>;

  const run = async (fn: () => Promise<Itinerary>, after?: () => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      onChange(await fn());
      setDraft(null);
      after?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };
  const persist = (c: ItineraryContent, extra: Partial<Itinerary> = {}, after?: () => void) =>
    run(() => ItineraryService.save({ ...itinerary, ...extra, content: c, title: c.title || itinerary.title }, { recordHistory: true }), after);

  return (
    <div className="space-y-4">
      <ShareBar itinerary={itinerary} content={content} brand={brand} dirty={!!draft} saving={saving}
        onSave={() => draft && persist(draft)}
        onMarkSent={() => persist(content, { status: 'sent' })}
        onUpdated={onChange} />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        {draft && <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold">Unsaved changes — press Save changes</span>}
        {!readOnly && <span className="text-ink-soft">Tip: click any text to change it. Use ✨ buttons to let Claude rewrite a part.</span>}
        <span className="flex-1" />
        {undoView(itinerary) && (
          <button type="button" disabled={saving} onClick={() => { if (draft && !window.confirm('You have unsaved changes. Undo will throw them away and go back to the last saved version. Continue?')) return; run(() => ItineraryService.undo(itinerary.id)); }}
            className="px-3 py-1.5 rounded-lg border border-line bg-white text-ink font-semibold flex items-center gap-1 disabled:opacity-40">
            <Undo2 className="w-3.5 h-3.5" /> Undo last saved change
          </button>
        )}
      </div>
      {error && <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</div>}

      <ItineraryPreview content={content} brand={brand}
        onChange={readOnly ? undefined : setDraft}
        onAiEdit={readOnly ? undefined : setAiScope} />

      {aiScope && (
        <EditWithAiDialog content={content} scope={aiScope} saving={saving}
          onClose={() => setAiScope(null)}
          onApply={(c) => persist(c, {}, () => setAiScope(null))} />
      )}
    </div>
  );
};
