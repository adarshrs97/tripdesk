import { describe, it, expect } from 'vitest';
import { copyWithFallback, pasteOutcome, personalDataWarning, scrubInputs } from '../components/itinerary/wizardLogic';
import { ItineraryInputs, Itinerary, withIds, ItineraryContent } from '../engine/itinerary/types';
import { filterLibrary, canDelete, hashParams, deepLinkDecision } from '../components/itinerary/libraryLogic';
import {
  applyAiReply, whatsappShare, mailtoFor, moveDay, addDay, removeDay, moveItem, addItem, removeItem, undoView, brandFrom,
} from '../components/itinerary/editorLogic';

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

// ---- Task 8: editor logic ----

const ids = (n: number): ItineraryContent => withIds(content(n) as unknown as ItineraryContent);

describe('applyAiReply', () => {
  it('edit day with AI replaces only that day', () => {
    const c = ids(3);
    const target = c.days[1];
    const reply = fence({ replace: 'day', day: 2, data: { day: 2, title: 'Boat ride day', items: [{ title: 'Boat', type: 'activity' }] } });
    const r = applyAiReply(c, { kind: 'day', dayId: target.id }, reply);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.content.days[1].title).toBe('Boat ride day');
    expect(r.content.days[1].id).toBe(target.id);
    expect(r.content.days[0]).toEqual(c.days[0]);
    expect(r.content.days[2]).toEqual(c.days[2]);
  });
  it('reports a deleted day plainly', () => {
    const c = ids(2);
    const reply = fence({ replace: 'day', day: 2, data: { day: 2, title: 'x', items: [] } });
    const r = applyAiReply(c, { kind: 'day', dayId: 'gone' }, reply);
    expect(r).toEqual({ ok: false, message: 'That day no longer exists' });
  });
  it('section patch replaces the section', () => {
    const r = applyAiReply(ids(2), { kind: 'section', section: 'highlights' }, fence({ replace: 'section', section: 'highlights', data: ['A', 'B'] }));
    expect(r.ok && r.content.highlights).toEqual(['A', 'B']);
  });
  it('rejects a full reply for a day scope and a patch for whole', () => {
    const c = ids(2);
    expect(applyAiReply(c, { kind: 'day', dayId: c.days[0].id }, fence(content(2))).ok).toBe(false);
    expect(applyAiReply(c, { kind: 'whole' }, fence({ replace: 'section', section: 'notes', data: [] })).ok).toBe(false);
  });
  it('whole reply replaces content and may change day count, with ids', () => {
    const r = applyAiReply(ids(2), { kind: 'whole' }, fence(content(4)));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.content.days).toHaveLength(4); expect(r.content.days.every((d) => d.id && d.items.every((i) => i.id))).toBe(true); }
  });
  it('unreadable text gives a message', () => {
    const r = applyAiReply(ids(1), { kind: 'whole' }, 'hello');
    expect(r.ok).toBe(false);
  });
});

describe('undoView', () => {
  it('shows the Undo button only when there is history', () => {
    expect(undoView({ history: [] } as never)).toBe(false);
    expect(undoView({ history: [ids(1)] } as never)).toBe(true);
  });
});

describe('whatsappShare', () => {
  it('whatsapp button copies part 1 of n', () => {
    const parts = ['one & two (1/2)', 'three (2/2)'];
    const r = whatsappShare(parts, 0);
    expect(r.text).toBe(parts[0]);
    expect(r.url).toBe('https://wa.me/?text=' + encodeURIComponent(parts[0]));
    expect(r.next).toBe(1);
    expect(r.label).toBe('Copied part 1 of 2');
    expect(whatsappShare(parts, 1).next).toBeNull();
  });
});

describe('mailtoFor', () => {
  it('encodes short bodies into the link', () => {
    const r = mailtoFor('Kerala & more', 'Hi\nthere');
    expect(r.copyBody).toBe(false);
    expect(r.href).toBe(`mailto:?subject=${encodeURIComponent('Kerala & more')}&body=${encodeURIComponent('Hi\nthere')}`);
  });
  it('copies long bodies instead', () => {
    const r = mailtoFor('S', 'x'.repeat(2000));
    expect(r.copyBody).toBe(true);
    expect(r.href).toBe(`mailto:?subject=S&body=${encodeURIComponent('Body copied — paste it here')}`);
  });
});

