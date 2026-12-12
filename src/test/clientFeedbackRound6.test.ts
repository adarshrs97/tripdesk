import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
vi.mock('../lib/supabase', async (orig) => ({ ...(await orig<any>()), isSupabaseConfigured: false }));
import type { Client } from 'pg';
import {
  ReferralReward,
  Referrer,
  computeReward,
  describeTerms,
  paidByMonth,
  rewardBaseFromBreakdown,
  rewardStage,
  searchReferrers,
  summariseRewards,
  validateTerms,
} from '../engine/referrals';
import { findSamePhone, mapReferrerRow, mapRewardRow, validateReferrer } from '../services/referralService';
import { VENDOR_TYPE_LABELS, isServiceVendor, mapVendorRow, friendlyDbError } from '../services/mastersService';
import { createTestClient, withTestTransaction } from './testDbHelper';

const ref = (p: Partial<Referrer> = {}): Referrer => ({ id: 'r1', name: 'Anil', rewardType: 'fixed', rewardValue: 500, isActive: true, ...p });
const reward = (p: Partial<ReferralReward> = {}): ReferralReward => ({
  id: 'w1', referrerId: 'r1', rewardType: 'fixed', rewardValue: 500, baseAmount: 0, amount: 500, status: 'pending', ...p,
});

describe('Referral rewards: working out the amount', () => {
  it('a fixed reward is the amount, whatever the trip cost', () => {
    expect(computeReward({ rewardType: 'fixed', rewardValue: 500 }, 12000)).toBe(500);
  });
  it('a percentage is worked out on the trip amount and rounded to paise', () => {
    expect(computeReward({ rewardType: 'percent', rewardValue: 5 }, 12000)).toBe(600);
    expect(computeReward({ rewardType: 'percent', rewardValue: 7.5 }, 1999)).toBe(149.93);
    expect(computeReward({ rewardType: 'percent', rewardValue: 10 }, 0)).toBe(0);
  });
  it('never goes negative or above 100 percent', () => {
    expect(computeReward({ rewardType: 'percent', rewardValue: 150 }, 1000)).toBe(1000);
    expect(computeReward({ rewardType: 'fixed', rewardValue: -5 }, 1000)).toBe(0);
  });
  it('refuses a negative reward or more than 100 percent', () => {
    expect(validateTerms({ rewardType: 'fixed', rewardValue: -1 })).toHaveLength(1);
    expect(validateTerms({ rewardType: 'percent', rewardValue: 101 })).toHaveLength(1);
    expect(validateTerms({ rewardType: 'percent', rewardValue: 100 })).toEqual([]);
    expect(validateReferrer({ name: ' ', rewardType: 'fixed', rewardValue: 0 })).toHaveLength(1);
    expect(validateReferrer(ref())).toEqual([]);
  });
  it('works a percentage on the quote before tax, without toll, parking and permit', () => {
    expect(rewardBaseFromBreakdown({ subtotal: 10000, tollParkingAmount: 600, permitAmount: 400, grandTotal: 10500 })).toBe(9000);
    expect(rewardBaseFromBreakdown({ grandTotal: 8000 })).toBe(8000);
    expect(rewardBaseFromBreakdown(null)).toBe(0);
  });
  it('describes the terms in words', () => {
    expect(describeTerms({ rewardType: 'fixed', rewardValue: 500 })).toBe('₹500 per booking');
    expect(describeTerms({ rewardType: 'percent', rewardValue: 5 })).toBe('5% of the trip amount');
    expect(describeTerms({ rewardType: 'fixed', rewardValue: 0 })).toBe('No reward set');
  });
});

describe('Referral rewards: when they can be paid', () => {
  it('waits for the booking to be completed, then is ready', () => {
    expect(rewardStage(reward({ bookingId: 'b1' }), 'confirmed')).toBe('waiting');
    expect(rewardStage(reward({ bookingId: 'b1' }), 'running')).toBe('waiting');
    expect(rewardStage(reward({ bookingId: 'b1' }), 'completed')).toBe('ready');
  });
  it('a reward added by hand is for a trip already done', () => {
    expect(rewardStage(reward({ bookingId: null }))).toBe('ready');
  });
  it('is dropped when the booking is cancelled, and stays paid once paid', () => {
    expect(rewardStage(reward({ bookingId: 'b1' }), 'cancelled')).toBe('cancelled');
    expect(rewardStage(reward({ status: 'cancelled' }), 'completed')).toBe('cancelled');
    expect(rewardStage(reward({ status: 'paid', bookingId: 'b1' }), 'completed')).toBe('paid');
  });
  it('adds up the expense without the cancelled ones', () => {
    const items = [
      { reward: reward({ amount: 500 }), stage: 'paid' as const },
      { reward: reward({ amount: 300 }), stage: 'ready' as const },
      { reward: reward({ amount: 200.5 }), stage: 'waiting' as const },
      { reward: reward({ amount: 900 }), stage: 'cancelled' as const },
    ];
    expect(summariseRewards(items)).toEqual({ paid: 500, ready: 300, waiting: 200.5, count: 3, expense: 1000.5 });
  });
  it('shows what was paid, month by month, newest first', () => {
    const m = paidByMonth([
      reward({ status: 'paid', paidOn: '2026-11-30', amount: 500 }),
      reward({ status: 'paid', paidOn: '2026-12-02', amount: 300 }),
      reward({ status: 'paid', paidOn: '2026-12-20', amount: 200 }),
      reward({ status: 'pending', amount: 999 }),
    ]);
    expect(m).toEqual([{ month: '2026-12', amount: 500, count: 2 }, { month: '2026-11', amount: 500, count: 1 }]);
  });
});

