import { describe, it, expect, afterAll } from 'vitest';
import { Client } from 'pg';
import { dutyMinutes, formatDuration, localIsoDate } from '../services/driverAppService';
import { createTestClient, withTestTransaction } from './testDbHelper';

describe('Driver app helpers', () => {
  it('works out duty length, including duties past midnight', () => {
    expect(formatDuration(dutyMinutes('08:00', '20:15'))).toBe('12:15');
    expect(formatDuration(dutyMinutes('22:00', '02:30'))).toBe('4:30');
    expect(dutyMinutes('', '10:00')).toBe(0);
  });
  it('uses the local calendar date', () => {
    expect(localIsoDate(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
  });
});

describe('driver_home (database)', () => {
  let c: Client;
  afterAll(async () => c?.end());
  it('gives a linked driver their contract and bookings without amounts, and refuses unlinked users', async () => {
    c = await createTestClient();
    await withTestTransaction(c, async (tx) => {
      await tx.query(`INSERT INTO bookings (id, booking_number, supplier_id, supplier_name, customer_type, customer_name, vehicle_category, pickup_datetime, allocated_driver_id, agreed_total, status)
        VALUES (gen_random_uuid(), 'BK-T1', 'x', 'x', 'individual', 'Guest', 'sedan', now() + interval '2 hours', 'd0000000-0000-0000-0000-000000000001', 987654.32, 'confirmed')`);
      await tx.query(`SET LOCAL ROLE authenticated`);
      await tx.query(`SELECT set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated"}', true)`);
      const r = (await tx.query(`SELECT driver_home() AS h`)).rows[0].h;
      expect(r.driver.name).toBe('Hemanth Kumar');
      expect(r.bookings.map((b: any) => b.bookingNumber)).toContain('BK-T1');
      expect(JSON.stringify(r)).not.toContain('987654');
      await tx.query(`SAVEPOINT s`);
      await tx.query(`SELECT set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000002","role":"authenticated"}', true)`);
      await expect(tx.query(`SELECT driver_home()`)).rejects.toThrow(/not linked to a driver/);
    });
  });
});

describe('driver_booking_trip (database)', () => {
  it('lets the allocated driver start and finish a booking, filling the duty slip, and refuses others', async () => {
    const c = await createTestClient();
    try {
      await withTestTransaction(c, async (tx) => {
        const id = (await tx.query(`INSERT INTO bookings (id, booking_number, supplier_id, supplier_name, customer_type, customer_name, vehicle_category, pickup_datetime, allocated_driver_id, agreed_total, status)
          VALUES (gen_random_uuid(), 'BK-T2', 'x', 'x', 'individual', 'Guest', 'sedan', now(), 'd0000000-0000-0000-0000-000000000001', 2500, 'confirmed') RETURNING id`)).rows[0].id;
        await tx.query(`SET LOCAL ROLE authenticated`);
        const as = (sub: string) => tx.query(`SELECT set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub, role: 'authenticated' })]);
        await as('c0000000-0000-0000-0000-000000000003');
        await tx.query(`SELECT driver_booking_trip($1, 'start', 1000, '08:00')`, [id]);
        const slip = (await tx.query(`SELECT driver_booking_trip($1, 'finish', 1120, '13:30', 150, 50, 'ok') AS s`, [id])).rows[0].s;
        expect(slip.totalKmRun).toBe(120);
        expect(Number(slip.totalHours)).toBe(5.5);
        expect(slip.status).toBe('closed');
        await tx.query('SAVEPOINT s');
        await as('c0000000-0000-0000-0000-000000000002');
        await expect(tx.query(`SELECT driver_booking_trip($1, 'start', 1, '09:00')`, [id])).rejects.toThrow(/not linked|not allocated/);
        await tx.query('ROLLBACK TO SAVEPOINT s');
        await tx.query(`RESET ROLE`);
        const st = (await tx.query(`SELECT status FROM bookings WHERE id = $1`, [id])).rows[0].status;
        expect(st).toBe('completed');
      });
    } finally {
      await c.end();
    }
  });
});
