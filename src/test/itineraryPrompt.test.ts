import { describe, it, expect } from 'vitest';
import {
  PROMPT_VERSION, buildCreatePrompt, buildEditPrompt, buildContinuePrompt, buildFixPrompt,
  findPersonalData, removePersonalData,
} from '../engine/itinerary/prompt';
import { ItineraryContent, ItineraryInputs, withIds } from '../engine/itinerary/types';

const company = { name: 'Star City Tours', phone: '+91 99999 11111' };
const inputs = (o: Partial<ItineraryInputs> = {}): ItineraryInputs => ({
  mode: 'form', start: 'Kochi', end: 'Kochi', days: 4, adults: 2, interests: ['nature'],
  includeGuestName: false, guestName: 'Ravi Menon', ...o,
});
const content = (): ItineraryContent => withIds({
  schemaVersion: 1, title: 'T', tagline: 'tg', summary: 's',
  trip: { start: 'Kochi', end: 'Kochi', days: 2, nights: 1 },
  highlights: ['h'],
  days: [
    { id: '', day: 1, title: 'A', items: [{ id: '', title: 'x', type: 'sight' }] },
    { id: '', day: 2, title: 'B', items: [{ id: '', title: 'y', type: 'meal' }] },
  ],
  inclusions: [], exclusions: [], packingTips: [], notes: [],
});

describe('itinerary prompts', () => {
  it('has a version', () => expect(PROMPT_VERSION).toBe(1));

  it('create prompt omits guest name unless ticked', () => {
    expect(buildCreatePrompt(inputs(), company)).not.toContain('Ravi Menon');
    expect(buildCreatePrompt(inputs({ includeGuestName: true }), company)).toContain('Ravi Menon');
  });

  it('create prompt contains schema and "only one"', () => {
    const p = buildCreatePrompt(inputs(), company);
    expect(p).toContain('schemaVersion');
    expect(p).toContain('only one');
    expect(p).toContain('Star City Tours');
    expect(p).not.toContain('99999');
  });

  it('create prompt never contains ₹ or digits from a phone in inputs', () => {
    const p = buildCreatePrompt(inputs({ mustInclude: 'call 9876543210 or a@b.com', rawText: 'x' }), company);
    expect(p).not.toContain('₹');
    expect(buildCreatePrompt(inputs({ mode: 'text', rawText: 'budget ₹5,000 call 98765 43210' }), company)).not.toMatch(/₹|5,000|98765/);
    expect(p).not.toContain('9876543210');
    expect(p).not.toContain('a@b.com');
  });

  it('findPersonalData finds +91 98765 43210 and a@b.com', () => {
    const r = findPersonalData('ring +91 98765 43210 or a@b.com today');
    expect(r.phones).toEqual(['+91 98765 43210']);
    expect(r.emails).toEqual(['a@b.com']);
    expect(findPersonalData('4 days, 2 nights, 12 km')).toEqual({ phones: [], emails: [] });
  });

  it('removePersonalData strips both', () => {
    expect(removePersonalData('ring +91 98765 43210 or a@b.com')).not.toMatch(/98765|@/);
  });

  it('day edit prompt asks for replace:"day" and strips ids', () => {
    const c = content();
    const p = buildEditPrompt(c, { kind: 'day', dayId: c.days[1].id }, 'more relaxed, call 9876543210');
    expect(p).toContain('"replace": "day"');
    expect(p).toMatch(/"replace": "day",\s*"day": 2,/);
    expect(p).not.toContain(c.days[0].id);
    expect(p).not.toContain('9876543210');
  });

  it('section and whole edit prompts', () => {
    const c = content();
    expect(buildEditPrompt(c, { kind: 'section', section: 'notes' }, 'shorter')).toContain('"section": "notes"');
    const w = buildEditPrompt(c, { kind: 'whole' }, 'shorter');
    expect(w).toContain('only one');
    expect(w).not.toContain('"replace"');
  });

  it('continue and fix prompts', () => {
    expect(buildContinuePrompt(content(), [3, 4])).toContain('3, 4');
    expect(buildFixPrompt()).toContain('only one');
  });

  it('edit and continue prompts scrub content strings', () => {
    const c = content();
    c.days[0].items[0].detail = 'ask Raj on 9876543210';
    c.notes = ['Cab costs ₹500 extra, Rs. 1,200 more'];
    const e = buildEditPrompt(c, { kind: 'whole' }, 'x');
    const k = buildContinuePrompt(c, [3]);
    for (const p of [e, k, buildEditPrompt(c, { kind: 'day', dayId: c.days[0].id }, 'x')]) {
      expect(p.match(/9876543210|₹|500|1,200/)?.[0] ?? null).toBeNull();
    }
  });

  it('unknown dayId throws', () => {
    expect(() => buildEditPrompt(content(), { kind: 'day', dayId: 'nope' }, 'x')).toThrow('That day no longer exists');
  });

  it('phone matcher leaves dates and counts alone', () => {
    expect(removePersonalData('arrive 2026-12-05 25 pax')).toBe('arrive 2026-12-05 25 pax');
    expect(removePersonalData('9876543210 2 adults')).toBe('2 adults');
    expect(findPersonalData('+91 98765 43210').phones).toEqual(['+91 98765 43210']);
  });

  it('phone matcher catches common Indian forms fully', () => {
    for (const f of ['919876543210', '09876543210', '98765.43210', '(98765) 43210', '0484 2345 678', '91 98765 43210', '+91-98765-43210', '0484-2345678']) {
      expect(removePersonalData(`call ${f} now`), f).toBe('call now');
      expect(findPersonalData(f).phones, f).toEqual([f]);
    }
    expect(removePersonalData('arrive 2026-12-05 25 pax')).toBe('arrive 2026-12-05 25 pax');
  });

  it('fix prompt matches kind', () => {
    expect(buildFixPrompt()).toContain('schemaVersion');
    expect(buildFixPrompt('day')).toContain('"replace": "day"');
    expect(buildFixPrompt('section')).toContain('"replace": "section"');
  });
});
