import React from 'react';
import { Plus, X } from 'lucide-react';

/** Extra phone numbers (besides the main one): add as many as needed, remove any. */
interface Props {
  value: string[] | undefined;
  onChange: (next: string[]) => void;
  label?: string;
  inputClassName?: string;
}

export const PhoneListInput: React.FC<Props> = ({ value, onChange, label = 'More phone numbers', inputClassName }) => {
  const list = value || [];
  const cls = inputClassName || 'w-full px-3 py-2 border border-line rounded-lg font-mono bg-white';
  return (
    <div className="space-y-1.5">
      <span className="block font-semibold text-ink">{label}</span>
      {list.map((p, i) => (
        <div key={i} className="flex gap-1.5">
          <input
            value={p}
            inputMode="tel"
            aria-label={`Phone ${i + 2}`}
            onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))}
            className={cls}
            placeholder="Another number"
          />
          <button
            type="button"
            onClick={() => onChange(list.filter((_, j) => j !== i))}
            aria-label={`Remove phone ${p || i + 2}`}
            className="px-2 border border-line rounded-lg text-ink-faint hover:text-red-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...list, ''])} className="inline-flex items-center gap-1 text-brand font-semibold text-[11px] hover:underline">
        <Plus className="w-3.5 h-3.5" /> Add phone number
      </button>
    </div>
  );
};

/** All numbers of a contact, for search and display. */
export const allPhones = (main?: string | null, extra?: string[] | null): string[] => [main, ...(extra || [])].filter((x): x is string => Boolean(x && x.trim()));
