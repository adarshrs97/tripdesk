import { describe, it, expect, vi } from 'vitest';
vi.mock('../lib/supabase', async (orig) => ({ ...(await orig<any>()), isSupabaseConfigured: false }));
import { DailyTrip, findLikelyDuplicate, mapDailyTripRow, summariseTrips, tripMargin, validateDailyTrip } from '../services/dailyTripsService';
import { mapCustomerRow, mapDriverRow, mapVendorRow } from '../services/mastersService';
import { searchVehicles, vehicleLabel } from '../components/common/vehicleSearch';

const t = (p: Partial<DailyTrip>): DailyTrip => ({
  id: Math.random().toString(),
  tripDate: '2026-12-11',
  customerName: 'Anand',
  amount: 1000,
  tollParking: 0,
  paymentMode: 'cash',
  collected: false,
  ...p,
});

describe('Daily trips: cost, commission and margin', () => {
  it('margin is amount less cost and commission; toll and parking are passed through', () => {
    expect(tripMargin(t({ amount: 3000, tollParking: 200, costAmount: 1800, commissionAmount: 300 }))).toBe(900);
  });
  it('has no margin until the cost is entered', () => {
    expect(tripMargin(t({ commissionAmount: 100 }))).toBeNull();
    const s = summariseTrips([t({ costAmount: 600 }), t({})]);
    expect(s.margin).toBe(400);
    expect(s.withoutCost).toBe(1);
  });
  it('keeps the parking part of toll_parking, and old rows read as all toll', () => {
    expect(mapDailyTripRow({ toll_parking: 150, parking: 50 })).toMatchObject({ tollParking: 150, parking: 50 });
    expect(mapDailyTripRow({ toll_parking: 150 })).toMatchObject({ tollParking: 150, parking: 0, costAmount: null, commissionAmount: 0 });
  });
  it('rejects negative cost or commission', () => {
    expect(validateDailyTrip(t({ costAmount: -1 }))).toHaveLength(1);
    expect(validateDailyTrip(t({ commissionAmount: -1 }))).toHaveLength(1);
  });
});

describe('Daily trips: likely duplicates', () => {
  const base = t({ id: 'a', vehicleId: 'v1', startKm: 100, startTime: '09:00', endTime: '11:00', fromPlace: 'Pattom', toPlace: 'Airport' });
  it('catches the same vehicle at the same starting km or overlapping time', () => {
    expect(findLikelyDuplicate(t({ vehicleId: 'v1', startKm: 100, customerName: 'Other' }), [base])?.reason).toMatch(/starting km/);
    expect(findLikelyDuplicate(t({ vehicleId: 'v1', startTime: '10:00', customerName: 'Other' }), [base])?.reason).toMatch(/time/);
  });
  it('catches the same customer on the same route', () => {
    expect(findLikelyDuplicate(t({ fromPlace: 'pattom ', toPlace: 'AIRPORT' }), [base])?.reason).toMatch(/route/);
  });
  it('leaves genuine second trips alone', () => {
    expect(findLikelyDuplicate(t({ fromPlace: 'Pattom', toPlace: 'Airport', startTime: '18:00' }), [base])).toBeNull();
    expect(findLikelyDuplicate(t({ fromPlace: 'Airport', toPlace: 'Pattom' }), [base])).toBeNull();
    expect(findLikelyDuplicate(t({ vehicleId: 'v1', startTime: '11:00', startKm: 140, customerName: 'Other' }), [base])).toBeNull();
    expect(findLikelyDuplicate(base, [base])).toBeNull();
  });
});

describe('Vehicle search starts from the model', () => {
  const list = [
    { id: '1', displayRegNo: 'KL-01-AA-1111', regNo: 'KL01AA1111', makeModel: 'Innova', vehicleType: 'innova' },
    { id: '2', displayRegNo: 'KL-07-BB-2222', regNo: 'KL07BB2222', makeModel: 'Ertiga', vehicleType: 'ertiga' },
    { id: '3', displayRegNo: 'KL-01-CC-3333', regNo: 'KL01CC3333', makeModel: null, vehicleType: 'sedan' },
  ] as any[];
  it('labels and sorts by model', () => {
    expect(vehicleLabel(list[1])).toBe('Ertiga · KL-07-BB-2222');
    expect(vehicleLabel(list[2])).toBe('Sedan · KL-01-CC-3333');
    expect(searchVehicles(list, '').map((v) => v.id)).toEqual(['2', '1', '3']);
  });
  it('finds by model, or by number typed without dashes', () => {
    expect(searchVehicles(list, 'ert').map((v) => v.id)).toEqual(['2']);
    expect(searchVehicles(list, 'cc3333').map((v) => v.id)).toEqual(['3']);
    expect(searchVehicles(list, 'innova 1111').map((v) => v.id)).toEqual(['1']);
  });
});

describe('New vendor, driver and customer fields', () => {
  it('reads them from the database, with safe defaults', () => {
    expect(mapVendorRow({ is_blocked: true, block_reason: 'No show', notes: 'x', operating_areas: [{ city: 'Munnar' }] })).toMatchObject({ isBlocked: true, blockReason: 'No show', notes: 'x', operatingAreas: [{ city: 'Munnar' }] });
    expect(mapVendorRow({})).toMatchObject({ isBlocked: false, operatingAreas: [] });
    expect(mapDriverRow({ emergency_contact_phone_2: '98', owner_driver: true })).toMatchObject({ emergencyContactPhone2: '98', ownerDriver: true });
    expect(mapCustomerRow({ country: 'UAE', travel_segment: 'tourist', tour_interest: 'both' })).toMatchObject({ country: 'UAE', travelSegment: 'tourist', tourInterest: 'both' });
  });
});
