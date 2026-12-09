import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowDown, Trash2, Plus, Sparkles, MapPin, Moon, Users, Car, CalendarDays, Lightbulb, Route, Check, X } from 'lucide-react';
import { ITEM_EMOJI, RenderBrand } from '../../engine/itinerary/render';
import { ItemType, ItineraryContent, SectionKey } from '../../engine/itinerary/types';
import {
  EditScope, addDay, addItem, moveDay, moveItem, removeDay, removeItem, updateDay, updateItem,
} from './editorLogic';

const ITEM_TYPES: ItemType[] = ['travel', 'sight', 'meal', 'activity', 'stay', 'free'];

/** Click-to-edit text. Shows plain text; becomes an input on click when editable. */
const EditableText: React.FC<{
  value: string;
  onSave?: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  className?: string;
}> = ({ value, onSave, placeholder = 'Click to add', multiline, className = '' }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => { if (editing) ref.current?.focus(); }, [editing]);
  if (!onSave) return value ? <span className={className}>{value}</span> : null;
  if (!editing) {
    return (
      <span role="button" tabIndex={0} title="Click to edit"
        onClick={() => { setDraft(value); setEditing(true); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { setDraft(value); setEditing(true); } }}
        className={`${className} cursor-text rounded hover:bg-amber-100/60 hover:outline hover:outline-1 hover:outline-dashed hover:outline-amber-400 ${value ? '' : 'italic opacity-50'}`}>
        {value || placeholder}
      </span>
    );
  }
  const commit = () => { setEditing(false); if (draft !== value) onSave(draft.trim()); };
  const props = {
    ref, value: draft,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: commit,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') { setEditing(false); setDraft(value); }
      if (e.key === 'Enter' && !multiline) commit();
    },
    className: `${className} w-full bg-white text-ink border border-amber-400 rounded px-1.5 py-0.5 focus:outline-none focus:ring-2 focus:ring-amber-300`,
  };
  return multiline ? <textarea rows={3} {...props} /> : <input {...props} />;
};

const IconBtn: React.FC<{ title: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; danger?: boolean }> = ({ title, onClick, disabled, children, danger }) => (
  <button type="button" title={title} aria-label={title} disabled={disabled} onClick={onClick}
    className={`w-7 h-7 rounded-full flex items-center justify-center border bg-white/90 disabled:opacity-30 ${danger ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-line text-ink-soft hover:text-ink hover:bg-paper'}`}>
    {children}
  </button>
);

const AiBtn: React.FC<{ onClick: () => void; label?: string }> = ({ onClick, label = 'Edit with AI' }) => (
  <button type="button" onClick={onClick}
    className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white shadow-sm hover:opacity-90 flex items-center gap-1 print:hidden">
    <Sparkles className="w-3 h-3" /> {label}
  </button>
);

/** Editable list section (highlights, inclusions…). */
const ListEditor: React.FC<{
  items: string[];
  editable: boolean;
  onChange: (items: string[]) => void;
  bullet: React.ReactNode;
  itemClass?: string;
}> = ({ items, editable, onChange, bullet, itemClass = '' }) => (
  <ul className="space-y-1.5">
    {items.map((x, i) => (
      <li key={i} className={`flex items-start gap-2 group ${itemClass}`}>
        <span className="mt-0.5 shrink-0">{bullet}</span>
        <EditableText value={x} className="flex-1" onSave={editable ? (v) => onChange(v ? items.map((y, j) => (j === i ? v : y)) : items.filter((_, j) => j !== i)) : undefined} />
        {editable && (
          <button type="button" title="Remove" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="opacity-0 group-hover:opacity-100 text-red-500"><X className="w-3.5 h-3.5" /></button>
        )}
      </li>
    ))}
    {editable && (
      <li><button type="button" onClick={() => onChange([...items, 'New line'])} className="text-xs font-semibold text-brand flex items-center gap-1"><Plus className="w-3 h-3" /> Add line</button></li>
    )}
  </ul>
);

interface Props {
  content: ItineraryContent;
  brand: RenderBrand;
  /** Omit to show read-only. */
  onChange?: (c: ItineraryContent) => void;
  onAiEdit?: (scope: EditScope) => void;
}

