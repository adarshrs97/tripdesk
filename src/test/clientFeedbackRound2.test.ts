import { describe, it, expect, vi } from 'vitest';
vi.mock('../lib/supabase', async (orig) => ({ ...(await orig<any>()), isSupabaseConfigured: false }));
import { calculateDriverSalary } from '../engine/payroll';
import { inferServiceType } from '../engine/dispatch/types';
import { cleanPhones, mapVehicleRow, mapVendorRow } from '../services/mastersService';
import { vendorTermsSummary } from '../components/masters/VendorModal';

describe('Permanent driver pay: minimum or % of customer amount, whichever is higher', () => {
  const driver = { id: 'd1', name: 'Hemanth', driverType: 'permanent' as const, monthlySalary: 15000, payMode: 'percent' as const, payPercent: 20 };
  const fullMonth = Array.from({ length: 30 }, (_, i) => ({
    driverId: 'd1',
    date: `2026-11-${String(i + 1).padStart(2, '0')}`,
    status: 'present' as const,
    officeTrips: 0,
    transferTrips: 0,
    nightTrips: 0,
    normalTrips: 0,
    commission: 0,
  }));

  it('pays the minimum when the share is lower', () => {
    const r = calculateDriverSalary(driver, '2026-11', fullMonth, [], [20000, 30000]);
    expect(r.basePay).toBe(15000);
    expect(r.basis).toMatch(/Minimum salary/);
  });

  it('pays the share when it is higher', () => {
    const r = calculateDriverSalary(driver, '2026-11', fullMonth, [], [60000, 40000]);
    expect(r.basePay).toBe(20000);
    expect(r.basis).toMatch(/20% of ₹1,00,000/);
  });

  it('adds guest-activity commission and other work on top', () => {
    const days = fullMonth.map((d, i) => (i === 0 ? { ...d, commission: 500, otherWork: 300 } : d));
    const r = calculateDriverSalary(driver, '2026-11', days, [], []);
    expect(r.commission).toBe(500);
    expect(r.otherWork).toBe(300);
    expect(r.gross).toBe(15800);
  });

  it('temporary drivers on percent pay still use the per-trip rule', () => {
    const r = calculateDriverSalary({ ...driver, driverType: 'temporary', payMinAmount: 500 }, '2026-11', [], [], [1000, 4000]);
    expect(r.basePay).toBe(500 + 800);
  });
});

describe('Service type: tour packages are kept apart', () => {
  it('uses the saved service type', () => {
    expect(inferServiceType({ serviceType: 'day_trip' })).toBe('day_trip');
  });
  it('treats older package enquiries and quotes with stay as tour packages', () => {
    expect(inferServiceType({ requirement: 'Trip / package' })).toBe('tour_package');
    expect(inferServiceType({ stay: { required: true } })).toBe('tour_package');
    expect(inferServiceType({ activities: [{}] })).toBe('tour_package');
  });
  it('contracts and plain vehicle work', () => {
    expect(inferServiceType({ customerType: 'long_term' })).toBe('contract');
    expect(inferServiceType({ requirement: 'Vehicle with driver' })).toBe('taxi');
  });
});

describe('Multiple phone numbers', () => {
  it('drops blanks, repeats and the main number', () => {
    expect(cleanPhones(['  ', '98470 12345', '+91 9847012345', '9446000000', '9995551111'], '9995551111')).toEqual(['98470 12345', '9446000000']);
  });
});

describe('Permanent / On-call vendors and vehicles', () => {
  it('existing hired vehicles read as on call, others as permanent', () => {
    expect(mapVehicleRow({ id: 'v', reg_no: 'KL07CH5208', ownership: 'hired' }).engagement).toBe('on_call');
    expect(mapVehicleRow({ id: 'v', reg_no: 'KL01', ownership: 'owned' }).engagement).toBe('permanent');
    expect(mapVehicleRow({ id: 'v', reg_no: 'KL01', ownership: 'hired', engagement: 'permanent' }).engagement).toBe('permanent');
  });

  it('summarises on-call terms', () => {
    const lump = mapVendorRow({ id: 'a', name: 'A', engagement: 'on_call', on_call_rate_mode: 'lump_sum', on_call_rate: 3500 });
    expect(vendorTermsSummary(lump)).toBe('₹3,500 for the job');
    const extras = mapVendorRow({ id: 'b', name: 'B', engagement: 'on_call', on_call_rate_mode: 'rate_plus_extras', on_call_rate: 2500, additional_km_rate: 14, toll_extra: true, parking_extra: true });
    expect(vendorTermsSummary(extras)).toBe('₹2,500 + ₹14/extra km, toll, parking');
    expect(vendorTermsSummary(mapVendorRow({ id: 'c', name: 'C' }))).toBe('—');
  });
});