describe('Referrers: records and search', () => {
  it('reads a database row', () => {
    expect(mapReferrerRow({ id: 'x', name: 'Biju', organisation: 'Hotel Sea Pearl', reward_type: 'percent', reward_value: '5.00', is_active: true })).toMatchObject({
      name: 'Biju', organisation: 'Hotel Sea Pearl', rewardType: 'percent', rewardValue: 5, isActive: true,
    });
    expect(mapRewardRow({ id: 'w', referrer_id: 'x', reward_type: 'fixed', reward_value: '500', base_amount: '0', amount: '500', status: 'paid', paid_on: '2026-12-01' })).toMatchObject({ amount: 500, paidOn: '2026-12-01' });
  });
  it('finds the same person by phone, in any format', () => {
    const list = [ref({ id: 'a', phone: '+91 98470 12345' })];
    expect(findSamePhone(list, '9847012345')?.id).toBe('a');
    expect(findSamePhone(list, '9847012345', 'a')).toBeUndefined();
    expect(findSamePhone(list, '12345')).toBeUndefined();
  });
  it('searches name, hotel, role and phone digits', () => {
    const list = [ref({ id: 'a', name: 'Biju', organisation: 'Hotel Sea Pearl', phone: '98470 12345' }), ref({ id: 'b', name: 'Rahul', organisation: 'Taj Garden', role: 'Front office' })];
    expect(searchReferrers(list, 'sea pearl').map((r) => r.id)).toEqual(['a']);
    expect(searchReferrers(list, 'front').map((r) => r.id)).toEqual(['b']);
    expect(searchReferrers(list, '70123').map((r) => r.id)).toEqual(['a']);
    expect(searchReferrers(list, '')).toHaveLength(2);
  });
});

describe('Vendors: workshops, tyre shops, insurance', () => {
  it('knows which types are service vendors and has a label for each', () => {
    for (const t of ['workshop', 'tyres', 'insurance', 'spares']) expect(isServiceVendor(t)).toBe(true);
    for (const t of ['vehicle', 'hotel', 'other']) expect(isServiceVendor(t)).toBe(false);
    expect(VENDOR_TYPE_LABELS.tyres).toBe('Tyre shop');
    expect(mapVendorRow({ id: 'v', name: 'Star Garage', vendor_type: 'workshop' }).vendorType).toBe('workshop');
  });
  it('explains the error if the database update has not been applied yet', () => {
    expect(friendlyDbError('new row for relation "vendors" violates check constraint "vendors_vendor_type_check"')).toMatch(/latest database update/);
  });
});

