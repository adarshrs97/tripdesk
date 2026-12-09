// Tolerant reader for the JSON that Claude returns when pasted back into the app.
import { ItemType, ItineraryContent, ItineraryDay, ItineraryItem, SectionKey, withIds } from './types';

export type ItineraryPatch =
  | { replace: 'day'; day: number; data: ItineraryDay }
  | { replace: 'section'; section: SectionKey; data: unknown };

export type ReadResult =
  | { ok: 'full'; content: ItineraryContent }
  | { ok: 'partial'; content: ItineraryContent; missingDays: number[]; expectedDays: number }
  | { ok: 'patch'; patch: ItineraryPatch }
  | { ok: 'none'; reason: string };

const SECTIONS: SectionKey[] = ['highlights', 'inclusions', 'exclusions', 'packingTips', 'notes', 'summary'];
const ITEM_TYPES: ItemType[] = ['travel', 'sight', 'meal', 'activity', 'stay', 'free'];

const NOT_FOUND = 'No itinerary found in what you pasted.';
const UNREADABLE = 'No itinerary could be read from what you pasted. Ask Claude to send the full JSON again.';

/** Candidate JSON texts, most likely first. */
function candidates(text: string): string[] {
  const out: string[] = [];
  const opener = /```json[^\S\n]*\n?/gi;
  let m: RegExpExecArray | null;
  let last: RegExpExecArray | null = null;
  while ((m = opener.exec(text))) last = m;
  if (last) {
    const rest = text.slice(last.index + last[0].length);
    const close = rest.indexOf('```');
    out.push(close >= 0 ? rest.slice(0, close) : rest);
  }
  const first = text.indexOf('{');
  if (first >= 0) {
    const end = text.lastIndexOf('}');
    if (end > first) out.push(text.slice(first, end + 1));
    out.push(text.slice(first));
  }
  return out;
}

/** Straighten smart double quotes used as delimiters and drop trailing commas (string-aware). */
function clean(s: string): string {
  let out = '';
  let inStr = false;
  let smart = false; // current string was opened by a smart quote
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (c === '\\') { out += c + (s[++i] ?? ''); continue; }
      if (c === '"' || (smart && c === '”')) { inStr = false; out += '"'; continue; }
      out += c;
      continue;
    }
    if (c === '"' || c === '“' || c === '”') { inStr = true; smart = c !== '"'; out += '"'; continue; }
    if (c === ',') {
      let j = i + 1;
      while (j < s.length && /\s/.test(s[j])) j++;
      if (s[j] === '}' || s[j] === ']') continue;
    }
    out += c;
  }
  return out;
}

interface Frame { ch: '{' | '['; key: string | null; start: number }

/** Closes a cut-off document. Drops the last incomplete day when the cut is inside days. */
function repair(s: string): string | null {
  const stack: Frame[] = [];
  let inStr = false;
  let strStart = -1;
  let pendingKey: string | null = null;
  const keyStack: (string | null)[] = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') {
        inStr = false;
        let j = i + 1;
        while (j < s.length && /\s/.test(s[j])) j++;
        const top = stack[stack.length - 1];
        if (s[j] === ':' && top?.ch === '{') keyStack[stack.length - 1] = s.slice(strStart + 1, i);
      }
      continue;
    }
    if (c === '"') { inStr = true; strStart = i; continue; }
    if (c === '{' || c === '[') {
      const parent = stack[stack.length - 1];
      pendingKey = parent?.ch === '{' ? (keyStack[stack.length - 1] ?? null) : null;
      stack.push({ ch: c, key: pendingKey, start: i });
      keyStack[stack.length - 1] = null;
    } else if (c === '}' || c === ']') {
      stack.pop();
      keyStack.length = stack.length;
    }
  }
  if (stack.length === 0) return null;

  let body = s;
  let frames = stack;
  if (frames.length >= 3 && frames[1].ch === '[' && frames[1].key === 'days') {
    body = s.slice(0, frames[2].start);
    frames = frames.slice(0, 2);
  } else if (inStr) {
    body += '"';
  }
  body = body.replace(/\s+$/, '');
  // A cut inside an object key leaves a lone string in key position: drop it.
  if (frames[frames.length - 1].ch === '{') body = body.replace(/([{,])\s*"(?:[^"\\]|\\.)*"$/, '$1');
  // Remove a dangling `"key":`, a lone key, or trailing comma left by the cut.
  body = body.replace(/,?\s*"(?:[^"\\]|\\.)*"\s*:\s*$/, '').replace(/,\s*$/, '');
  for (let i = frames.length - 1; i >= 0; i--) body += frames[i].ch === '{' ? '}' : ']';
  return body;
}

