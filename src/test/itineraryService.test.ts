import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { Client } from 'pg';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { createTestClient } from './testDbHelper';
import type { ItineraryContent, ItineraryInputs } from '../engine/itinerary/types';
import type { Quote } from '../engine/dispatch/types';

// ---- In-memory stand-in for the supabase client (service logic tests) ----
const tables: Record<string, any[]> = { itineraries: [], quotes: [] };
let seq = 0;

function builder(table: string) {
  let op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  let payload: any;
  const filters: Array<[string, any]> = [];
  let single: 'single' | 'maybe' | null = null;
  const run = () => {
    const rows = tables[table];
    const match = (r: any) => filters.every(([k, v]) => r[k] === v);
    let result: any[] = [];
    if (op === 'insert') {
      const row = {
        id: crypto.randomUUID(),
        number: table === 'itineraries' ? `IT-2026-${String(++seq).padStart(3, '0')}` : undefined,
        status: 'draft', tags: [], history: [], is_template: false,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        ...payload,
      };
      rows.push(row);
      result = [row];
    } else if (op === 'update') {
      result = rows.filter(match);
      result.forEach((r) => Object.assign(r, payload, { updated_at: `2026-01-01T00:00:${String(++seq).padStart(2, '0')}Z` }));
    } else if (op === 'delete') {
      tables[table] = rows.filter((r) => !match(r));
    } else {
      result = rows.filter(match);
    }
    if (single === 'single') return result.length === 1 ? { data: result[0], error: null } : { data: null, error: { message: 'no row' } };
    if (single === 'maybe') return { data: result[0] ?? null, error: null };
    return { data: result, error: null };
  };
  const b: any = {
    select: () => b,
    insert: (p: any) => { op = 'insert'; payload = p; return b; },
    update: (p: any) => { op = 'update'; payload = p; return b; },
    delete: () => { op = 'delete'; return b; },
    eq: (k: string, v: any) => { filters.push([k, v]); return b; },
    order: () => b,
    single: () => { single = 'single'; return b; },
    maybeSingle: () => { single = 'maybe'; return b; },
    then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
  };
  return b;
}

vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { from: (t: string) => builder(t) },
}));

import { ItineraryService, inputsFromQuote, nextHistory } from '../services/itineraryService';

const inputs: ItineraryInputs = { mode: 'form', start: 'Kochi', end: 'Munnar', days: 3, interests: ['nature'], includeGuestName: false };

function content(title: string): ItineraryContent {
  return {
    schemaVersion: 1, title, tagline: '', summary: '',
    trip: { start: 'Kochi', end: 'Munnar', days: 1, nights: 0 },
    highlights: [], days: [], inclusions: [], exclusions: [], packingTips: [], notes: [],
  };
}

beforeEach(() => { tables.itineraries = []; tables.quotes = []; seq = 0; });

