import { describe, it, expect } from 'vitest';
import { copyWithFallback, pasteOutcome, personalDataWarning, scrubInputs } from '../components/itinerary/wizardLogic';
import { ItineraryInputs } from '../engine/itinerary/types';

const inputs = (o: Partial<ItineraryInputs> = {}): ItineraryInputs => ({ mode: 'form', interests: [], includeGuestName: false, ...o });

const day = (n: number) => ({ day: n, title: `Day ${n} title`, items: [{ title: 'Visit', type: 'sight' }] });
const content = (n: number, extra: Record<string, unknown> = {}) => ({
  schemaVersion: 1, title: 'Kerala', tagline: 't', summary: 's',
  trip: { start: 'Kochi', end: 'Kochi', days: n, nights: n - 1 },
  highlights: [], days: Array.from({ length: n }, (_, i) => day(i + 1)),
  inclusions: [], exclusions: [], packingTips: [], notes: [], ...extra,
});
const fence = (o: unknown) => '```json\n' + JSON.stringify(o) + '\n```';

describe('copyWithFallback', () => {
  it('falls back when clipboard missing', async () => {
    expect(await copyWithFallback('x', undefined)).toBe('fallback');
  });
  it('falls back when writeText throws', async () => {
    expect(await copyWithFallback('x', { writeText: async () => { throw new Error('no'); } })).toBe('fallback');
  });
  it('copies when clipboard works', async () => {
    let got = '';
    expect(await copyWithFallback('hello', { writeText: async (t: string) => { got = t; } })).toBe('copied');
    expect(got).toBe('hello');
  });
});

describe('pasteOutcome', () => {
  it('full reply', () => {
    const r = pasteOutcome(fence(content(3)), 3, inputs({ days: 3, start: 'Kochi' }));
    expect(r.kind).toBe('full');
    expect(r.warnings).toEqual([]);
  });
  it('partial paste reports Day 5, Day 6 missing', () => {
    const c = content(4); c.trip.days = 6;
    const r = pasteOutcome(fence(c), 6, inputs({ days: 6 }));
    expect(r.kind).toBe('partial');
    expect(r.missingDays).toEqual([5, 6]);
  });
  it('prose paste is none with a reason', () => {
    const r = pasteOutcome('Sure! Here is a lovely trip for you.', 3);
    expect(r.kind).toBe('none');
    expect(r.reason).toBeTruthy();
  });
  it('price warning present', () => {
    const r = pasteOutcome(fence(content(2, { inclusions: ['Hotel Rs 5000'] })), 2, inputs({ days: 2 }));
    expect(r.warnings.some((w) => /price/i.test(w))).toBe(true);
  });
});

describe('personalDataWarning', () => {
  it('null when clean', () => {
    expect(personalDataWarning(inputs({ mode: 'text', rawText: '5 days Munnar' }))).toBeNull();
  });
  it('warns for phone and email in free text', () => {
    const w = personalDataWarning(inputs({ mode: 'text', rawText: 'call 9876543210 or a@b.com' }));
    expect(w).toMatch(/phone/i);
    expect(w).toMatch(/email/i);
  });
  it('checks form fields too', () => {
    expect(personalDataWarning(inputs({ mustInclude: 'mail me x@y.in' }))).toMatch(/email/i);
  });
});

describe('scrubInputs', () => {
  it('removes phones and emails so the warning clears', () => {
    const i = scrubInputs(inputs({ mode: 'text', rawText: '5 days, call 9876543210, a@b.com' }));
    expect(personalDataWarning(i)).toBeNull();
    expect(i.rawText).toContain('5 days');
  });
});
