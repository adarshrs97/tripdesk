import { describe, it, expect } from 'vitest';
import { readClaudeReply } from '../engine/itinerary/reader';
import { withIds, stripIds, INTEREST_OPTIONS, ItineraryContent } from '../engine/itinerary/types';

const sample = (): ItineraryContent => ({
  schemaVersion: 1,
  title: 'Kerala Escape',
  tagline: 'Hills and backwaters',
  summary: 'A week in God\'s own country.',
  trip: { start: 'Kochi', end: 'Kochi', days: 2, nights: 1 },
  highlights: ['Munnar tea gardens'],
  days: [
    {
      day: 1,
      title: 'Kochi to Munnar',
      items: [
        { time: '09:00', title: 'Depart Kochi', type: 'travel' },
        { title: 'Tea museum', type: 'sight' },
      ],
    },
    { day: 2, title: 'Munnar', driveNote: '2h', items: [{ title: 'Free time', type: 'free' }] },
  ] as any,
  inclusions: ['Vehicle'],
  exclusions: ['Entry tickets'],
  packingTips: ['Light woollens'],
  notes: ['Subject to weather'],
});

describe('itinerary types', () => {
  it('exposes interest options', () => {
    expect(INTEREST_OPTIONS).toEqual(['nature', 'temples', 'adventure', 'honeymoon', 'family', 'food', 'backwaters', 'wildlife', 'beaches', 'shopping', 'culture']);
  });

  it('withIds gives every day and item an id and keeps existing ids', () => {
    const c = sample();
    (c.days[0] as any).id = 'keep-day';
    (c.days[0].items[0] as any).id = 'keep-item';
    const out = withIds(c);
    for (const d of out.days) {
      expect(typeof d.id).toBe('string');
      expect(d.id.length).toBeGreaterThan(0);
      for (const i of d.items) expect(i.id).toBeTruthy();
    }
    expect(out.days[0].id).toBe('keep-day');
    expect(out.days[0].items[0].id).toBe('keep-item');
    expect(new Set(out.days.flatMap(d => [d.id, ...d.items.map(i => i.id)])).size).toBe(5);
    expect((c.days[1] as any).id).toBeUndefined();
  });

  it('stripIds(withIds(x)) deep-equals x', () => {
    const x = sample();
    expect(stripIds(withIds(x))).toEqual(x);
  });
});

const sixDay = (): ItineraryContent => ({
  ...sample(),
  trip: { start: 'Kochi', end: 'Kochi', days: 6, nights: 5 },
  days: [1, 2, 3, 4, 5, 6].map(n => ({
    day: n,
    title: `Day ${n} title`,
    items: [{ time: '09:00', title: `Item ${n}a`, type: 'sight' }, { title: `Item ${n}b`, type: 'meal' }],
  })) as any,
});

describe('itinerary reader', () => {
  it('reader extracts from fenced block with chat text around', () => {
    const text = 'Sure! Here you go:\n```json\n' + JSON.stringify(sample(), null, 2) + '\n```\nLet me know if you want changes.';
    const r = readClaudeReply(text);
    expect(r.ok).toBe('full');
    if (r.ok === 'full') {
      expect(r.content.title).toBe(sample().title);
      expect(r.content.days.every(d => !!d.id && d.items.every(i => !!i.id))).toBe(true);
    }
  });

  it('reader repairs smart quotes and trailing commas', () => {
    const json = JSON.stringify(sample(), null, 2)
      .replace(/"Kerala Escape"/, '\u201cKerala Escape\u201d')
      .replace(/"Vehicle"/, '"Vehicle",');
    const r = readClaudeReply('```json\n' + json + '\n```');
    expect(r.ok).toBe('full');
    if (r.ok === 'full') {
      expect(r.content.title).toBe('Kerala Escape');
      expect(r.content.inclusions).toEqual(['Vehicle']);
    }
  });

  it('reader fills missing optional arrays with []', () => {
    const c: any = sample();
    delete c.highlights; delete c.notes; delete c.days[0].items;
    const r = readClaudeReply('```json\n' + JSON.stringify(c) + '\n```');
    expect(r.ok).toBe('full');
    if (r.ok === 'full') {
      expect(r.content.highlights).toEqual([]);
      expect(r.content.notes).toEqual([]);
      expect(r.content.days[0].items).toEqual([]);
    }
  });

  it('reader keeps complete days from cut-off reply', () => {
    const full = JSON.stringify(sixDay(), null, 2);
    const cutAt = full.indexOf('"Item 5b"') + 4;
    const r = readClaudeReply('```json\n' + full.slice(0, cutAt), 6);
    expect(r.ok).toBe('partial');
    if (r.ok === 'partial') {
      expect(r.content.days.length).toBe(4);
      expect(r.missingDays).toEqual([5, 6]);
      expect(r.expectedDays).toBe(6);
      expect(r.content.days[0].id).toBeTruthy();
    }
  });

  it('reader returns patch for day replace', () => {
    const patch = { replace: 'day', day: 3, data: { day: 3, title: 'New day 3', items: [{ title: 'X', type: 'sight' }] } };
    const r = readClaudeReply('Updated:\n```json\n' + JSON.stringify(patch) + '\n```');
    expect(r.ok).toBe('patch');
    if (r.ok === 'patch' && r.patch.replace === 'day') {
      expect(r.patch.day).toBe(3);
      expect(r.patch.data.title).toBe('New day 3');
      expect(r.patch.data.id).toBeTruthy();
      expect(r.patch.data.items[0].id).toBeTruthy();
    } else throw new Error('expected day patch');
  });

  it('reader returns patch for section replace', () => {
    const r = readClaudeReply('```json\n{"replace":"section","section":"notes","data":["a","b"]}\n```');
    expect(r).toEqual({ ok: 'patch', patch: { replace: 'section', section: 'notes', data: ['a', 'b'] } });
  });

  it('reader returns none for plain prose', () => {
    const r = readClaudeReply('I would love to help, what dates are you travelling?');
    expect(r.ok).toBe('none');
    if (r.ok === 'none') expect(r.reason).toContain('No itinerary');
  });

  it('reader keeps smart quotes inside values when repairing trailing commas', () => {
    const c = sample(); c.highlights = ['the “Backwaters” cruise'];
    const json = JSON.stringify(c, null, 2).replace('"Vehicle"', '"Vehicle",');
    const r = readClaudeReply('```json\n' + json + '\n```');
    expect(r.ok).toBe('full');
    if (r.ok === 'full') expect(r.content.highlights[0]).toBe('the “Backwaters” cruise');
  });

  it('reader keeps smart quotes in values of a truncated reply', () => {
    const c = sixDay(); c.highlights = ['the “Backwaters” cruise'];
    const full = JSON.stringify(c, null, 2);
    const r = readClaudeReply('```json\n' + full.slice(0, full.indexOf('"Item 5b"') + 4), 6);
    expect(r.ok).toBe('partial');
    if (r.ok === 'partial') expect(r.content.highlights[0]).toBe('the “Backwaters” cruise');
  });

  it('reader repairs a reply cut mid-key outside days', () => {
    const full = JSON.stringify(sample(), null, 2);
    const r = readClaudeReply('```json\n' + full.slice(0, full.indexOf('"packingT') + 9));
    expect(r.ok).toBe('full');
    if (r.ok === 'full') { expect(r.content.packingTips).toEqual([]); expect(r.content.exclusions).toEqual(['Entry tickets']); }
  });
});