describe('ItineraryService (logic, in-memory db)', () => {
  it('create assigns an IT-YYYY-### number', async () => {
    const it = await ItineraryService.create(inputs, { supplierId: 'S1' });
    expect(it.number).toMatch(/^IT-\d{4}-\d{3}$/);
    expect(it.supplierId).toBe('S1');
    expect(it.status).toBe('draft');
    expect(it.history).toEqual([]);
  });

  it('create rejects without a supplier', async () => {
    await expect(ItineraryService.create(inputs)).rejects.toThrow(/supplier/i);
  });

  it('duplicate gets new number and duplicatedFrom, draft, empty history', async () => {
    const a = await ItineraryService.create(inputs, { supplierId: 'S1' });
    const s1 = await ItineraryService.save({ ...a, content: content('v1'), status: 'sent' });
    await ItineraryService.save({ ...s1, content: content('v2'), status: 'sent' });
    const src = (await ItineraryService.get(a.id))!;
    expect(src.history.length).toBe(1);
    const d = await ItineraryService.duplicate(a.id);
    expect(d.number).not.toBe(src.number);
    expect(d.duplicatedFrom).toBe(a.id);
    expect(d.status).toBe('draft');
    expect(d.history).toEqual([]);
    expect(d.content?.title).toBe('v2');
    expect(d.quoteId).toBeUndefined();
  });

  it('save records history only when content changes', async () => {
    const a = await ItineraryService.create(inputs, { supplierId: 'S1' });
    let cur = await ItineraryService.save({ ...a, content: content('v1') });
    expect(cur.history.length).toBe(0); // first content: nothing to push
    cur = await ItineraryService.save({ ...cur, title: 'renamed' });
    expect(cur.history.length).toBe(0); // content unchanged
    cur = await ItineraryService.save({ ...cur, content: content('v2') });
    expect(cur.history.length).toBe(1);
    expect(cur.history[0].title).toBe('v1');
    cur = await ItineraryService.save({ ...cur, content: content('v3') }, { recordHistory: false });
    expect(cur.history.length).toBe(1);
  });

  it('save rejects a stale copy (changed by someone else)', async () => {
    const a = await ItineraryService.create(inputs, { supplierId: 'S1' });
    await ItineraryService.save({ ...a, content: content('theirs') });
    await expect(ItineraryService.save({ ...a, content: content('mine') })).rejects.toThrow(/changed by someone else/);
  });

  it('undo restores previous version and pops history', async () => {
    const a = await ItineraryService.create(inputs, { supplierId: 'S1' });
    let cur = await ItineraryService.save({ ...a, content: content('v1') });
    cur = await ItineraryService.save({ ...cur, content: content('v2') });
    const u = await ItineraryService.undo(a.id);
    expect(u.content?.title).toBe('v1');
    expect(u.history).toEqual([]);
    await expect(ItineraryService.undo(a.id)).rejects.toThrow(/nothing to undo/i);
  });

  it('undo rejects when the row changed underneath (stale updated_at)', async () => {
    const a = await ItineraryService.create(inputs, { supplierId: 'S1' });
    let cur = await ItineraryService.save({ ...a, content: content('v1') });
    cur = await ItineraryService.save({ ...cur, content: content('v2') });
    const realRequire = (ItineraryService as any).require;
    const spy = vi.spyOn(ItineraryService as any, 'require').mockImplementationOnce((async (id: string) => {
      const it = await realRequire.call(ItineraryService, id);
      return { ...it, updatedAt: '1999-01-01T00:00:00Z' };
    }) as any);
    await expect(ItineraryService.undo(a.id)).rejects.toThrow(/changed by someone else/);
    spy.mockRestore();
  });

  it('linkQuote rejects other supplier, accepts same, clears with null', async () => {
    tables.quotes.push({ id: 'q-same', supplier_id: 'S1' }, { id: 'q-other', supplier_id: 'S2' });
    const a = await ItineraryService.create(inputs, { supplierId: 'S1' });
    await expect(ItineraryService.linkQuote(a.id, 'q-other')).rejects.toThrow(/supplier/i);
    const linked = await ItineraryService.linkQuote(a.id, 'q-same');
    expect(linked.quoteId).toBe('q-same');
    expect((await ItineraryService.listForQuote('q-same')).map((i) => i.id)).toEqual([a.id]);
    const cleared = await ItineraryService.linkQuote(a.id, null);
    expect(cleared.quoteId).toBeUndefined();
  });

  it('create with quoteId in another supplier is rejected', async () => {
    tables.quotes.push({ id: 'q-other', supplier_id: 'S2' });
    await expect(ItineraryService.create(inputs, { supplierId: 'S1', quoteId: 'q-other' })).rejects.toThrow(/supplier/i);
  });

  it('remove deletes the row', async () => {
    const a = await ItineraryService.create(inputs, { supplierId: 'S1' });
    await ItineraryService.remove(a.id);
    expect(await ItineraryService.get(a.id)).toBeNull();
  });
});

