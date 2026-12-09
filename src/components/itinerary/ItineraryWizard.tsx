import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileEdit, MessageSquareText, FileText, Copy as CopyIcon, Map as MapIcon } from 'lucide-react';
import { useSuppliers } from '../../context/SupplierContext';
import { DispatchService } from '../../services/dispatchService';
import type { Quote } from '../../engine/dispatch/types';
import { ItineraryService } from '../../services/itineraryService';
import { buildCreatePrompt } from '../../engine/itinerary/prompt';
import { Itinerary, ItineraryContent, ItineraryInputs } from '../../engine/itinerary/types';
import { GuideBox } from './GuideBox';
import { TripInputsStep } from './TripInputsStep';
import { CopyPromptStep } from './CopyPromptStep';
import { PasteReplyStep } from './PasteReplyStep';
import { ItineraryEditor } from './ItineraryEditor';
import { personalDataWarning, scrubInputs } from './wizardLogic';
import { ItineraryLibrary } from './ItineraryLibrary';
import { setUnsaved } from '../../lib/unsavedChanges';
import { deepLinkDecision, hashParams } from './libraryLogic';

type Step = 'start' | 'inputs' | 'copy' | 'paste' | 'review' | 'share';
type StartPick = null | 'quote' | 'duplicate';

const blankInputs = (mode: 'form' | 'text'): ItineraryInputs => ({ mode, interests: [], includeGuestName: false });

interface Props {
  /** Seam for Task 8: called once an itinerary with content is saved (or duplicated). */
  onReady?: (itinerary: Itinerary) => void;
}

