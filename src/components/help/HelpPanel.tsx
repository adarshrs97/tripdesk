import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Download, FileText, Printer, Compass, BookOpen, ArrowRight } from 'lucide-react';
import type { ViewId } from '../../types';
import { APP_FLOW, GLOSSARY, PAGE_HELP } from '../../help/helpContent';
import { useHelp } from '../../help/HelpContext';
import { buildHelpHtml, downloadHelpDocument, HELP_DOC_BASENAME } from '../../help/helpDocument';
import { printHtmlDocument } from '../../lib/printInvoice';
import { APP_NAME, APP_VERSION, APP_BUILD_DATE } from '../../config/version';

interface HelpPanelProps {
  currentView: ViewId;
  onNavigate: (v: ViewId) => void;
}

/** Side panel: this page's guide, the whole flow, a searchable glossary, guide mode, tour and downloads. */
export const HelpPanel: React.FC<HelpPanelProps> = ({ currentView, onNavigate }) => {
  const { panelOpen, closePanel, guideMode, setGuideMode, startTour } = useHelp();
  const [tab, setTab] = useState<'page' | 'flow' | 'glossary' | 'about'>('page');
  const [q, setQ] = useState('');
  const closeRef = useRef<HTMLButtonElement>(null);
  const help = PAGE_HELP[currentView];

  useEffect(() => {
    if (!panelOpen) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closePanel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelOpen, closePanel]);

  const terms = useMemo(() => {
    const all = Object.entries(GLOSSARY);
    const s = q.trim().toLowerCase();
    return s ? all.filter(([, g]) => (g.term + ' ' + g.text).toLowerCase().includes(s)) : all;
  }, [q]);

  if (!panelOpen) return null;

  const TABS: Array<{ id: typeof tab; label: string }> = [
    { id: 'page', label: 'This page' },
    { id: 'flow', label: 'How it fits' },
    { id: 'glossary', label: 'Glossary' },
    { id: 'about', label: 'About & download' },
  ];

  return (
    <div className="fixed inset-0 z-[80] flex justify-end" role="presentation">
      <div className="absolute inset-0 bg-black/30" onClick={closePanel} aria-hidden="true" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-panel-title"
        className="relative w-full max-w-md h-full bg-white shadow-2xl flex flex-col text-ink"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <h2 id="help-panel-title" className="font-heading font-bold text-base flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-brand" aria-hidden="true" /> Help
          </h2>
          <button ref={closeRef} onClick={closePanel} aria-label="Close help" className="p-1.5 rounded-lg hover:bg-paper">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Guide mode + tour */}
        <div className="px-5 py-3 border-b border-line bg-paper space-y-2">
          <label className="flex items-start gap-2 text-xs cursor-pointer">
            <input type="checkbox" checked={guideMode} onChange={(e) => setGuideMode(e.target.checked)} className="mt-0.5" />
            <span>
              <strong>Guide mode</strong>
              <span className="block text-ink-soft">Shows a short guide at the top of every page and highlights the ⓘ explanations.</span>
            </span>
          </label>
          <button
            onClick={startTour}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand text-white hover:bg-brand-dark"
          >
            <Compass className="w-3.5 h-3.5" aria-hidden="true" /> Take the tour of this page
          </button>
        </div>

        <div role="tablist" aria-label="Help sections" className="flex flex-wrap gap-1 px-5 pt-3">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`text-xs px-2.5 py-1.5 rounded-lg font-semibold ${tab === t.id ? 'bg-brand-tint text-brand-dark' : 'text-ink-soft hover:bg-paper'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 text-sm space-y-4" role="tabpanel">
          {tab === 'page' && help && (
            <>
              <div>
                <h3 className="font-bold text-base">{help.title}</h3>
                <p className="text-xs text-ink-soft">Menu: {help.menu} · Used by: {help.who}</p>
              </div>
              <p>{help.summary}</p>
              <div>
                <h4 className="font-semibold text-xs uppercase tracking-wider text-ink-soft mb-1">Steps</h4>
                <ol className="list-decimal pl-5 space-y-1 text-[13px]">
                  {help.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </div>
              {(help.feedsFrom.length > 0 || help.feedsInto.length > 0) && (
                <div className="grid grid-cols-2 gap-3 text-[12px]">
                  <div className="bg-paper rounded-lg p-2.5">
                    <strong className="block mb-1">Takes data from</strong>
                    {help.feedsFrom.join(', ') || '—'}
                  </div>
                  <div className="bg-paper rounded-lg p-2.5">
                    <strong className="block mb-1">Feeds into</strong>
                    {help.feedsInto.join(', ') || '—'}
                  </div>
                </div>
              )}
              {help.tips?.map((t) => (
                <p key={t} className="text-[12px] bg-amber-tint border-l-4 border-amber px-3 py-2 rounded">
                  Tip: {t}
                </p>
              ))}
              {help.terms && help.terms.length > 0 && (
                <div>
                  <h4 className="font-semibold text-xs uppercase tracking-wider text-ink-soft mb-1">Terms on this page</h4>
                  <dl className="space-y-2 text-[12px]">
                    {help.terms.map((k) => (
                      <div key={k}>
                        <dt className="font-semibold">{GLOSSARY[k].term}</dt>
                        <dd className="text-ink-soft">{GLOSSARY[k].text}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </>
          )}

          {tab === 'flow' && (
            <ol className="space-y-3">
              {APP_FLOW.map((f) => (
                <li key={f.stage} className={`rounded-lg border p-3 ${f.pages.includes(currentView) ? 'border-brand bg-brand-tint/40' : 'border-line'}`}>
                  <strong className="block text-[13px]">{f.stage}</strong>
                  <p className="text-[12px] text-ink-soft mt-0.5">{f.text}</p>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {f.pages
                      .filter((p) => p !== 'driver' && p !== 'approvals')
                      .map((p) => (
                        <button
                          key={p}
                          onClick={() => {
                            onNavigate(p);
                            closePanel();
                          }}
                          className="inline-flex items-center gap-0.5 text-[11px] px-2 py-0.5 rounded border border-line hover:border-brand hover:text-brand"
                        >
                          {PAGE_HELP[p].title} <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </button>
                      ))}
                  </div>
                </li>
              ))}
            </ol>
          )}

          {tab === 'glossary' && (
            <>
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search terms, e.g. bata, TDS, extra hours"
                aria-label="Search glossary"
                className="w-full text-xs px-3 py-2 rounded-lg"
              />
              <dl className="space-y-3 text-[12.5px]">
                {terms.map(([k, g]) => (
                  <div key={k}>
                    <dt className="font-semibold">{g.term}</dt>
                    <dd className="text-ink-soft">{g.text}</dd>
                  </div>
                ))}
                {terms.length === 0 && <p className="text-xs text-ink-soft">No matching term.</p>}
              </dl>
            </>
          )}

          {tab === 'about' && (
            <>
              <div>
                <h3 className="font-bold">{APP_NAME}</h3>
                <p className="text-xs text-ink-soft">
                  Version {APP_VERSION} · built {APP_BUILD_DATE}
                </p>
              </div>
              <p className="text-[13px]">
                Fleet operations and contract billing: quotes and bookings, the Daily Trip Ledger, month-end invoicing in Format A (monthly) and Format B
                (itemised), receivables, staff attendance and pay, compliance and reports.
              </p>
              <div className="rounded-lg border border-line p-3 space-y-2">
                <strong className="block text-[13px] flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-brand" aria-hidden="true" /> Help & About document
                </strong>
                <p className="text-[12px] text-ink-soft">
                  The full guide: how the work flows, how records relate, rules, roles, every page and the glossary.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => printHtmlDocument(buildHelpHtml(), HELP_DOC_BASENAME)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand text-white hover:bg-brand-dark"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" /> Download PDF
                  </button>
                  <button
                    onClick={() => downloadHelpDocument('html')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-line hover:border-brand"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" /> Web page (.html)
                  </button>
                  <button
                    onClick={() => downloadHelpDocument('md')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border border-line hover:border-brand"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" /> Text (.md)
                  </button>
                </div>
                <p className="text-[11px] text-ink-soft">“Download PDF” opens the print dialog: choose “Save as PDF”.</p>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
