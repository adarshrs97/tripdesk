import React, { useEffect, useMemo, useState } from 'react';
import { Printer, MessageCircle, Mail, Save, Send, Link2, Unlink, Copy } from 'lucide-react';
import { printHtmlDocument } from '../../lib/printInvoice';
import { renderEmail, renderPrintHtml, renderWhatsApp, RenderBrand } from '../../engine/itinerary/render';
import { Itinerary, ItineraryContent } from '../../engine/itinerary/types';
import { DispatchService } from '../../services/dispatchService';
import { ItineraryService } from '../../services/itineraryService';
import type { Quote } from '../../engine/dispatch/types';
import { copyWithFallback } from './wizardLogic';
import { mailtoFor, whatsappShare } from './editorLogic';
import { FallbackCopyBox } from './CopyPromptStep';

interface Props {
  itinerary: Itinerary;
  content: ItineraryContent;
  brand: RenderBrand;
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onMarkSent: () => void;
  /** Called with the latest saved copy after a link change. */
  onUpdated: (it: Itinerary) => void;
}

const btn = 'px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-40 transition-transform hover:-translate-y-0.5';

export const ShareBar: React.FC<Props> = ({ itinerary, content, brand, dirty, saving, onSave, onMarkSent, onUpdated }) => {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nextPart, setNextPart] = useState<number | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  const parts = useMemo(() => renderWhatsApp(content, brand), [content, brand]);

  useEffect(() => {
    DispatchService.getQuotes()
      .then((qs) => setQuotes(qs.filter((q) => q.supplierId === itinerary.supplierId)))
      .catch((e) => { setQuotes([]); setError(`Could not load quotes to link: ${e instanceof Error ? e.message : String(e)}`); });
  }, [itinerary.supplierId]);

  const copy = async (text: string, okMsg: string) => {
    setFallback(null);
    if ((await copyWithFallback(text, navigator.clipboard)) === 'fallback') { setFallback(text); setMsg(null); return false; }
    setMsg(okMsg);
    return true;
  };

  const print = () => printHtmlDocument(renderPrintHtml(content, brand), content.title);

  const whatsapp = async (index: number) => {
    const s = whatsappShare(parts, index);
    // Open before any await so popup blockers treat it as part of the click.
    if (index === 0) window.open(s.url, '_blank', 'noopener,noreferrer');
    await copy(s.text, s.next !== null ? `${s.label}. Send it, then press "Copy part ${s.next + 1}".` : `${s.label}. Paste it into WhatsApp.`);
    setNextPart(s.next);
  };

  const email = async () => {
    const { subject, body } = renderEmail(content, brand);
    const m = mailtoFor(subject, body);
    if (m.copyBody) await copy(body, 'The email text is long, so we copied it. Paste it into the email body.');
    window.location.href = m.href;
  };

  const link = async (quoteId: string | null) => {
    setLinking(true);
    setError(null);
    try {
      onUpdated(await ItineraryService.linkQuote(itinerary.id, quoteId));
      setMsg(quoteId ? 'Linked to the quote.' : 'Unlinked from the quote.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLinking(false);
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-white/95 backdrop-blur shadow-md p-3 space-y-2 sticky top-2 z-30">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={print} className={`${btn} bg-ink text-white`}><Printer className="w-4 h-4" /> Print / Save PDF</button>
        <button type="button" onClick={() => whatsapp(0)} className={`${btn} bg-[#25D366] text-white`}><MessageCircle className="w-4 h-4" /> WhatsApp{parts.length > 1 ? ` (${parts.length} parts)` : ''}</button>
        {nextPart !== null && (
          <button type="button" onClick={() => whatsapp(nextPart)} className={`${btn} bg-emerald-50 text-emerald-800 border border-emerald-300`}><Copy className="w-4 h-4" /> Copy part {nextPart + 1}</button>
        )}
        <button type="button" onClick={email} className={`${btn} bg-sky-600 text-white`}><Mail className="w-4 h-4" /> Email</button>
        <span className="flex-1" />
        <button type="button" disabled={saving || !dirty} onClick={onSave} className={`${btn} bg-brand text-white`}><Save className="w-4 h-4" /> {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</button>
        <button type="button" disabled={saving || itinerary.status === 'sent'} onClick={onMarkSent} className={`${btn} bg-white border border-line text-ink`}>
          <Send className="w-4 h-4" /> {itinerary.status === 'sent' ? 'Sent' : dirty ? 'Save & mark sent' : 'Mark sent'}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Link2 className="w-3.5 h-3.5 text-ink-soft" />
        <label htmlFor="it-link-quote" className="text-ink-soft font-semibold">Linked quote:</label>
        <select id="it-link-quote" disabled={linking} value={itinerary.quoteId ?? ''}
          onChange={(e) => e.target.value && link(e.target.value)}
          className="border border-line rounded-lg px-2 py-1 bg-white max-w-xs">
          <option value="">— none —</option>
          {quotes.map((q) => <option key={q.id} value={q.id}>{q.quoteNumber} · {q.customerName}</option>)}
        </select>
        {itinerary.quoteId && (
          <button type="button" disabled={linking} onClick={() => link(null)} className="flex items-center gap-1 text-red-600 font-semibold"><Unlink className="w-3.5 h-3.5" /> Unlink</button>
        )}
        <span className="ml-auto text-ink-soft font-mono">{itinerary.number} · <span className="capitalize">{itinerary.status}</span></span>
      </div>
      {msg && <div className="text-xs text-emerald-800 bg-emerald-50 rounded-lg px-3 py-1.5">{msg}</div>}
      {error && <div className="text-xs text-red-900 bg-red-50 border border-red-300 rounded-lg px-3 py-1.5">{error}</div>}
      {fallback && <FallbackCopyBox text={fallback} />}
    </div>
  );
};
