import React, { useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { GLOSSARY, GlossaryKey } from '../../help/helpContent';
import { useHelp } from '../../help/HelpContext';

interface InfoTipProps {
  /** Glossary entry to explain */
  term?: GlossaryKey;
  /** Or custom text */
  text?: string;
  /** Accessible name of the button, defaults to "About <term>" */
  label?: string;
  className?: string;
}

/**
 * Small "i" button that explains a field. Shows on hover and on keyboard focus (and on tap).
 * In guide mode the icons are highlighted so they are easy to spot.
 */
export const InfoTip: React.FC<InfoTipProps> = ({ term, text, label, className = '' }) => {
  const [open, setOpenState] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean }>({ left: 0, top: 0, above: false });
  const btnRef = useRef<HTMLButtonElement>(null);
  // Fixed positioning so tooltips inside scrolling tables are not clipped
  const setOpen = (next: boolean | ((o: boolean) => boolean)) => {
    setOpenState((prev) => {
      const v = typeof next === 'function' ? next(prev) : next;
      if (v && btnRef.current) {
        const r = btnRef.current.getBoundingClientRect();
        const left = Math.min(Math.max(8, r.left + r.width / 2 - 128), window.innerWidth - 264);
        const above = r.bottom + 140 > window.innerHeight;
        setPos({ left, top: above ? r.top - 6 : r.bottom + 6, above });
      }
      return v;
    });
  };
  const { guideMode } = useHelp();
  const id = useId();
  const entry = term ? GLOSSARY[term] : undefined;
  const body = text || entry?.text || '';
  const name = label || `About ${entry?.term || 'this field'}`;
  if (!body) return null;
  return (
    <span
      className={`relative inline-flex align-middle normal-case tracking-normal font-normal ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        ref={btnRef}
        type="button"
        aria-label={name}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        className={`ml-1 inline-flex items-center justify-center rounded-full w-4 h-4 cursor-help ${
          guideMode ? 'bg-brand text-white ring-2 ring-brand/30' : 'text-ink-soft hover:text-brand'
        }`}
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          style={{ position: 'fixed', left: pos.left, top: pos.top, transform: pos.above ? 'translateY(-100%)' : undefined }}
          className="z-[100] w-64 rounded-lg bg-gray-900 text-white text-[11px] leading-snug p-2.5 shadow-lg text-left whitespace-normal"
        >
          {entry && <strong className="block mb-0.5">{entry.term}</strong>}
          {body}
        </span>
      )}
    </span>
  );
};
