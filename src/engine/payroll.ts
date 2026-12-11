// Driver salary & attendance calculation (requirements 4.6, 4.2a). Pure: no UI / DB imports.

export type AttendanceStatus = 'present' | 'half_day' | 'leave' | 'reported_not_driving' | 'absent';

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  half_day: 'Half day',
  leave: 'Leave',
  reported_not_driving: 'Waiting (no trip)',
  absent: 'Absent',
};

export interface AttendanceRecord {
  driverId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  officeTrips: number;
  transferTrips: number;
  nightTrips: number;
  normalTrips: number;
  commission: number; // for trips / guest activities the driver brought in
  /** Extra pay for other work that day (washing, errands, standby…). */
  otherWork?: number;
  /** What the incentive (commission) and the extra-work amounts were for. */
  commissionNote?: string;
  otherWorkNote?: string;
  notes?: string;
}

export interface PayItem {
  date: string;
  note: string;
  amount: number;
}

export interface IncentiveRates {
  office?: number;
  transfer?: number;
  night?: number;
  normal?: number;
}

export interface PayrollDriver {
  id: string;
  name: string;
  driverType: 'permanent' | 'temporary' | 'vendor_supplied';
  monthlySalary?: number | null;
  dayRate?: number | null;
  /** Minimum for a day the driver came in and waited without a trip (temporary / vendor drivers). */
  dailyBataRate?: number | null;
  incentiveRates?: IncentiveRates;
  /** 'percent': paid a share of each trip's amount (with a minimum per trip) instead of salary / day rate. */
  payMode?: 'fixed' | 'percent';
  payPercent?: number | null;
  payMinAmount?: number | null;
}

export interface AdvanceRecord {
  id: string;
  driverId: string;
  date: string;
  amount: number;
  recoveredInMonth?: string | null;
}

