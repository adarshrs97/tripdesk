import { describe, it, expect } from 'vitest';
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
