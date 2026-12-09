import React from 'react';
import { Lightbulb, X, Compass } from 'lucide-react';
import type { ViewId } from '../../types';
import { GLOSSARY, PAGE_HELP } from '../../help/helpContent';
import { useHelp } from '../../help/HelpContext';

/** Static guide shown at the top of each page while guide mode is on. */
export const PageGuide: React.FC<{ view: ViewId }> = ({ view }) => {
  const { guideMode, setGuideMode, startTour, openPanel } = useHelp();
  const h = PAGE_HELP[view];
  if (!guideMode || !h) return null;
  return (
    <section
      aria-label={`Guide: ${h.title}`}
      data-guide="page-guide"
      className="mx-4 md:mx-6 mt-4 rounded-xl border border-brand/40 bg-brand-tint/40 p-4 text-ink text-[13px]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Lightbulb className="w-4 h-4 text-brand mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{h.summary}</p>
            <p className="text-xs text-ink-soft mt-0.5">Used by: {h.who}</p>
          </div>
        </div>
        <button onClick={() => setGuideMode(false)} aria-label="Turn off guide mode" className="p-1 rounded hover:bg-white/70 shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>
      <ol className="list-decimal pl-10 mt-2 space-y-0.5 text-[12.5px]">
        {h.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {h.terms && h.terms.length > 0 && (
        <p className="pl-6 mt-2 text-[12px] text-ink-soft">
          Terms here:{' '}
          {h.terms.map((k, i) => (
            <span key={k}>
              <abbr title={GLOSSARY[k].text} className="no-underline font-semibold text-ink cursor-help">
                {GLOSSARY[k].term}
              </abbr>
              {i < h.terms!.length - 1 ? ', ' : ''}
            </span>
          ))}
          . Hover over or tab to any ⓘ for its meaning.
        </p>
      )}
      <div className="pl-6 mt-3 flex flex-wrap gap-2">
        <button onClick={startTour} className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand text-white hover:bg-brand-dark">
          <Compass className="w-3.5 h-3.5" aria-hidden="true" /> Take the tour
        </button>
        <button onClick={openPanel} className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-brand/40 bg-white hover:border-brand">
          More help
        </button>
      </div>
    </section>
  );
};