export const ItineraryWizard: React.FC<Props> = ({ onReady }) => {
  const { activeSupplier } = useSuppliers();
  const [view, setView] = useState<'library' | 'wizard'>('library');
  const [step, setStep] = useState<Step>('start');
  const [inputs, setInputs] = useState<ItineraryInputs>(blankInputs('form'));
  const [quoteId, setQuoteId] = useState<string | undefined>();
  const [draft, setDraft] = useState<Itinerary | null>(null);
  const [ready, setReady] = useState<Itinerary | null>(null);
  const [pick, setPick] = useState<StartPick>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [library, setLibrary] = useState<Itinerary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveInFlight = useRef(false);
  const [editorDirty, setEditorDirty] = useState(false);
  useEffect(() => {
    setUnsaved('itinerary-editor', editorDirty);
    if (!editorDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [editorDirty]);
  useEffect(() => () => setUnsaved('itinerary-editor', false), []);
  const startAnother = () => {
    if (editorDirty && !window.confirm('You have unsaved changes. Start another itinerary and lose them?')) return;
    setEditorDirty(false);
    setStep('start'); setReady(null); setDraft(null); setPick(null);
  };
  const backToLibrary = () => {
    if (editorDirty && !window.confirm('You have unsaved changes. Go back to the library and lose them?')) return;
    setEditorDirty(false);
    setReady(null); setDraft(null); setPick(null); setStep('start'); setView('library');
  };
  const openExisting = (it: Itinerary) => {
    setDraft(null); setPick(null); setEditorDirty(false);
    setReady(it);
    setStep('review');
    setView('wizard');
  };
  const openNew = () => { setReady(null); setDraft(null); setPick(null); setStep('start'); setView('wizard'); };

  // Deep links: itineraries?open=<id> opens an itinerary, itineraries?quote=<id> starts one from a quote.
  // The hashchange listener is registered once, so read the live values through a ref.
  const live = useRef({ dirty: false, supplierId: '' });
  live.current = { dirty: editorDirty, supplierId: activeSupplier.id };
  useEffect(() => {
    const handleHash = () => {
      const params = hashParams(window.location.hash);
      const openId = params.get('open');
      const quoteParam = params.get('quote');
      if (!openId && !quoteParam) return;
      setError(null);
      // Runs twice under StrictMode in dev; both runs do the same idempotent work.
      const clear = () => { if (window.location.hash.includes('?')) window.location.hash = 'itineraries'; };
      const fail = (e: unknown) => { setError(e instanceof Error ? e.message : String(e)); clear(); };
      const WRONG = (what: string) => `That ${what} belongs to another company. Switch company first.`;
      const proceed = (supplierId: string, what: string, go: () => void) => {
        const d = deepLinkDecision({ supplierId, activeSupplierId: live.current.supplierId, dirty: live.current.dirty });
        if (d === 'wrong-company') setError(WRONG(what));
        else if (d === 'confirm' && !window.confirm('You have unsaved changes. Open this and lose them?')) { /* keep the editor */ }
        else go();
        clear();
      };
      if (openId) {
        ItineraryService.get(openId).then((it) => {
          if (!it) { setError('That itinerary was not found.'); clear(); return; }
          proceed(it.supplierId, 'itinerary', () => openExisting(it));
        }).catch(fail);
      } else if (quoteParam) {
        DispatchService.getQuotes().then((qs) => {
          const q = qs.find((x) => x.id === quoteParam);
          if (!q) { setError('That quote was not found.'); clear(); return; }
          proceed(q.supplierId, 'quote', () => { setEditorDirty(false); setReady(null); startFromQuote(q); setView('wizard'); });
        }).catch(fail);
      }
    };
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pick) return;
    setLoadingList(true);
    setError(null);
    const load = pick === 'quote'
      ? DispatchService.getQuotes().then((qs) => setQuotes(qs.filter((q) => q.supplierId === activeSupplier.id)))
      : ItineraryService.list().then((its) => setLibrary(its.filter((i) => i.supplierId === activeSupplier.id)));
    load.catch((e) => setError(e instanceof Error ? e.message : String(e))).finally(() => setLoadingList(false));
  }, [pick, activeSupplier.id]);

  const prompt = useMemo(() => buildCreatePrompt(inputs, { name: activeSupplier.tradeName }), [inputs, activeSupplier.tradeName]);

  const finish = (it: Itinerary) => {
    setReady(it);
    setStep('review');
    onReady?.(it);
  };

  const startWith = (mode: 'form' | 'text') => {
    setInputs(blankInputs(mode));
    setQuoteId(undefined);
    setDraft(null);
    setStep('inputs');
  };
  const startFromQuote = (q: Quote) => {
    setInputs(ItineraryService.inputsFromQuote(q));
    setQuoteId(q.id);
    setDraft(null);
    setPick(null);
    setStep('inputs');
  };
  const duplicate = async (id: string) => {
    setSaving(true);
    setError(null);
    try {
      finish(await ItineraryService.duplicate(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  const save = async (content: ItineraryContent) => {
    // Guard against a double-click creating two rows before React re-renders with saving=true.
    if (saveInFlight.current) return;
    saveInFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      // Keep the created row so a retry after a failed save does not create a second one.
      const base = draft ?? (await ItineraryService.create(inputs, { quoteId, supplierId: activeSupplier.id }));
      setDraft(base);
      finish(await ItineraryService.save({ ...base, inputs, content, title: content.title || base.title }, { recordHistory: false }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  };

  const card = (icon: React.ReactNode, title: string, desc: string, onClick: () => void, active = false) => (
    <button type="button" onClick={onClick}
      className={`text-left p-4 rounded-xl border bg-white hover:border-brand transition-all flex gap-3 ${active ? 'border-brand ring-2 ring-brand/20' : 'border-line'}`}>
      <div className="w-10 h-10 rounded-lg bg-brand/10 text-brand flex items-center justify-center shrink-0">{icon}</div>
      <div><div className="font-bold text-ink text-sm">{title}</div><div className="text-xs text-ink-soft mt-0.5">{desc}</div></div>
    </button>
  );

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <MapIcon className="w-5 h-5 text-brand" />
        <h1 className="text-lg font-bold text-ink">Itinerary Builder</h1>
      </div>

      {error && <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</div>}

      {view === 'library' && <ItineraryLibrary onNew={openNew} onOpen={openExisting} />}

      {view === 'wizard' && step === 'start' && (
        <div className="space-y-4">
          <button type="button" onClick={backToLibrary} className="text-xs text-brand font-semibold">&larr; Back to my itineraries</button>
          <GuideBox step={1} title="How do you want to start?"
            todo="Pick one of the four options below. If you are unsure, choose New from form."
            next="You will fill in or check the trip details." />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {card(<FileEdit className="w-5 h-5" />, 'New from form', 'Fill in places, days, group and interests.', () => startWith('form'))}
            {card(<MessageSquareText className="w-5 h-5" />, 'New from free text', 'Describe the trip in your own words.', () => startWith('text'))}
            {card(<FileText className="w-5 h-5" />, 'From a quote', 'Use the trip facts of an existing quote.', () => setPick('quote'), pick === 'quote')}
            {card(<CopyIcon className="w-5 h-5" />, 'Duplicate existing', 'Make a copy of an itinerary you already have.', () => setPick('duplicate'), pick === 'duplicate')}
          </div>

          {pick && (
            <div className="rounded-xl border border-line bg-white p-3 space-y-1 max-h-80 overflow-y-auto">
              <div className="text-xs font-bold uppercase tracking-wider text-ink-soft px-1 pb-1">
                {pick === 'quote' ? 'Choose a quote' : 'Choose an itinerary to copy'}
              </div>
              {loadingList && <div className="text-xs text-ink-soft p-2">Loading…</div>}
              {!loadingList && pick === 'quote' && quotes.length === 0 && <div className="text-xs text-ink-soft p-2">No quotes for this company yet.</div>}
              {!loadingList && pick === 'duplicate' && library.length === 0 && <div className="text-xs text-ink-soft p-2">No itineraries for this company yet.</div>}
              {pick === 'quote' && quotes.map((q) => (
                <button key={q.id} type="button" onClick={() => startFromQuote(q)}
                  className="w-full text-left px-2 py-1.5 rounded hover:bg-brand/5 text-sm flex justify-between gap-2">
                  <span className="font-mono text-xs text-ink-soft">{q.quoteNumber}</span>
                  <span className="flex-1 truncate text-ink">{q.customerName}</span>
                  <span className="text-xs text-ink-soft">{q.date}</span>
                </button>
              ))}
              {pick === 'duplicate' && library.map((it) => (
                <button key={it.id} type="button" disabled={saving} onClick={() => duplicate(it.id)}
                  className="w-full text-left px-2 py-1.5 rounded hover:bg-brand/5 text-sm flex justify-between gap-2 disabled:opacity-50">
                  <span className="font-mono text-xs text-ink-soft">{it.number}</span>
                  <span className="flex-1 truncate text-ink">{it.title}</span>
                  <span className="text-xs text-ink-soft capitalize">{it.status}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {view === 'wizard' && step === 'inputs' && (
        <TripInputsStep inputs={inputs} onChange={setInputs} onBack={() => setStep('start')} onNext={() => setStep('copy')} />
      )}

      {view === 'wizard' && step === 'copy' && (
        <CopyPromptStep prompt={prompt} personalWarning={personalDataWarning(inputs)}
          onRemovePersonal={() => setInputs(scrubInputs(inputs))}
          onBack={() => setStep('inputs')} onNext={() => setStep('paste')} />
      )}

      {view === 'wizard' && step === 'paste' && (
        <PasteReplyStep inputs={inputs} saving={saving} error={null} onBack={() => setStep('copy')} onSave={save} />
      )}

      {view === 'wizard' && (step === 'review' || step === 'share') && ready && (
        <div className="space-y-4">
          <button type="button" onClick={backToLibrary} className="text-xs text-brand font-semibold">&larr; Back to my itineraries</button>
          {step === 'review' ? (
            <GuideBox step={5} title="Check and polish your itinerary"
              todo={<>Click any text to change it. Use the arrows to reorder days and stops. Press <b>✨ Edit with AI</b> to let Claude rewrite a day, a section or the whole trip. Press <b>Save changes</b> when done.</>}
              next="Share it: print or save as PDF, send on WhatsApp or by email." />
          ) : (
            <GuideBox step={6} title="Share it with the guest"
              todo={<>Press <b>Print / Save PDF</b>, <b>WhatsApp</b> or <b>Email</b>. When you have sent it, press <b>Mark sent</b>.</>}
              next="You are done. You can start another itinerary any time." />
          )}
          <ItineraryEditor itinerary={ready} onChange={setReady} readOnly={step === 'share'} onDirtyChange={setEditorDirty} />
          <div className="flex justify-between gap-2">
            {step === 'review' ? (
              <button type="button" onClick={startAnother}
                className="px-4 py-2 text-sm rounded-lg border border-line bg-white text-ink">Start another itinerary</button>
            ) : (
              <button type="button" onClick={() => setStep('review')} className="px-4 py-2 text-sm rounded-lg border border-line bg-white text-ink">Back to editing</button>
            )}
            {step === 'review' ? (
              <button type="button" onClick={() => setStep('share')} className="px-5 py-2 text-sm font-semibold rounded-lg bg-brand text-white">Next: share</button>
            ) : (
              <button type="button" onClick={startAnother}
                className="px-5 py-2 text-sm font-semibold rounded-lg bg-brand text-white">Start another itinerary</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
