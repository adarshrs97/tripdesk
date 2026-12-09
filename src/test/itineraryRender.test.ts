import { describe, it, expect } from 'vitest';
import { renderPrintHtml, renderWhatsApp, renderEmail, ITEM_EMOJI } from '../engine/itinerary/render';
import type { ItineraryContent, ItemType } from '../engine/itinerary/types';

const brand = { name: 'Star City Travels', phone: '+91 90000 00000', email: 'hello@example.com' };
const types: ItemType[] = ['travel', 'sight', 'meal', 'activity', 'stay', 'free'];

function make(days: number, title = 'Kerala Escape'): ItineraryContent {
  return {
    schemaVersion: 1, title, tagline: 'Hills and backwaters', summary: 'A lovely trip.',
    trip: { start: 'Kochi', end: 'Kochi', days, nights: days - 1, groupSize: 4, vehicle: 'Innova' },
    highlights: ['Munnar tea', 'Houseboat'],
    days: Array.from({ length: days }, (_, d) => ({
      id: `d${d}`, day: d + 1, title: `Day ${d + 1} exploring the region`, overnight: 'Munnar',
      driveNote: '3 hrs drive', tip: 'Carry a jacket',
      items: Array.from({ length: 8 }, (_, i) => ({
        id: `i${d}-${i}`, time: '09:00', type: types[i % 6],
        title: `Stop number ${i + 1} with a reasonably long title`,
        detail: 'Some detail about this stop that runs for a while to make the text longer and realistic.',
      })),
    })),
    inclusions: ['Hotel', 'Cab'], exclusions: ['Flights'], packingTips: ['Sunscreen'], notes: ['Note A'],
  };
}

describe('renderWhatsApp', () => {
  it('whatsapp splits 14-day itinerary into parts ≤ 4000 with (1/n)', () => {
    const parts = renderWhatsApp(make(14), brand);
    expect(parts.length).toBeGreaterThan(1);
    parts.forEach((p, i) => {
      expect(p.length).toBeLessThanOrEqual(4000);
      expect(p).toContain(`(${i + 1}/${parts.length})`);
    });
    // never split mid-line: every day heading is whole in exactly one part
    for (let d = 1; d <= 14; d++) {
      expect(parts.filter((p) => p.includes(`*Day ${d} ·`)).length).toBe(1);
    }
    expect(parts[parts.length - 1]).toContain(brand.phone);
  });
  it('single part has no suffix, uses bold and emojis, ends with contact', () => {
    const parts = renderWhatsApp(make(2), brand);
    expect(parts).toHaveLength(1);
    expect(parts[0]).not.toMatch(/\(1\/1\)/);
    expect(parts[0]).toContain('*Kerala Escape*');
    for (const t of types) expect(parts[0]).toContain(ITEM_EMOJI[t]);
    expect(parts[0].trimEnd().endsWith(brand.email)).toBe(true);
  });
});

describe('renderPrintHtml', () => {
  it('print html escapes < in titles', () => {
    const c = make(1, '<script>alert(1)</script>');
    c.days[0].items[0].title = '<img src=x onerror=1>';
    const html = renderPrintHtml(c, { name: 'A&B <Co>' });
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('A&amp;B &lt;Co&gt;');
  });
  it('is a self-contained A4 document with day cards', () => {
    const html = renderPrintHtml(make(3), brand);
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('size: A4');
    expect(html).toContain('print-color-adjust: exact');
    expect(html).toContain('page-break-inside: avoid');
    expect(html).not.toMatch(/<link|@import|https?:\/\/fonts/);
    expect(html.match(/class="day-card"/g)).toHaveLength(3);
    expect(html).toContain('🏨');
  });
  it('only accepts http(s) or data logo urls', () => {
    expect(renderPrintHtml(make(1), { ...brand, logoUrl: 'javascript:alert(1)' })).not.toContain('javascript:');
    expect(renderPrintHtml(make(1), { ...brand, logoUrl: 'https://x.com/l.png?a=1&b="2"' }))
      .toContain('src="https://x.com/l.png?a=1&amp;b=&quot;2&quot;"');
    expect(renderPrintHtml(make(1), { ...brand, logoUrl: 'data:image/png;base64,AAA' })).toContain('data:image/png');
  });
});

describe('trip facts', () => {
  it('omits the start/end pill unless both are set', () => {
    const c = make(3);
    expect(renderPrintHtml(c, brand)).toContain('Kochi → Kochi');
    c.trip.end = '';
    expect(renderPrintHtml(c, brand)).not.toContain('→');
    expect(renderWhatsApp(c, brand).join('')).not.toContain('→');
  });
});

describe('renderEmail', () => {
  it('email subject equals title', () => {
    const e = renderEmail(make(3), brand);
    expect(e.subject).toBe('Kerala Escape');
    expect(e.body).toContain('Day 3');
    expect(e.body).not.toContain('(1/');
    expect(e.body).toContain(brand.phone);
  });
});