describe('Database: referrers, rewards and service vendors', () => {
  let client: Client;
  beforeAll(async () => {
    client = await createTestClient();
  });
  afterAll(async () => {
    await client.end();
  });

  const newReferrer = async (c: Client, type = 'fixed', value = 500) =>
    (await c.query(`INSERT INTO referrers (name, reward_type, reward_value) VALUES ('Test referrer', $1, $2) RETURNING id`, [type, value])).rows[0].id as string;

  it('accepts workshops, tyre shops, insurers and parts suppliers as vendors', async () => {
    await withTestTransaction(client, async (c) => {
      for (const t of ['workshop', 'tyres', 'insurance', 'spares', 'vehicle', 'hotel']) {
        await c.query('SAVEPOINT s');
        await c.query(`INSERT INTO vendors (name, vendor_type) VALUES ($1, $2)`, [`V ${t}`, t]);
        await c.query('RELEASE SAVEPOINT s');
      }
      await c.query('SAVEPOINT bad');
      await expect(c.query(`INSERT INTO vendors (name, vendor_type) VALUES ('X', 'nonsense')`)).rejects.toThrow(/vendors_vendor_type_check/);
      await c.query('ROLLBACK TO SAVEPOINT bad');
    });
  });

  it('links a maintenance bill and a vendor bill to the vendor', async () => {
    await withTestTransaction(client, async (c) => {
      const v = (await c.query(`INSERT INTO vendors (name, vendor_type) VALUES ('Star Garage', 'workshop') RETURNING id`)).rows[0].id;
      const veh = (await c.query(`SELECT id FROM vehicles LIMIT 1`)).rows[0]?.id;
      if (veh) {
        await c.query(`INSERT INTO vehicle_service_logs (vehicle_id, service_date, odometer_reading, service_type, workshop_name, bill_amount, vendor_id) VALUES ($1, '2026-12-01', 1000, 'tyres', 'Star Garage', 4500, $2)`, [veh, v]);
        expect((await c.query(`SELECT count(*)::int n FROM vehicle_service_logs WHERE vendor_id = $1`, [v])).rows[0].n).toBe(1);
      }
      await c.query(`INSERT INTO vendor_payables (vendor_name, vendor_type, due_date, amount, vendor_id) VALUES ('Star Garage', 'tyres', '2026-12-30', 4500, $1)`, [v]);
      await c.query(`INSERT INTO vendor_payables (vendor_name, vendor_type, due_date, amount) VALUES ('Safe Insure', 'insurance', '2026-12-30', 18000)`);
      expect((await c.query(`SELECT count(*)::int n FROM vendor_payables WHERE vendor_id = $1`, [v])).rows[0].n).toBe(1);
    });
  });

  it('rejects a reward over 100 percent and a negative reward', async () => {
    await withTestTransaction(client, async (c) => {
      await c.query('SAVEPOINT a');
      await expect(c.query(`INSERT INTO referrers (name, reward_type, reward_value) VALUES ('Bad', 'percent', 150)`)).rejects.toThrow(/referrers_percent_check/);
      await c.query('ROLLBACK TO SAVEPOINT a');
      await expect(c.query(`INSERT INTO referrers (name, reward_type, reward_value) VALUES ('Bad', 'fixed', -1)`)).rejects.toThrow(/reward_value_check|violates check/);
    });
  });

  it('gives a booking one reward, lets a cancelled one be replaced, and needs a date to be paid', async () => {
    await withTestTransaction(client, async (c) => {
      const r = await newReferrer(c, 'percent', 5);
      const bk = (
        await c.query(
          `INSERT INTO bookings (booking_number, supplier_id, supplier_name, customer_type, customer_name) VALUES ('BK-T-1', 's', 's', 'individual', 'Guest') RETURNING id`
        )
      ).rows[0].id;
      const ins = (extra = '') =>
        c.query(`INSERT INTO referral_rewards (referrer_id, booking_id, reward_type, reward_value, base_amount, amount ${extra ? ',' + extra.split('|')[0] : ''}) VALUES ($1, $2, 'percent', 5, 10000, 500 ${extra ? ',' + extra.split('|')[1] : ''}) RETURNING id`, [r, bk]);
      const first = (await ins()).rows[0].id;
      await c.query('SAVEPOINT dup');
      await expect(ins()).rejects.toThrow(/referral_rewards_one_per_booking/);
      await c.query('ROLLBACK TO SAVEPOINT dup');
      await c.query(`UPDATE referral_rewards SET status = 'cancelled' WHERE id = $1`, [first]);
      await ins(); // a cancelled reward can be replaced
      await c.query('SAVEPOINT paid');
      await expect(c.query(`UPDATE referral_rewards SET status = 'paid' WHERE booking_id = $1 AND status = 'pending'`, [bk])).rejects.toThrow(/referral_rewards_paid_check/);
      await c.query('ROLLBACK TO SAVEPOINT paid');
      await c.query(`UPDATE referral_rewards SET status = 'paid', paid_on = '2026-12-12', paid_mode = 'upi' WHERE booking_id = $1 AND status = 'pending'`, [bk]);
      const sum = (await c.query(`SELECT sum(amount)::float s FROM referral_rewards WHERE referrer_id = $1 AND status = 'paid'`, [r])).rows[0].s;
      expect(sum).toBe(500);
    });
  });

  it('keeps the reward record if the booking is deleted, and will not delete a referrer who has rewards', async () => {
    await withTestTransaction(client, async (c) => {
      const r = await newReferrer(c);
      const bk = (await c.query(`INSERT INTO bookings (booking_number, supplier_id, supplier_name, customer_type, customer_name) VALUES ('BK-T-2', 's', 's', 'individual', 'G') RETURNING id`)).rows[0].id;
      await c.query(`INSERT INTO referral_rewards (referrer_id, booking_id, reward_type, reward_value, amount) VALUES ($1, $2, 'fixed', 500, 500)`, [r, bk]);
      await c.query(`DELETE FROM bookings WHERE id = $1`, [bk]);
      expect((await c.query(`SELECT count(*)::int n FROM referral_rewards WHERE referrer_id = $1`, [r])).rows[0].n).toBe(1);
      await c.query('SAVEPOINT del');
      await expect(c.query(`DELETE FROM referrers WHERE id = $1`, [r])).rejects.toThrow(/foreign key|violates/);
      await c.query('ROLLBACK TO SAVEPOINT del');
    });
  });
});