describe('nextHistory', () => {
  it('pushes previous content only when changed and recording', () => {
    const v1 = content('v1'); const v2 = content('v2');
    expect(nextHistory([], v1, v2, true)).toEqual([v1]);
    expect(nextHistory([], v1, v1, true)).toEqual([]);
    expect(nextHistory([], v1, v2, false)).toEqual([]);
    expect(nextHistory([], null, v2, true)).toEqual([]);
  });
});

describe('inputsFromQuote', () => {
  const q = {
    id: 'q1', quoteNumber: 'Q-1', supplierId: 'S1', supplierName: 'Acme',
    customerName: 'Ravi Kumar', customerPhone: '+91 98765 43210', customerEmail: 'ravi@example.com',
    customerType: 'individual', date: '2026-12-01', validUntil: '2026-12-10',
    pickupLocation: 'Kochi', dropLocation: 'Kochi', startDate: '2026-12-20', endDate: '2026-12-23',
    tariffType: 'package', vehicleCategory: 'Innova', pricingInput: {}, breakdown: { grandTotal: 54321 },
    termsAndConditions: [], status: 'sent', specialRequirement: 'call 9876543210',
    trip: { pickupDate: '2026-12-20', pickupTime: '09:00', pickupPlace: 'Kochi Airport', dropDate: '2026-12-23', dropPlace: 'Kochi Airport', placesToVisit: 'Munnar, Thekkady', groupSize: 4 },
    stay: { required: true, propertyType: 'resort', amount: 9999 },
    food: { required: true, mealsIncluded: 'Breakfast', amount: 1234 },
    createdAt: '', updatedAt: '',
  } as unknown as Quote;

  it('maps trip facts only', () => {
    const i = inputsFromQuote(q);
    expect(i).toMatchObject({
      mode: 'form', start: 'Kochi Airport', end: 'Kochi Airport', startDate: '2026-12-20', days: 4,
      adults: 4, vehicle: 'Innova', places: 'Munnar, Thekkady', hotelCategory: 'resort', meals: 'Breakfast',
      includeGuestName: false,
    });
  });

  it('excludes phone, email, name, prices and notes', () => {
    const s = JSON.stringify(inputsFromQuote(q));
    for (const bad of ['98765', '9876543210', 'ravi@example.com', 'Ravi', '54321', '9999', '1234', 'call']) {
      expect(s).not.toContain(bad);
    }
  });
});