export interface SalaryResult {
  driverId: string;
  month: string;
  daysInMonth: number;
  presentDays: number; // present + reported-not-driving (paid), half days count 0.5
  halfDays: number;
  leaveDays: number;
  absentDays: number;
  unmarkedDays: number;
  basePay: number;
  basis: string; // how base pay was worked out
  incentives: { office: number; transfer: number; night: number; normal: number; total: number };
  tripCounts: { office: number; transfer: number; night: number; normal: number };
  commission: number;
  otherWork: number;
  waitingDays: number;
  waitingBata: number;
  incentiveItems: PayItem[];
  extraWorkItems: PayItem[];
  gross: number;
  advances: AdvanceRecord[];
  advancesTotal: number;
  net: number;
  warnings: string[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Permanent drivers: monthly salary, less 1 day's pay per leave/absent day and half a day per half day
 *   (per-day = salary ÷ days in month). Unmarked days are treated as paid but reported as a warning.
 * Temporary / vendor-supplied: day rate × days worked (half day = ½), settled per assignment.
 *   With a waiting bata set, a "reported, no trip" day earns the bata instead of the day rate.
 * Plus trip-type incentives and commission, less unrecovered advances given up to month end.
 */
export function calculateDriverSalary(
  driver: PayrollDriver,
  month: string,
  attendance: AttendanceRecord[],
  advances: AdvanceRecord[],
  /** Amounts of this driver's trips (bookings) in the month, for drivers paid a percentage. */
  tripAmounts: number[] = []
): SalaryResult {
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const monthEnd = `${month}-${String(daysInMonth).padStart(2, '0')}`;
  const mine = attendance.filter((a) => a.driverId === driver.id && a.date.startsWith(month));
  const byDate = new Map(mine.map((a) => [a.date, a]));

  let present = 0;
  let half = 0;
  let leave = 0;
  let absent = 0;
  for (const a of byDate.values()) {
    if (a.status === 'present' || a.status === 'reported_not_driving') present++;
    else if (a.status === 'half_day') half++;
    else if (a.status === 'leave') leave++;
    else if (a.status === 'absent') absent++;
  }
  const unmarked = daysInMonth - byDate.size;
  const warnings: string[] = [];
  const waitingDays = [...byDate.values()].filter((a) => a.status === 'reported_not_driving').length;
  // Salary already covers a permanent driver's waiting days
  const bata = driver.driverType === 'permanent' ? 0 : Number(driver.dailyBataRate || 0);
  const waitingBata = round2(waitingDays * bata);

  let basePay = 0;
  let basis = '';
  if (driver.payMode === 'percent' && Number(driver.payPercent) > 0 && driver.driverType === 'permanent') {
    // Permanent drivers: a fixed minimum salary, or the agreed share (e.g. 20-25%) of what customers paid, whichever is higher.
    const pct = Number(driver.payPercent);
    const salary = Number(driver.monthlySalary || 0);
    const perDay = salary / daysInMonth;
    const unpaidDays = leave + absent + half * 0.5;
    const minimum = round2(Math.max(0, salary - perDay * unpaidDays));
    const revenue = tripAmounts.reduce((s, a) => s + Math.max(0, a), 0);
    const share = round2((revenue * pct) / 100);
    basePay = Math.max(minimum, share);
    basis =
      share > minimum
        ? `${pct}% of ₹${revenue.toLocaleString('en-IN')} customer amount (above the ₹${minimum.toLocaleString('en-IN')} minimum)`
        : `Minimum salary ₹${minimum.toLocaleString('en-IN')} (${pct}% of ₹${revenue.toLocaleString('en-IN')} = ₹${share.toLocaleString('en-IN')} is lower)`;
    if (!salary) warnings.push('Minimum monthly salary not set for this driver.');
    if (unmarked > 0) warnings.push(`${unmarked} day(s) not marked — paid as worked.`);
  } else if (driver.payMode === 'percent' && Number(driver.payPercent) > 0) {
    const pct = Number(driver.payPercent);
    const min = Number(driver.payMinAmount || 0);
    basePay = round2(tripAmounts.reduce((sum, amt) => sum + Math.max(Math.round((Math.max(0, amt) * pct) / 100), min), 0));
    basis = `${tripAmounts.length} trip(s) × ${pct}%${min ? ` (min ₹${min.toLocaleString('en-IN')} per trip)` : ''}`;
    if (tripAmounts.length === 0) warnings.push('No trips found for this driver this month.');
    if (driver.driverType !== 'permanent' && waitingDays > 0 && !bata) warnings.push(`${waitingDays} waiting day(s) earn nothing. Set a waiting bata.`);
  } else if (driver.driverType === 'permanent') {
    const salary = Number(driver.monthlySalary || 0);
    if (!salary) warnings.push('Monthly salary not set for this driver.');
    const perDay = salary / daysInMonth;
    const unpaidDays = leave + absent + half * 0.5;
    basePay = round2(Math.max(0, salary - perDay * unpaidDays));
    basis = `₹${salary.toLocaleString('en-IN')} − ${unpaidDays} unpaid day(s) × ₹${round2(perDay)}`;
    if (unmarked > 0) warnings.push(`${unmarked} day(s) not marked — paid as worked.`);
  } else {
    const rate = Number(driver.dayRate || 0);
    if (!rate) warnings.push('Day rate not set for this driver.');
    const worked = present - (bata ? waitingDays : 0) + half * 0.5;
    basePay = round2(rate * worked);
    basis = `${worked} day(s) worked × ₹${rate}`;
  }

  const r = driver.incentiveRates || {};
  const tripCounts = {
    office: mine.reduce((s, a) => s + (a.officeTrips || 0), 0),
    transfer: mine.reduce((s, a) => s + (a.transferTrips || 0), 0),
    night: mine.reduce((s, a) => s + (a.nightTrips || 0), 0),
    normal: mine.reduce((s, a) => s + (a.normalTrips || 0), 0),
  };
  const incentives = {
    office: round2(tripCounts.office * Number(r.office || 0)),
    transfer: round2(tripCounts.transfer * Number(r.transfer || 0)),
    night: round2(tripCounts.night * Number(r.night || 0)),
    normal: round2(tripCounts.normal * Number(r.normal || 0)),
    total: 0,
  };
  incentives.total = round2(incentives.office + incentives.transfer + incentives.night + incentives.normal);
  const commission = round2(mine.reduce((s, a) => s + Number(a.commission || 0), 0));
  const otherWork = round2(mine.reduce((s, a) => s + Number(a.otherWork || 0), 0));

  const items = (amount: 'commission' | 'otherWork', note: 'commissionNote' | 'otherWorkNote'): PayItem[] =>
    mine
      .filter((a) => Number(a[amount] || 0) > 0)
      .map((a) => ({ date: a.date, note: a[note]?.trim() || '', amount: Number(a[amount]) }))
      .sort((a, b) => a.date.localeCompare(b.date));

  const due = advances.filter(
    (a) => a.driverId === driver.id && a.date <= monthEnd && (!a.recoveredInMonth || a.recoveredInMonth === month)
  );
  const advancesTotal = round2(due.reduce((s, a) => s + Number(a.amount || 0), 0));
  const gross = round2(basePay + waitingBata + incentives.total + commission + otherWork);
  const net = round2(gross - advancesTotal);
  if (net < 0) warnings.push('Advances exceed this month\'s pay; the balance carries to next month.');

  return {
    driverId: driver.id,
    month,
    daysInMonth,
    presentDays: present,
    halfDays: half,
    leaveDays: leave,
    absentDays: absent,
    unmarkedDays: unmarked,
    basePay,
    basis,
    incentives,
    tripCounts,
    commission,
    otherWork,
    waitingDays,
    waitingBata,
    incentiveItems: items('commission', 'commissionNote'),
    extraWorkItems: items('otherWork', 'otherWorkNote'),
    gross,
    advances: due,
    advancesTotal,
    net,
    warnings,
  };
}