/** Brochure-style preview, same look as the printed copy, with click-to-edit text. */
export const ItineraryPreview: React.FC<Props> = ({ content: c, brand, onChange, onAiEdit }) => {
  const editable = !!onChange;
  const set = (next: ItineraryContent) => onChange?.(next);
  const edit = <K extends keyof ItineraryContent>(k: K) => (editable ? (v: ItineraryContent[K]) => set({ ...c, [k]: v }) : undefined);
  const ai = (scope: EditScope, label?: string) => (onAiEdit ? <AiBtn label={label} onClick={() => onAiEdit(scope)} /> : null);
  const section = (key: SectionKey) => ai({ kind: 'section', section: key }, 'AI');

  const facts = [
    { icon: <Route className="w-3.5 h-3.5" />, text: `${c.trip.start} → ${c.trip.end}` },
    { icon: <CalendarDays className="w-3.5 h-3.5" />, text: `${c.trip.days} days · ${c.trip.nights} nights` },
    c.trip.groupSize ? { icon: <Users className="w-3.5 h-3.5" />, text: `${c.trip.groupSize} guests` } : null,
    c.trip.vehicle ? { icon: <Car className="w-3.5 h-3.5" />, text: c.trip.vehicle } : null,
  ].filter(Boolean) as { icon: React.ReactNode; text: string }[];

  return (
    <article className="rounded-2xl overflow-hidden shadow-xl border border-line bg-[#fffdf8]">
      {/* Cover */}
      <header className="relative px-6 md:px-10 pt-8 pb-10 text-white bg-gradient-to-br from-teal-800 via-emerald-700 to-amber-500 overflow-hidden">
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-white/10" aria-hidden="true" />
        <div className="absolute right-24 bottom-[-5rem] w-48 h-48 rounded-full bg-amber-300/20" aria-hidden="true" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold tracking-wide">
            {brand.logoUrl && <img src={brand.logoUrl} alt="" className="h-8 w-8 rounded bg-white object-contain p-0.5" />}
            {brand.name}
          </div>
          {ai({ kind: 'whole' }, 'Edit whole itinerary with AI')}
        </div>
        <h2 className="relative mt-8 font-serif text-3xl md:text-5xl font-bold leading-tight drop-shadow">
          <EditableText value={c.title} onSave={edit('title')} />
        </h2>
        <p className="relative mt-2 text-lg md:text-xl italic text-amber-100">
          <EditableText value={c.tagline} onSave={edit('tagline')} placeholder="Add a catchy tagline" />
        </p>
        <div className="relative mt-5 flex flex-wrap gap-2">
          {facts.map((f) => (
            <span key={f.text} className="px-3 py-1 rounded-full bg-white/15 backdrop-blur text-xs font-semibold flex items-center gap-1.5">{f.icon}{f.text}</span>
          ))}
        </div>
      </header>

      <div className="px-5 md:px-10 py-8 space-y-8">
        {/* Summary */}
        <section className="relative">
          <div className="absolute right-0 -top-2">{section('summary')}</div>
          <p className="text-ink text-base leading-relaxed first-letter:text-4xl first-letter:font-serif first-letter:font-bold first-letter:text-teal-700 first-letter:mr-1 first-letter:float-left">
            <EditableText value={c.summary} multiline onSave={edit('summary')} placeholder="Add a short summary" />
          </p>
        </section>

        {/* Highlights */}
        <section className="rounded-xl bg-gradient-to-r from-amber-50 to-teal-50 border border-amber-200/70 p-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-amber-700">✨ Trip highlights</h3>
            {section('highlights')}
          </div>
          {editable ? (
            <ListEditor items={c.highlights} editable onChange={(v) => set({ ...c, highlights: v })} bullet="⭐" itemClass="text-sm text-ink" />
          ) : (
            <div className="flex flex-wrap gap-2">
              {c.highlights.map((h) => <span key={h} className="px-3 py-1 rounded-full bg-white border border-amber-200 text-sm text-ink shadow-sm">⭐ {h}</span>)}
            </div>
          )}
        </section>

        {/* Days */}
        <section className="space-y-5">
          {c.days.map((d, di) => (
            <div key={d.id} className="relative rounded-2xl bg-white border border-line shadow-sm overflow-hidden">
              <div className="flex items-start gap-4 p-4 md:p-5 bg-gradient-to-r from-teal-50 to-transparent border-b border-line/60">
                <div className="shrink-0 w-14 h-14 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-500 text-white flex flex-col items-center justify-center shadow">
                  <span className="text-[9px] font-bold uppercase tracking-widest opacity-80">Day</span>
                  <span className="text-xl font-black leading-none">{d.day}</span>
                </div>
                <div className="flex-1 min-w-0">
                  {d.date && <div className="text-[11px] font-semibold text-teal-700 uppercase tracking-wider">{d.date}</div>}
                  <h3 className="font-serif text-xl font-bold text-ink">
                    <EditableText value={d.title} onSave={editable ? (v) => set(updateDay(c, d.id, { title: v })) : undefined} />
                  </h3>
                  <div className="text-sm italic text-ink-soft">
                    <EditableText value={d.theme ?? ''} placeholder="Add a theme" onSave={editable ? (v) => set(updateDay(c, d.id, { theme: v || undefined })) : undefined} />
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 print:hidden">
                  {ai({ kind: 'day', dayId: d.id }, `AI: Day ${d.day}`)}
                  {editable && (
                    <div className="flex gap-1">
                      <IconBtn title="Move day up" disabled={di === 0} onClick={() => set(moveDay(c, di, -1))}><ArrowUp className="w-3.5 h-3.5" /></IconBtn>
                      <IconBtn title="Move day down" disabled={di === c.days.length - 1} onClick={() => set(moveDay(c, di, 1))}><ArrowDown className="w-3.5 h-3.5" /></IconBtn>
                      <IconBtn title="Delete day" danger onClick={() => { if (window.confirm(`Delete Day ${d.day}?`)) set(removeDay(c, d.id)); }}><Trash2 className="w-3.5 h-3.5" /></IconBtn>
                    </div>
                  )}
                </div>
              </div>

              <ol className="relative p-4 md:p-5 pl-6 md:pl-8">
                <span className="absolute left-[2.15rem] md:left-[2.65rem] top-6 bottom-6 w-0.5 bg-gradient-to-b from-teal-300 via-amber-300 to-teal-200" aria-hidden="true" />
                {d.items.map((it, ii) => (
                  <li key={it.id} className="relative flex gap-3 py-2 group">
                    <span className="relative z-10 w-8 h-8 shrink-0 rounded-full bg-white border-2 border-teal-200 flex items-center justify-center text-base shadow-sm" title={it.type}>{ITEM_EMOJI[it.type]}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        {(it.time || editable) && (
                          <span className="text-xs font-bold text-amber-700 tabular-nums">
                            <EditableText value={it.time ?? ''} placeholder="time" onSave={editable ? (v) => set(updateItem(c, d.id, it.id, { time: v || undefined })) : undefined} />
                          </span>
                        )}
                        <span className="font-semibold text-ink">
                          <EditableText value={it.title} onSave={editable ? (v) => set(updateItem(c, d.id, it.id, { title: v })) : undefined} />
                        </span>
                      </div>
                      <div className="text-sm text-ink-soft leading-snug">
                        <EditableText value={it.detail ?? ''} placeholder="Add details" multiline onSave={editable ? (v) => set(updateItem(c, d.id, it.id, { detail: v || undefined })) : undefined} />
                      </div>
                    </div>
                    {editable && (
                      <div className="flex gap-1 items-start opacity-40 group-hover:opacity-100 transition-opacity print:hidden">
                        <select aria-label="Type" value={it.type} onChange={(e) => set(updateItem(c, d.id, it.id, { type: e.target.value as ItemType }))}
                          className="text-xs border border-line rounded-full px-1.5 h-7 bg-white">
                          {ITEM_TYPES.map((t) => <option key={t} value={t}>{ITEM_EMOJI[t]} {t}</option>)}
                        </select>
                        <IconBtn title="Move up" disabled={ii === 0} onClick={() => set(moveItem(c, d.id, ii, -1))}><ArrowUp className="w-3.5 h-3.5" /></IconBtn>
                        <IconBtn title="Move down" disabled={ii === d.items.length - 1} onClick={() => set(moveItem(c, d.id, ii, 1))}><ArrowDown className="w-3.5 h-3.5" /></IconBtn>
                        <IconBtn title="Remove stop" danger onClick={() => set(removeItem(c, d.id, it.id))}><Trash2 className="w-3.5 h-3.5" /></IconBtn>
                      </div>
                    )}
                  </li>
                ))}
                {editable && (
                  <li className="pl-11 pt-1">
                    <button type="button" onClick={() => set(addItem(c, d.id))} className="text-xs font-semibold text-brand flex items-center gap-1"><Plus className="w-3 h-3" /> Add a stop</button>
                  </li>
                )}
              </ol>

              {(d.overnight || d.driveNote || d.tip || editable) && (
                <div className="px-4 md:px-5 pb-4 grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-indigo-50 text-indigo-900 px-3 py-2 flex gap-1.5"><Moon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span><b>Overnight:</b> <EditableText value={d.overnight ?? ''} placeholder="add" onSave={editable ? (v) => set(updateDay(c, d.id, { overnight: v || undefined })) : undefined} /></span></div>
                  <div className="rounded-lg bg-sky-50 text-sky-900 px-3 py-2 flex gap-1.5"><MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span><b>Drive:</b> <EditableText value={d.driveNote ?? ''} placeholder="add" onSave={editable ? (v) => set(updateDay(c, d.id, { driveNote: v || undefined })) : undefined} /></span></div>
                  <div className="rounded-lg bg-amber-50 text-amber-900 px-3 py-2 flex gap-1.5"><Lightbulb className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span><b>Tip:</b> <EditableText value={d.tip ?? ''} placeholder="add" onSave={editable ? (v) => set(updateDay(c, d.id, { tip: v || undefined })) : undefined} /></span></div>
                </div>
              )}
              {editable && (
                <button type="button" onClick={() => set(addDay(c, di))}
                  className="w-full py-1.5 text-[11px] font-semibold text-ink-soft hover:text-brand hover:bg-brand/5 border-t border-dashed border-line flex items-center justify-center gap-1 print:hidden">
                  <Plus className="w-3 h-3" /> Insert a day after Day {d.day}
                </button>
              )}
            </div>
          ))}
          {editable && c.days.length === 0 && (
            <button type="button" onClick={() => set(addDay(c, -1))} className="w-full py-3 rounded-xl border border-dashed border-line text-sm text-brand font-semibold">+ Add the first day</button>
          )}
        </section>

        {/* Inclusions / exclusions */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex justify-between items-center mb-2"><h3 className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Included</h3>{section('inclusions')}</div>
            <ListEditor items={c.inclusions} editable={editable} onChange={(v) => set({ ...c, inclusions: v })} bullet={<Check className="w-4 h-4 text-emerald-600" />} itemClass="text-sm text-ink" />
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4">
            <div className="flex justify-between items-center mb-2"><h3 className="text-xs font-bold uppercase tracking-[0.2em] text-rose-700">Not included</h3>{section('exclusions')}</div>
            <ListEditor items={c.exclusions} editable={editable} onChange={(v) => set({ ...c, exclusions: v })} bullet={<X className="w-4 h-4 text-rose-500" />} itemClass="text-sm text-ink" />
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-line bg-white p-4">
            <div className="flex justify-between items-center mb-2"><h3 className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">🎒 Packing tips</h3>{section('packingTips')}</div>
            <ListEditor items={c.packingTips} editable={editable} onChange={(v) => set({ ...c, packingTips: v })} bullet="•" itemClass="text-sm text-ink" />
          </div>
          <div className="rounded-xl border border-line bg-white p-4">
            <div className="flex justify-between items-center mb-2"><h3 className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">📝 Good to know</h3>{section('notes')}</div>
            <ListEditor items={c.notes} editable={editable} onChange={(v) => set({ ...c, notes: v })} bullet="•" itemClass="text-sm text-ink" />
          </div>
        </section>
      </div>

      <footer className="px-6 md:px-10 py-4 bg-teal-900 text-teal-50 text-sm flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{brand.name}</span>
        <span className="text-teal-200 text-xs">{[brand.phone, brand.email].filter(Boolean).join(' · ')}</span>
      </footer>
    </article>
  );
};
