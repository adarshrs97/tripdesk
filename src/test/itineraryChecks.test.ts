import { describe, it, expect } from 'vitest';
import { checkAgainstInputs, stripPrices, applyPatch, pushHistory } from '../engine/itinerary/checks';
import { ItineraryContent, ItineraryInputs, withIds } from '../engine/itinerary/types';

const mk = (n: number): ItineraryContent => withIds({
  schemaVersion: 1, title: 'T', tagline: 'tag', summary: 'sum',
  trip: { start: 'Kochi', end: 'Munnar', days: n, nights: n - 1 },
  highlights: ['a'], inclusions: ['i'], exclusions: ['e'], packingTips: ['p'], notes: ['n'],
  days: Array.from({ length: n }, (_, k) => ({
    id: '', day: k + 1, date: `2026-01-0${k + 1}`, title: `Day ${k + 1}`,
    items: [{ id: '', title: `item ${k + 1}`, type: 'sight' as const }],
  })),
});
const inputs: ItineraryInputs = { mode: 'form', interests: [], includeGuestName: false, days: 3, startDate: '2026-01-01', start: 'Kochi', end: 'Munnar' };

describe('checkAgainstInputs', () => {
  it('passes a matching itinerary', () => {
    expect(checkAgainstInputs(mk(3), inputs)).toEqual([]);
  });
  it('warns on day count mismatch', () => {
    expect(checkAgainstInputs(mk(2), inputs).some((w) => /day/i.test(w))).toBe(true);
  });
  it('warns on start date, start and end mismatch', () => {
    const c = mk(3);
    c.days[0].date = '2026-02-01';
    c.trip.start = 'Goa'; c.trip.end = 'Delhi';
    expect(checkAgainstInputs(c, inputs)).toHaveLength(3);
  });
  it('matches places case-insensitively by containment', () => {
    const c = mk(3); c.trip.start = 'KOCHI airport';
    expect(checkAgainstInputs(c, inputs)).toEqual([]);
  });
  it('warns on price text', () => {
    const c = mk(3); c.days[1].items[0].detail = 'Entry Rs. 500';
    expect(checkAgainstInputs(c, inputs).some((w) => /price/i.test(w))).toBe(true);
  });
});

describe('stripPrices', () => {
  it('removes price text everywhere', () => {
    const c = mk(3); c.summary = 'Only ₹5,000 total'; c.days[0].items[0].detail = 'Fee INR 200 here';
    const out = stripPrices(c);
    expect(JSON.stringify(out)).not.toMatch(/₹|INR/);
    expect(out.days[0].id).toBe(c.days[0].id);
  });
});

describe('applyPatch', () => {
  it('replaces by id after reorder', () => {
    const c = mk(3);
    const target = c.days[0];
    const reordered = { ...c, days: [c.days[2], c.days[1], c.days[0]] };
    const out = applyPatch(reordered, { replace: 'day', day: 1, data: { id: '', day: 1, title: 'New', items: [{ id: '', title: 'x', type: 'free' }] } }, { dayId: target.id });
    const hit = out.days.find((d) => d.id === target.id)!;
    expect(hit.title).toBe('New');
    expect(hit.items[0].id).toBeTruthy();
    expect(out.days[2].id).toBe(target.id);
  });
  it('throws for deleted day', () => {
    expect(() => applyPatch(mk(2), { replace: 'day', day: 1, data: mk(1).days[0] }, { dayId: 'nope' })).toThrow('That day no longer exists');
  });
  it('replaces list and summary sections', () => {
    const c = mk(1);
    expect(applyPatch(c, { replace: 'section', section: 'notes', data: ['z'] }, {}).notes).toEqual(['z']);
    expect(applyPatch(c, { replace: 'section', section: 'summary', data: 'new' }, {}).summary).toBe('new');
  });
  it('rejects wrong section shape', () => {
    const c = mk(1);
    expect(() => applyPatch(c, { replace: 'section', section: 'notes', data: 'str' }, {})).toThrow(Error);
    expect(() => applyPatch(c, { replace: 'section', section: 'notes', data: [1] }, {})).toThrow(Error);
    expect(() => applyPatch(c, { replace: 'section', section: 'summary', data: ['x'] }, {})).toThrow(Error);
  });
});

describe('pushHistory', () => {
  it('history capped at 10, newest first', () => {
    let h: ItineraryContent[] = [];
    for (let i = 0; i < 12; i++) h = pushHistory(h, { ...mk(1), title: `v${i}` });
    expect(h).toHaveLength(10);
    expect(h[0].title).toBe('v11');
    expect(h[9].title).toBe('v2');
  });
});
