import { describe, it, expect } from 'vitest';
import { calculateDriverSalary, AttendanceRecord, PayrollDriver } from '../engine/payroll';
import { driverAssignability, Driver } from '../services/mastersService';

const day = (n: number, status: AttendanceRecord['status'], extra: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  driverId: 'd1',
  date: `2026-12-0${n}`,
  status,
  officeTrips: 0,
  transferTrips: 0,
  nightTrips: 0,
  normalTrips: 0,
  commission: 0,
  ...extra,
});
const temp: PayrollDriver = { id: 'd1', name: 'A', driverType: 'temporary', dayRate: 900, dailyBataRate: 300 };

describe('Waiting bata: came in, no trip', () => {
  const days = [day(1, 'present'), day(2, 'reported_not_driving'), day(3, 'reported_not_driving')];

  it('pays the bata, not the full day rate, for a waiting day', () => {
    const r = calculateDriverSalary(temp, '2026-12', days, []);
    expect(r.basePay).toBe(900);
    expect(r.waitingBata).toBe(600);
    expect(r.gross).toBe(1500);
  });
  it('adds the bata for a driver paid a share of trips, who otherwise got nothing for waiting', () => {
    const r = calculateDriverSalary({ ...temp, payMode: 'percent', payPercent: 25 }, '2026-12', days, [], [4000]);
    expect(r.gross).toBe(1000 + 600);
  });
  it('without a bata amount a waiting day is still paid at the day rate, as before', () => {
    const r = calculateDriverSalary({ ...temp, dailyBataRate: null }, '2026-12', days, []);
    expect(r.basePay).toBe(2700);
    expect(r.waitingBata).toBe(0);
  });
  it('does not add bata on top of a permanent salary', () => {
    const r = calculateDriverSalary({ ...temp, driverType: 'permanent', monthlySalary: 31000 }, '2026-12', days, []);
    expect(r.waitingBata).toBe(0);
    expect(r.basePay).toBe(31000);
  });
});

describe('Incentive and extra work, each with what it was for', () => {
  it('lists every entry and adds them all into the pay', () => {
    const r = calculateDriverSalary(
      temp,
      '2026-12',
      [day(2, 'present', { otherWork: 200, otherWorkNote: 'Car wash' }), day(1, 'present', { commission: 150, commissionNote: 'Boat ride booking' })],
      []
    );
    expect(r.incentiveItems).toEqual([{ date: '2026-12-01', note: 'Boat ride booking', amount: 150 }]);
    expect(r.extraWorkItems).toEqual([{ date: '2026-12-02', note: 'Car wash', amount: 200 }]);
    expect(r.gross).toBe(1800 + 150 + 200);
  });
});

describe('Registered drivers have no validity window', () => {
  it('a temporary driver stays assignable whatever old end date is stored', () => {
    const d: Driver = { id: 'x', name: 'T', driverType: 'temporary', isActive: true, verificationStatus: 'active', validTo: '2026-01-01' };
    expect(driverAssignability(d).assignable).toBe(true);
  });
});