// ---- Real Postgres: number function, defaults, cascade, RLS ----
describe('itineraries table (test Postgres)', () => {
  let client: Client;
  beforeAll(async () => {
    client = await createTestClient();
    await client.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'starciti_app') THEN CREATE ROLE starciti_app LOGIN; END IF;
      END $$;
      REVOKE ALL ON itineraries FROM starciti_app;
      REVOKE ALL ON SEQUENCE itinerary_seq FROM starciti_app;
      REVOKE EXECUTE ON FUNCTION next_itinerary_number() FROM starciti_app;
    `);
    // Re-apply the migration (idempotent) so the role relies on the migration's own grants.
    await client.query(readFileSync(resolve(__dirname, '../../supabase/migrations/20261206090000_itineraries.sql'), 'utf8'));
  });
  afterAll(async () => { await client.end(); });

  it('number defaults to IT-YYYY-### and increments', async () => {
    await client.query('BEGIN');
    try {
      const a = await client.query(`INSERT INTO itineraries (supplier_id) VALUES ('S1') RETURNING number, history, tags, status`);
      const b = await client.query(`INSERT INTO itineraries (supplier_id) VALUES ('S1') RETURNING number`);
      const year = new Date().getFullYear();
      expect(a.rows[0].number).toMatch(new RegExp(`^IT-${year}-\\d{3}$`));
      expect(Number(b.rows[0].number.slice(-3))).toBe(Number(a.rows[0].number.slice(-3)) + 1);
      expect(a.rows[0].history).toEqual([]);
      expect(a.rows[0].tags).toEqual([]);
      expect(a.rows[0].status).toBe('draft');
    } finally { await client.query('ROLLBACK'); }
  });

  async function asRole(sub: string) {
    await client.query('SET ROLE starciti_app');
    await client.query(`SELECT set_config('request.jwt.claims', '{"sub": "${sub}"}', true)`);
  }

  it('staff can insert/update but cannot delete; admin can delete', async () => {
    await client.query('BEGIN');
    try {
      await asRole('c0000000-0000-0000-0000-000000000002'); // staff
      const ins = await client.query(`INSERT INTO itineraries (supplier_id) VALUES ('S1') RETURNING id`);
      const id = ins.rows[0].id;
      await client.query(`UPDATE itineraries SET title = 'x' WHERE id = $1`, [id]);
      const del = await client.query(`DELETE FROM itineraries WHERE id = $1`, [id]);
      expect(del.rowCount).toBe(0); // RLS hides the row from delete
      const still = await client.query(`SELECT 1 FROM itineraries WHERE id = $1`, [id]);
      expect(still.rowCount).toBe(1);
      await client.query('RESET ROLE');
      await asRole('c0000000-0000-0000-0000-000000000001'); // admin
      const del2 = await client.query(`DELETE FROM itineraries WHERE id = $1`, [id]);
      expect(del2.rowCount).toBe(1);
    } finally { await client.query('ROLLBACK'); }
  });

  it('driver cannot read or insert itineraries', async () => {
    await client.query('BEGIN');
    try {
      await client.query(`INSERT INTO itineraries (supplier_id) VALUES ('S1')`);
      await asRole('c0000000-0000-0000-0000-000000000003'); // driver
      const r = await client.query('SELECT count(*) FROM itineraries');
      expect(Number(r.rows[0].count)).toBe(0);
      await client.query('SAVEPOINT sp');
      await expect(client.query(`INSERT INTO itineraries (supplier_id) VALUES ('S1')`)).rejects.toThrow(/row-level security/);
      await client.query('ROLLBACK TO SAVEPOINT sp');
    } finally { await client.query('ROLLBACK'); }
  });

  it('deleting the linked quote clears quote_id', async () => {
    await client.query('BEGIN');
    try {
      const q = await client.query(
        `INSERT INTO quotes (quote_number, supplier_id, supplier_name, customer_type, customer_name)
         VALUES ('QTEST-IT-1', 'S1', 'S', 'individual', 'T') RETURNING id`);
      const it = await client.query(`INSERT INTO itineraries (supplier_id, quote_id) VALUES ('S1', $1) RETURNING id`, [q.rows[0].id]);
      await client.query('DELETE FROM quotes WHERE id = $1', [q.rows[0].id]);
      const after = await client.query('SELECT quote_id FROM itineraries WHERE id = $1', [it.rows[0].id]);
      expect(after.rows[0].quote_id).toBeNull();
    } finally { await client.query('ROLLBACK'); }
  });

  it('updated_at moves on update', async () => {
    await client.query('BEGIN');
    try {
      const i = await client.query(`INSERT INTO itineraries (supplier_id) VALUES ('S1') RETURNING id, updated_at`);
      await client.query(`SELECT pg_sleep(0.01)`);
      // now() is constant within a transaction, so compare against a backdated value
      await client.query(`UPDATE itineraries SET updated_at = '2000-01-01' WHERE id = $1`, [i.rows[0].id]);
      await client.query(`UPDATE itineraries SET title = 'z' WHERE id = $1`, [i.rows[0].id]);
      const r = await client.query(`SELECT updated_at > '2001-01-01' AS moved FROM itineraries WHERE id = $1`, [i.rows[0].id]);
      expect(r.rows[0].moved).toBe(true);
    } finally { await client.query('ROLLBACK'); }
  });
});
