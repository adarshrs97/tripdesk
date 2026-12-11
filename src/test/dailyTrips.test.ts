import { describe, it, expect, vi } from 'vitest';
vi.mock('../lib/supabase', async (orig) => ({ ...(await orig<any>()), isSupabaseConfigured: false }));
import { DailyTrip, buildCreditInvoiceDraft, summariseTrips, tripKm, validateDailyTrip } from '../services/dailyTripsService';

const t = (p: Partial<DailyTrip>): DailyTrip => ({
  id: Math.random().toString(),
  tripDate: '2026-12-10',
  customerName: 'Walk-in',
  amount: 0,
  tollParking: 0,
  paymentMode: 'cash',
  collected: false,
  ...p,
});

describe('Daily Trips register', () => {
  it('needs a saved customer for credit and sensible km', () => {
    expect(validateDailyTrip(t({ paymentMode: 'credit' }))).toContain('Credit trips must be for a saved customer, so they can be billed later.');
    expect(validateDailyTrip(t({ startKm: 100, closeKm: 90 }))).toContain('Closing km is less than starting km.');
    expect(validateDailyTrip(t({ customerName: ' ' }))).toHaveLength(1);
    expect(validateDailyTrip(t({ paymentMode: 'credit', customerId: 'c1', amount: 900 }))).toEqual([]);
  });

  it('adds up the day by payment mode and what is still to collect', () => {
    const s = summariseTrips([
      t({ amount: 500, startKm: 10, closeKm: 40 }),
      t({ amount: 300, tollParking: 50, paymentMode: 'upi', collected: true }),
      t({ amount: 1200, paymentMode: 'credit', customerId: 'c1' }),
      t({ amount: 800, paymentMode: 'credit', customerId: 'c1', invoiceId: 'inv' }),
    ]);
    expect(s).toMatchObject({ count: 4, km: 30, cash: 500, upi: 350, credit: 2000, total: 2850, toCollect: 500, creditUnbilled: 1200 });
    expect(tripKm({ startKm: 50, closeKm: null })).toBe(0);
  });

  it('bills a customer’s credit trips on one invoice, a line per trip plus toll', () => {
    const d = buildCreditInvoiceDraft(
      [
        t({ tripDate: '2026-12-09', amount: 1500, fromPlace: 'Office', toPlace: 'Airport', vehicleId: 'v1', startKm: 0, closeKm: 32, tollParking: 100 }),
        t({ tripDate: '2026-12-02', amount: 900 }),
      ],
      { id: 'c1', name: 'ABC Ltd', phone: '9847000000' },
      (id) => (id === 'v1' ? 'KL07CH5208' : '')
    );
    expect(d.customerId).toBe('c1');
    expect(d.items.map((i) => i.rate)).toEqual([900, 1500, 100]);
    expect(d.items[1].description).toBe('Trip 2026-12-09 · Office → Airport · KL07CH5208 · 32 km');
    expect(d.notes).toBe('2 trip(s) from 2026-12-02 to 2026-12-09.');
  });
});
