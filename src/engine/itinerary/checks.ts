// Reply checks, patch application and edit history for the itinerary builder.
import { PRICE_RE } from './prompt';
import { ItineraryPatch } from './reader';
import { ItineraryContent, ItineraryInputs, SectionKey, withIds } from './types';

const LIST_SECTIONS: SectionKey[] = ['highlights', 'inclusions', 'exclusions', 'packingTips', 'notes'];
const HISTORY_MAX = 10;

const hasPrice = (s: string | undefined) => !!s && s.search(PRICE_RE) >= 0;
const noPrice = (s: string) => s.replace(PRICE_RE, '').replace(/[ \t]{2,}/g, ' ').trim();
const noPriceOpt = (s: string | undefined) => (s === undefined ? s : noPrice(s));

function allTexts(c: ItineraryContent): string[] {
  const out = [c.title, c.tagline, c.summary, ...c.highlights, ...c.inclusions, ...c.exclusions, ...c.packingTips, ...c.notes];
  for (const d of c.days) {
    out.push(d.title, d.theme ?? '', d.overnight ?? '', d.driveNote ?? '', d.tip ?? '');
    for (const i of d.items) out.push(i.title, i.detail ?? '');
  }
  return out;
}

export function checkAgainstInputs(c: ItineraryContent, inputs: ItineraryInputs): string[] {
  const w: string[] = [];
  if (inputs.days !== undefined && c.days.length !== inputs.days) {
    w.push(`The itinerary has ${c.days.length} days but you asked for ${inputs.days}.`);
  }
  if (inputs.startDate && c.days[0]?.date && c.days[0].date !== inputs.startDate) {
    w.push(`The first day is dated ${c.days[0].date} but the trip starts on ${inputs.startDate}.`);
  }
  const differs = (got: string, want?: string) => !!want && !got.toLowerCase().includes(want.trim().toLowerCase());
  if (differs(c.trip.start, inputs.start)) w.push(`The trip starts at "${c.trip.start}" but you asked for "${inputs.start}".`);
  if (differs(c.trip.end, inputs.end)) w.push(`The trip ends at "${c.trip.end}" but you asked for "${inputs.end}".`);
  if (allTexts(c).some(hasPrice)) w.push('The itinerary contains price text. Prices should not appear; use Remove prices.');
  return w;
}

export function stripPrices(c: ItineraryContent): ItineraryContent {
  const list = (a: string[]) => a.map(noPrice);
  return {
    ...c,
    title: noPrice(c.title), tagline: noPrice(c.tagline), summary: noPrice(c.summary),
    highlights: list(c.highlights), inclusions: list(c.inclusions), exclusions: list(c.exclusions),
    packingTips: list(c.packingTips), notes: list(c.notes),
    days: c.days.map((d) => ({
      ...d,
      title: noPrice(d.title), theme: noPriceOpt(d.theme), overnight: noPriceOpt(d.overnight),
      driveNote: noPriceOpt(d.driveNote), tip: noPriceOpt(d.tip),
      items: d.items.map((i) => ({ ...i, title: noPrice(i.title), detail: noPriceOpt(i.detail) })),
    })),
  };
}

export function applyPatch(c: ItineraryContent, patch: ItineraryPatch, target: { dayId?: string }): ItineraryContent {
  if (patch.replace === 'day') {
    const idx = c.days.findIndex((d) => d.id === target.dayId);
    if (idx < 0) throw new Error('That day no longer exists');
    const keep = c.days[idx];
    const filled = withIds({ ...c, days: [{ ...patch.data, id: keep.id }] }).days[0];
    return { ...c, days: c.days.map((d, i) => (i === idx ? filled : d)) };
  }
  const { section, data } = patch;
  if (section === 'summary') {
    if (typeof data !== 'string') throw new Error('The summary must be text');
    return { ...c, summary: data };
  }
  if (!LIST_SECTIONS.includes(section) || !Array.isArray(data) || !data.every((x) => typeof x === 'string')) {
    throw new Error(`The ${section} section must be a list of text`);
  }
  return { ...c, [section]: data as string[] };
}

/** Newest first, capped at 10. */
export function pushHistory(history: ItineraryContent[], prev: ItineraryContent): ItineraryContent[] {
  return [prev, ...history].slice(0, HISTORY_MAX);
}
