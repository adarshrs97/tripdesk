import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ViewId } from '../../types';
import { FRAME_TOUR, PAGE_HELP, TourStep } from '../../help/helpContent';
import { useHelp } from '../../help/HelpContext';

/**
 * Step-by-step tour: highlights each part of the screen with a short explanation.
 * Steps are the header/menu (FRAME_TOUR), then the current page's own [data-guide] anchors,
 * then the page's steps. Anchors that are not on screen are skipped.
 */
export const GuideTour: React.FC<{ view: ViewId }> = ({ view }) => {
  const { tourActive, endTour } = useHelp();
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const steps: TourStep[] = useMemo(() => {
    if (!tourActive) return [];
    const h = PAGE_HELP[view];
    const pageAnchors: TourStep[] = Array.from(document.querySelectorAll<HTMLElement>('main [data-guide-step]')).map((el) => ({
      selector: `[data-guide-step="${el.dataset.guideStep}"]`,
      title: el.dataset.guideTitle || el.dataset.guideStep || '',
      text: el.dataset.guideText || '',
    }));
    const frame = FRAME_TOUR.filter((s) => !s.selector || document.querySelector(s.selector));
    return [
      ...frame,
      { title: h?.title || 'This page', text: h?.summary || '' },
      ...pageAnchors,
      ...(h ? [{ title: 'Typical steps', text: h.steps.map((s, i) => `${i + 1}. ${s}`).join('\n') }] : []),
    ];
  }, [tourActive, view]);

  useEffect(() => {
    if (tourActive) setIndex(0);
  }, [tourActive]);

  const step = steps[index];

  useLayoutEffect(() => {
    if (!step) return;
    const el = step.selector ? (document.querySelector(step.selector) as HTMLElement | null) : null;
    if (el) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      setRect(el.getBoundingClientRect());
    } else setRect(null);
    cardRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (!tourActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') endTour();
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, steps.length - 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tourActive, endTour, steps.length]);

  if (!tourActive || !step) return null;

  const pad = 6;
  const cardW = 320;
  let cardStyle: React.CSSProperties = { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' };
  if (rect) {
    const below = rect.bottom + 180 < window.innerHeight;
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - cardW - 12);
    cardStyle = below ? { left, top: rect.bottom + pad + 8 } : { left, top: Math.max(12, rect.top - pad - 8), transform: 'translateY(-100%)' };
    if (rect.width > window.innerWidth * 0.6 || rect.height > window.innerHeight * 0.6) {
      cardStyle = { left: Math.min(rect.right + 12, window.innerWidth - cardW - 12), top: 80 };
    }
  }
  const last = index === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[90]" aria-live="polite">
      {/* Dimmed backdrop with a cut-out around the highlighted element */}
      {rect ? (
        <div
          className="absolute rounded-lg pointer-events-none transition-all"
          style={{
            left: rect.left - pad,
            top: rect.top - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
            outline: '3px solid #0B6E63',
          }}
        />
      ) : (
        <div className="absolute inset-0 bg-black/55" />
      )}
      <div
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Tour step ${index + 1} of ${steps.length}: ${step.title}`}
        className="absolute bg-white rounded-xl shadow-2xl p-4 text-ink outline-none"
        style={{ width: cardW, ...cardStyle }}
      >
        <p className="text-[11px] font-semibold text-ink-soft">
          Step {index + 1} of {steps.length}
        </p>
        <h3 className="font-bold text-sm mt-0.5">{step.title}</h3>
        <p className="text-[13px] mt-1 whitespace-pre-line">{step.text}</p>
        <div className="flex items-center justify-between mt-4">
          <button onClick={endTour} className="text-xs font-semibold text-ink-soft hover:text-ink underline">
            End tour
          </button>
          <div className="flex gap-2">
            <button
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              disabled={index === 0}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-line disabled:opacity-50"
            >
              Back
            </button>
            <button
              onClick={() => (last ? endTour() : setIndex((i) => i + 1))}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand text-white hover:bg-brand-dark"
            >
              {last ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
