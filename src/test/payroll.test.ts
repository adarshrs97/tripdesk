import { describe, it, expect } from 'vitest';
import { calculateDriverSalary, AttendanceRecord } from '../engine/payroll';

const att = (date: string, status: AttendanceRecord['status'], extra: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  driverId: 'd1',
  date,
  status,
  officeTrips: 0,
  transferTrips: 0,
  nightTrips: 0,
  normalTrips: 0,
  commission: 0,
  ...extra,
});

describe('Driver salary (4.6)', () => {
  it('permanent: monthly salary less leave / half days, plus trip incentives and commission, less advances', () => {
    const rows = [
      att('2026-09-01', 'present', { officeTrips: 2, nightTrips: 1 }),
      att('2026-09-02', 'leave'),
      att('2026-09-03', 'half_day'),
      att('2026-09-04', 'reported_not_driving'),
      att('2026-09-05', 'present', { transferTrips: 1, commission: 300 }),
    ];
    const r = calculateDriverSalary(
      { id: 'd1', name: 'A', driverType: 'permanent', monthlySalary: 18000, incentiveRates: { office: 100, transfer: 150, night: 200 } },
      '2026-09',
      rows,
      [
        { id: 'a1', driverId: 'd1', date: '2026-09-10', amount: 2000 },
        { id: 'a2', driverId: 'd1', date: '2026-10-02', amount: 500 }, // after month end — not deducted
        { id: 'a3', driverId: 'd1', date: '2026-08-20', amount: 700, recoveredInMonth: '2026-08' }, // already recovered
      ]
    );
    // 1.5 unpaid days × 600/day = 900
    expect(r.basePay).toBe(17100);
    expect(r.incentives.total).toBe(2 * 100 + 150 + 200);
    expect(r.commission).toBe(300);
    expect(r.gross).toBe(17100 + 550 + 300);
    expect(r.advancesTotal).toBe(2000);
    expect(r.net).toBe(17950 - 2000);
    expect(r.unmarkedDays).toBe(25);
  });

  it('temporary: paid per day worked (half day = ½); leave and absence unpaid', () => {
    const r = calculateDriverSalary(
      { id: 'd1', name: 'T', driverType: 'temporary', dayRate: 900 },
      '2026-08',
      [att('2026-08-20', 'present'), att('2026-08-21', 'half_day'), att('2026-08-22', 'absent')],
      []
    );
    expect(r.basePay).toBe(1350);
    expect(r.net).toBe(1350);
  });

  it('warns when salary or day rate is missing instead of assuming a figure', () => {
    const r = calculateDriverSalary({ id: 'd1', name: 'X', driverType: 'vendor_supplied' }, '2026-08', [att('2026-08-01', 'present')], []);
    expect(r.basePay).toBe(0);
    expect(r.warnings.join(' ')).toMatch(/Day rate not set/);
  });
});
