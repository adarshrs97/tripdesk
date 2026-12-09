// Pure helpers for the itinerary editor, Edit with AI dialog and share bar (unit-tested).
import type { SupplierProfile } from '../../types';
import { applyPatch } from '../../engine/itinerary/checks';
import { readClaudeReply } from '../../engine/itinerary/reader';
import type { RenderBrand } from '../../engine/itinerary/render';
import { Itinerary, ItineraryContent, ItineraryDay, ItineraryItem, SectionKey, withIds } from '../../engine/itinerary/types';

export type EditScope = { kind: 'whole' } | { kind: 'day'; dayId: string } | { kind: 'section'; section: SectionKey };

export type AiReplyResult = { ok: true; content: ItineraryContent } | { ok: false; message: string };

/** Reads Claude's reply for an Edit with AI request and applies it to the content. */
export function applyAiReply(content: ItineraryContent, scope: EditScope, replyText: string): AiReplyResult {
  const r = readClaudeReply(replyText);
  if (r.ok === 'none') return { ok: false, message: r.reason };
  if (scope.kind === 'whole') {
    if (r.ok === 'patch') return { ok: false, message: 'Claude sent only part of the itinerary. Ask it to send the full itinerary.' };
    return { ok: true, content: withIds(r.content) };
  }
  if (r.ok !== 'patch') {
    return { ok: false, message: scope.kind === 'day'
      ? 'Claude sent the whole itinerary instead of just this day. Ask it to send only the day.'
      : 'Claude sent the whole itinerary instead of just this section. Ask it to send only the section.' };
  }
  const p = r.patch;
  if (scope.kind === 'day' && p.replace !== 'day') return { ok: false, message: 'Claude sent a section, not a day. Ask it to send only the day.' };
  if (scope.kind === 'section' && (p.replace !== 'section' || p.section !== scope.section)) {
    return { ok: false, message: `Claude did not send the "${scope.section}" section. Ask it again.` };
  }
  try {
    return { ok: true, content: applyPatch(content, p, { dayId: scope.kind === 'day' ? scope.dayId : undefined }) };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }
}

export function undoView(it: Pick<Itinerary, 'history'>): boolean {
  return it.history.length > 0;
}

/** Text to copy and wa.me link for WhatsApp part `index`; `next` is the follow-up part index or null. */
export function whatsappShare(parts: string[], index: number): { text: string; url: string; next: number | null; label: string } {
  const text = parts[index] ?? '';
  return {
    text,
    url: 'https://wa.me/?text=' + encodeURIComponent(text),
    next: index + 1 < parts.length ? index + 1 : null,
    label: parts.length > 1 ? `Copied part ${index + 1} of ${parts.length}` : 'Copied',
  };
}

export const MAILTO_BODY_LIMIT = 1800;
export const BODY_COPIED_NOTE = 'Body copied — paste it here';

/** mailto link; long bodies are copied to the clipboard instead (mail apps cut long links). */
export function mailtoFor(subject: string, body: string): { href: string; copyBody: boolean } {
  const copyBody = body.length > MAILTO_BODY_LIMIT;
  return {
    href: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(copyBody ? BODY_COPIED_NOTE : body)}`,
    copyBody,
  };
}

export function brandFrom(s: Pick<SupplierProfile, 'tradeName' | 'phone' | 'email' | 'logoUrl'>): RenderBrand {
  return { name: s.tradeName, phone: s.phone || undefined, email: s.email || undefined, logoUrl: s.logoUrl || undefined };
}

function swap<T>(arr: T[], i: number, dir: number): T[] | null {
  const j = i + dir;
  if (i < 0 || i >= arr.length || j < 0 || j >= arr.length) return null;
  const out = arr.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

function withDays(c: ItineraryContent, days: ItineraryDay[]): ItineraryContent {
  const renumbered = days.map((d, i) => ({ ...d, day: i + 1 }));
  return { ...c, days: renumbered, trip: { ...c.trip, days: renumbered.length, nights: Math.max(0, renumbered.length - 1) } };
}

export function moveDay(c: ItineraryContent, index: number, dir: -1 | 1): ItineraryContent {
  const d = swap(c.days, index, dir);
  return d ? withDays(c, d) : c;
}

/** Inserts a blank day after `afterIndex` (-1 = at the start). */
export function addDay(c: ItineraryContent, afterIndex: number): ItineraryContent {
  const blank: ItineraryDay = { id: crypto.randomUUID(), day: 0, title: 'New day', items: [] };
  const days = c.days.slice();
  days.splice(afterIndex + 1, 0, blank);
  return withDays(c, days);
}

export function removeDay(c: ItineraryContent, dayId: string): ItineraryContent {
  return withDays(c, c.days.filter((d) => d.id !== dayId));
}

export function updateDay(c: ItineraryContent, dayId: string, patch: Partial<ItineraryDay>): ItineraryContent {
  return { ...c, days: c.days.map((d) => (d.id === dayId ? { ...d, ...patch, id: d.id } : d)) };
}

function mapItems(c: ItineraryContent, dayId: string, f: (items: ItineraryItem[]) => ItineraryItem[]): ItineraryContent {
  return { ...c, days: c.days.map((d) => (d.id === dayId ? { ...d, items: f(d.items) } : d)) };
}

export function moveItem(c: ItineraryContent, dayId: string, index: number, dir: -1 | 1): ItineraryContent {
  const day = c.days.find((d) => d.id === dayId);
  const moved = day && swap(day.items, index, dir);
  return moved ? mapItems(c, dayId, () => moved) : c;
}

export function addItem(c: ItineraryContent, dayId: string): ItineraryContent {
  return mapItems(c, dayId, (items) => [...items, { id: crypto.randomUUID(), title: 'New stop', type: 'sight' }]);
}

export function removeItem(c: ItineraryContent, dayId: string, itemId: string): ItineraryContent {
  return mapItems(c, dayId, (items) => items.filter((i) => i.id !== itemId));
}

export function updateItem(c: ItineraryContent, dayId: string, itemId: string, patch: Partial<ItineraryItem>): ItineraryContent {
  return mapItems(c, dayId, (items) => items.map((i) => (i.id === itemId ? { ...i, ...patch, id: i.id } : i)));
}
