import { describe, it, expect } from 'vitest';
import { vehicleLabel, searchVehicles } from '../components/common/vehicleSearch';
import { DailyTrip, searchTrips } from '../services/dailyTripsService';
import { upcomingEnquiries, enquiryDays } from '../engine/dispatch/enquiries';
import { CustomerEnquiry } from '../engine/dispatch/types';

describe('A vehicle whose model field is only a year', () => {
  const tempo = { id: '1', displayRegNo: 'KL20F9899', regNo: 'KL20F9899', makeModel: '2013', vehicleType: 'tempo_traveller' } as any;
  it('is still shown as a Tempo Traveller', () => {
    expect(vehicleLabel(tempo)).toBe('Tempo Traveller 2013 · KL20F9899');
    expect(searchVehicles([tempo], 'tempo')).toHaveLength(1);
  });
});

describe('Searching daily trips across all dates', () => {
  const t = (id: string, tripDate: string, p: Partial<DailyTrip>): DailyTrip => ({ id, tripDate, customerName: 'x', amount: 0, tollParking: 0, paymentMode: 'cash', collected: false, ...p });
  const trips = [
    t('a', '2026-12-10', { customerName: 'Mahantesh', fromPlace: 'Trivandrum', toPlace: 'Kochi' }),
    t('b', '2027-01-07', { customerName: 'Sindhu', customerPhone: '98470 11111', vehicleId: 'v1' }),
  ];
  const names = (v?: string | null) => (v === 'v1' ? 'Innova KL-74-E-3694' : '');
  it('matches customer, place, phone, vehicle or date, newest first', () => {
    const ids = (q: string) => searchTrips(trips, q, names, () => '').map((x) => x.id);
    expect(ids('kochi')).toEqual(['a']);
    expect(ids('9847011111')).toEqual(['b']);
    expect(ids('innova')).toEqual(['b']);
    expect(ids('07/01/2027')).toEqual(['b']);
    expect(ids('')).toEqual(['b', 'a']);
  });
});

describe('Future bookings by travel date', () => {
  const e = (id: string, startDate: string, endDate: string, status: CustomerEnquiry['status'] = 'new') => ({ id, startDate, endDate, status }) as CustomerEnquiry;
  it('lists what has not finished yet, soonest first, without lost ones', () => {
    const list = [e('late', '2027-02-22', '2027-02-22'), e('past', '2026-11-01', '2026-11-02'), e('soon', '2027-02-05', '2027-02-07', 'quoted'), e('lost', '2027-01-01', '2027-01-01', 'lost')];
    expect(upcomingEnquiries(list, '2026-12-11').map((x) => x.id)).toEqual(['soon', 'late']);
  });
  it('counts days from the dates', () => {
    expect(enquiryDays('2027-02-05', '2027-02-07')).toBe(3);
    expect(enquiryDays('2027-02-07', '2027-02-05')).toBe(1);
  });
});