function parseLoose(s: string): unknown | undefined {
  const attempts = [() => s, () => clean(s), () => { const r = repair(clean(s)); return r ?? ''; }];
  for (const a of attempts) {
    const t = a();
    if (!t) continue;
    try { return JSON.parse(t); } catch { /* next */ }
  }
  return undefined;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') as string[] : []);

function normItem(v: unknown): ItineraryItem | null {
  if (!isObj(v) || typeof v.title !== 'string') return null;
  const type = ITEM_TYPES.includes(v.type as ItemType) ? (v.type as ItemType) : 'activity';
  const item: ItineraryItem = { id: typeof v.id === 'string' ? v.id : '', title: v.title, type };
  if (typeof v.time === 'string') item.time = v.time;
  if (typeof v.detail === 'string') item.detail = v.detail;
  return item;
}

function normDay(v: unknown, index: number): ItineraryDay | null {
  if (!isObj(v)) return null;
  const items = Array.isArray(v.items) ? v.items.map(normItem).filter((i): i is ItineraryItem => !!i) : [];
  const day: ItineraryDay = {
    ...(v as object),
    id: typeof v.id === 'string' ? v.id : '',
    day: typeof v.day === 'number' ? v.day : index + 1,
    title: typeof v.title === 'string' ? v.title : `Day ${index + 1}`,
    items,
  } as ItineraryDay;
  return day;
}

function normContent(v: Record<string, unknown>): ItineraryContent | null {
  if (!Array.isArray(v.days)) return null;
  const days = v.days.map(normDay).filter((d): d is ItineraryDay => !!d);
  if (days.length === 0) return null;
  const t = isObj(v.trip) ? v.trip : {};
  const str = (x: unknown, d = '') => (typeof x === 'string' ? x : d);
  const num = (x: unknown, d: number) => (typeof x === 'number' ? x : d);
  const trip: ItineraryContent['trip'] = {
    start: str(t.start),
    end: str(t.end),
    days: num(t.days, days.length),
    nights: num(t.nights, Math.max(0, num(t.days, days.length) - 1)),
  };
  if (typeof t.groupSize === 'number') trip.groupSize = t.groupSize;
  if (typeof t.vehicle === 'string') trip.vehicle = t.vehicle;
  return {
    schemaVersion: 1,
    title: str(v.title, 'Untitled itinerary'),
    tagline: str(v.tagline),
    summary: str(v.summary),
    trip,
    highlights: strArr(v.highlights),
    days,
    inclusions: strArr(v.inclusions),
    exclusions: strArr(v.exclusions),
    packingTips: strArr(v.packingTips),
    notes: strArr(v.notes),
  };
}

export function readClaudeReply(text: string, expectedDays?: number): ReadResult {
  if (!text || text.indexOf('{') < 0) return { ok: 'none', reason: NOT_FOUND };
  let parsed: unknown;
  for (const c of candidates(text)) {
    const p = parseLoose(c);
    if (isObj(p)) { parsed = p; break; }
  }
  if (!isObj(parsed)) return { ok: 'none', reason: UNREADABLE };

  if (parsed.replace === 'day' && isObj(parsed.data)) {
    const d = normDay(parsed.data, 0);
    if (d) {
      const day = typeof parsed.day === 'number' ? parsed.day : d.day;
      d.day = day;
      const stub = withIds({ days: [d] } as unknown as ItineraryContent);
      return { ok: 'patch', patch: { replace: 'day', day, data: stub.days[0] } };
    }
  }
  if (parsed.replace === 'section' && SECTIONS.includes(parsed.section as SectionKey) && 'data' in parsed) {
    return { ok: 'patch', patch: { replace: 'section', section: parsed.section as SectionKey, data: parsed.data } };
  }

  const content = normContent(parsed);
  if (!content) return { ok: 'none', reason: UNREADABLE };
  const withId = withIds(content);
  const expected = expectedDays ?? (isObj(parsed.trip) && typeof parsed.trip.days === 'number' ? parsed.trip.days : withId.days.length);
  const have = new Set(withId.days.map((d) => d.day));
  const missingDays: number[] = [];
  for (let n = 1; n <= expected; n++) if (!have.has(n)) missingDays.push(n);
  if (missingDays.length) return { ok: 'partial', content: withId, missingDays, expectedDays: expected };
  return { ok: 'full', content: withId };
}