describe('day and item helpers', () => {
  it('moveDay swaps, renumbers and keeps ids', () => {
    const c = ids(3);
    const m = moveDay(c, 0, 1);
    expect(m.days.map((d) => d.id)).toEqual([c.days[1].id, c.days[0].id, c.days[2].id]);
    expect(m.days.map((d) => d.day)).toEqual([1, 2, 3]);
    expect(moveDay(c, 0, -1)).toBe(c);
  });
  it('addDay / removeDay renumber and keep trip counts', () => {
    const c = ids(2);
    const a = addDay(c, 0);
    expect(a.days).toHaveLength(3);
    expect(a.days[1].id).toBeTruthy();
    expect(a.days.map((d) => d.day)).toEqual([1, 2, 3]);
    expect(a.trip.days).toBe(3);
    expect(a.days[0].id).toBe(c.days[0].id);
    const r = removeDay(a, a.days[0].id);
    expect(r.days.map((d) => d.day)).toEqual([1, 2]);
    expect(r.trip.days).toBe(2);
    expect(r.trip.nights).toBe(1);
  });
  it('item helpers keep ids', () => {
    const c = ids(1);
    const d = c.days[0].id;
    const a = addItem(c, d);
    expect(a.days[0].items).toHaveLength(2);
    const firstId = a.days[0].items[0].id;
    const m = moveItem(a, d, 0, 1);
    expect(m.days[0].items[1].id).toBe(firstId);
    const r = removeItem(m, d, firstId);
    expect(r.days[0].items.map((i) => i.id)).not.toContain(firstId);
  });
});

describe('brandFrom', () => {
  it('maps supplier profile', () => {
    expect(brandFrom({ tradeName: 'X', phone: '1', email: '', logoUrl: undefined } as never)).toEqual({ name: 'X', phone: '1', email: undefined, logoUrl: undefined });
  });
});


const lib = (o: Partial<Itinerary> & { places?: string[] } = {}): Itinerary => {
  const { places, ...rest } = o;
  const c = content(2);
  if (places) { c.days[0].title = places[0]; (c.days[0] as any).overnight = places[1]; c.days[1].items = [{ title: places[2] ?? 'Visit', type: 'sight' }] as never; }
  return { id: 'i' + Math.random(), number: 'IT-0001', title: 'Kerala', status: 'draft', supplierId: 's', inputs: inputs(), content: c as never, tags: [], isTemplate: false, history: [], createdAt: '', updatedAt: '', ...rest };
};

describe('filterLibrary', () => {
  const a = lib({ number: 'IT-0001', title: 'Kerala classic', places: ['Munnar tea trail', 'Thekkady', 'Periyar boat'], tags: ['honeymoon'], quoteId: 'q1' });
  const b = lib({ number: 'IT-0002', title: 'Goa beaches', status: 'sent', isTemplate: true, content: null });
  const all = [a, b];
  it('library search matches place in days', () => {
    expect(filterLibrary(all, { query: 'munnar' })).toEqual([a]);
    expect(filterLibrary(all, { query: 'thekkady' })).toEqual([a]);
    expect(filterLibrary(all, { query: 'periyar' })).toEqual([a]);
  });
  it('matches title, number and tags', () => {
    expect(filterLibrary(all, { query: 'goa' })).toEqual([b]);
    expect(filterLibrary(all, { query: 'it-0002' })).toEqual([b]);
    expect(filterLibrary(all, { query: 'HONEYMOON' })).toEqual([a]);
  });
  it('filters status, templates and linked', () => {
    expect(filterLibrary(all, { query: '', status: 'sent' })).toEqual([b]);
    expect(filterLibrary(all, { query: '', templatesOnly: true })).toEqual([b]);
    expect(filterLibrary(all, { query: '', linked: true })).toEqual([a]);
    expect(filterLibrary(all, { query: '  ' })).toHaveLength(2);
  });
});

describe('canDelete', () => {
  it('delete hidden for staff', () => {
    expect(canDelete('admin')).toBe(true);
    expect(canDelete('staff')).toBe(false);
    expect(canDelete(undefined)).toBe(false);
  });
});

describe('hashParams', () => {
  it('reads query params from the hash', () => {
    expect(hashParams('#itineraries?open=abc&quote=q').get('open')).toBe('abc');
    expect(hashParams('#itineraries').get('open')).toBeNull();
  });
});

describe('deepLinkDecision', () => {
  it('refuses another company, asks when dirty, otherwise goes', () => {
    expect(deepLinkDecision({ supplierId: 'a', activeSupplierId: 'b', dirty: false })).toBe('wrong-company');
    expect(deepLinkDecision({ supplierId: 'a', activeSupplierId: 'b', dirty: true })).toBe('wrong-company');
    expect(deepLinkDecision({ supplierId: 'a', activeSupplierId: 'a', dirty: true })).toBe('confirm');
    expect(deepLinkDecision({ supplierId: 'a', activeSupplierId: 'a', dirty: false })).toBe('go');
  });
});
