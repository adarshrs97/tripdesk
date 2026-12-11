import React, { useEffect, useMemo, useState } from 'react';
import { InfoTip } from '../help/InfoTip';
import { Users, CalendarDays, Wallet, Calculator, Wand2, Save, CheckCircle2 } from 'lucide-react';
import { MastersService, Driver } from '../../services/mastersService';
import { StaffService } from '../../services/staffService';
import { DispatchService } from '../../services/dispatchService';
import type { Booking } from '../../engine/dispatch/types';
import {
  AttendanceRecord,
  AttendanceStatus,
  ATTENDANCE_LABELS,
  AdvanceRecord,
  calculateDriverSalary,
  SalaryResult,
} from '../../engine/payroll';

type Tab = 'daily' | 'register' | 'advances' | 'salary';

const today = () => new Date().toISOString().slice(0, 10);
const thisMonth = () => today().slice(0, 7);
const inr = (n: number) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const SHORT: Record<AttendanceStatus, string> = { present: 'P', half_day: '½', leave: 'L', reported_not_driving: 'R', absent: 'A' };
const CELL: Record<AttendanceStatus, string> = {
  present: 'bg-emerald-100 text-emerald-900',
  half_day: 'bg-sky-100 text-sky-900',
  leave: 'bg-amber-100 text-amber-900',
  reported_not_driving: 'bg-violet-100 text-violet-900',
  absent: 'bg-red-100 text-red-900',
};

const input = 'px-2.5 py-1.5 border border-gray-500 rounded-md bg-white text-gray-900 text-xs focus:outline-none focus:ring-2 focus:ring-brand';
const blank = (driverId: string, date: string): AttendanceRecord => ({
  driverId,
  date,
  status: 'present',
  officeTrips: 0,
  transferTrips: 0,
  nightTrips: 0,
  normalTrips: 0,
  commission: 0,
  notes: '',
});

export const StaffAttendanceView: React.FC = () => {
  const [tab, setTab] = useState<Tab>('daily');
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [date, setDate] = useState(today());
  const [month, setMonth] = useState(thisMonth());
  const [day, setDay] = useState<Record<string, AttendanceRecord | undefined>>({});
  const [monthRows, setMonthRows] = useState<AttendanceRecord[]>([]);
  const [advances, setAdvances] = useState<AdvanceRecord[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [settled, setSettled] = useState<Array<{ driverId: string; net: number; settledAt: string }>>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [adv, setAdv] = useState({ driverId: '', date: today(), amount: '', mode: 'cash' as 'cash' | 'upi' | 'bank_transfer', note: '' });

  const active = drivers.filter((d) => d.isActive && d.verificationStatus !== 'inactive');

  const flash = (ok: boolean, text: string) => {
    setMsg({ ok, text });
    setTimeout(() => setMsg(null), 4000);
  };

  useEffect(() => {
    MastersService.getDrivers().then(setDrivers);
    StaffService.getAdvances().then(setAdvances);
  }, []);

  // Daily: load the chosen date
  useEffect(() => {
    StaffService.getAttendance(date.slice(0, 7)).then((rows) => {
      const map: Record<string, AttendanceRecord> = {};
      for (const r of rows.filter((x) => x.date === date)) map[r.driverId] = r;
      setDay(map);
    });
  }, [date]);

  // Register / salary: load the month
  const reloadMonth = () => {
    StaffService.getAttendance(month).then(setMonthRows);
    StaffService.getSettlements(month).then(setSettled);
    DispatchService.getBookings().then(setBookings).catch(() => setBookings([]));
  };
  useEffect(reloadMonth, [month]);

  const setDriverDay = (driverId: string, patch: Partial<AttendanceRecord>) =>
    setDay((prev) => ({ ...prev, [driverId]: { ...(prev[driverId] || blank(driverId, date)), ...patch } }));

  const fillFromLedger = async () => {
    const suggested = await StaffService.suggestFromLedger(date);
    if (suggested.length === 0) return flash(false, 'No ledger trips found for this date.');
    setDay((prev) => {
      const next = { ...prev };
      for (const s of suggested) if (!next[s.driverId]) next[s.driverId] = s;
      return next;
    });
    flash(true, `Filled ${suggested.length} driver(s) from the ledger. Review and save.`);
  };

  const saveDay = async () => {
    const rows = Object.values(day).filter((r): r is AttendanceRecord => Boolean(r));
    if (rows.length === 0) return flash(false, 'Mark at least one driver first.');
    const vague = rows.find((r) => (r.commission > 0 && !r.commissionNote?.trim()) || ((r.otherWork || 0) > 0 && !r.otherWorkNote?.trim()));
    if (vague) return flash(false, `Write what the amount was for (${drivers.find((d) => d.id === vague.driverId)?.name || 'driver'}).`);
    setBusy(true);
    try {
      await StaffService.saveAttendance(rows);
      flash(true, `Attendance saved for ${rows.length} driver(s) on ${date}.`);
      if (date.startsWith(month)) reloadMonth();
    } catch (e: any) {
      flash(false, `Not saved: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const markAllPresent = () => {
    const next = { ...day };
    for (const d of active) if (!next[d.id]) next[d.id] = blank(d.id, date);
    setDay(next);
  };

  const daysInMonth = Number(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate());
  const salaries: SalaryResult[] = useMemo(
    () =>
      active.map((d) =>
        calculateDriverSalary(
          { id: d.id, name: d.name, driverType: d.driverType, monthlySalary: d.monthlySalary, dayRate: d.dayRate, dailyBataRate: d.dailyBataRate, incentiveRates: d.incentiveRates, payMode: d.payMode, payPercent: d.payPercent, payMinAmount: d.payMinAmount },
          month,
          monthRows,
          advances,
          // Percentage pay: each non-cancelled booking this driver drove in the month, at its agreed amount
          bookings
            .filter((b) => b.allocatedDriverId === d.id && b.status !== 'cancelled' && (b.pickupDateTime || '').slice(0, 7) === month)
            .map((b) => Number(b.agreedEstimatedTotal || 0))
        )
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [drivers, monthRows, advances, month, bookings]
  );

  const savePay = async (d: Driver, patch: Partial<Driver>) => {
    try {
      const saved = await MastersService.saveDriver({ ...d, ...patch });
      setDrivers((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
    } catch (e: any) {
      flash(false, `Not saved: ${e.message}`);
    }
  };

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: 'daily', label: 'Daily attendance', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'register', label: 'Monthly register', icon: <Users className="w-4 h-4" /> },
    { id: 'advances', label: 'Salary advances', icon: <Wallet className="w-4 h-4" /> },
    { id: 'salary', label: 'Salary & settlement', icon: <Calculator className="w-4 h-4" /> },
  ];

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-5 text-gray-900">
      <div className="bg-white border border-gray-300 p-5 rounded-xl shadow-xs">
        <h2 className="text-xl font-heading font-bold flex items-center gap-2">
          <Users className="w-5 h-5 text-brand" /> Staff &amp; Driver Attendance
        </h2>
        <p className="text-xs text-gray-700 mt-1">
          Mark daily attendance, record salary advances, and settle monthly pay with trip incentives. Temporary and vendor drivers are paid per day worked.
        </p>
        <div role="tablist" className="flex flex-wrap gap-1.5 mt-4" data-guide-step="staff-tabs" data-guide-title="Daily → Register → Advances → Settlement" data-guide-text="Mark attendance every day, check the month grid, record advances, then settle salaries at month end.">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                tab === t.id ? 'bg-brand text-white border-brand' : 'bg-white text-gray-900 border-gray-400 hover:border-brand'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div role="status" className={`p-3 rounded-lg border text-xs font-semibold ${msg.ok ? 'bg-emerald-50 border-emerald-400 text-emerald-900' : 'bg-red-50 border-red-400 text-red-900'}`}>
          {msg.text}
        </div>
      )}

      {active.length === 0 && <div className="p-4 bg-white border border-gray-300 rounded-xl text-sm">No active drivers. Add drivers in Fleet &amp; Drivers first.</div>}

      {tab === 'daily' && active.length > 0 && (
        <div className="bg-white border border-gray-300 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold">
              <span className="block mb-1">Date</span>
              <input type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} className={input} />
            </label>
            <button onClick={fillFromLedger} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-gray-500 bg-white hover:border-brand">
              <Wand2 className="w-4 h-4" /> Fill from ledger
            </button>
            <button onClick={markAllPresent} className="px-3 py-2 text-xs font-semibold rounded-lg border border-gray-500 bg-white hover:border-brand">
              Mark unmarked as present
            </button>
            <button onClick={saveDay} disabled={busy} className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand text-white hover:bg-brand-dark disabled:opacity-50">
              <Save className="w-4 h-4" /> Save attendance
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[1080px]">
              <thead className="bg-gray-100 text-gray-900">
                <tr>
                  <th className="text-left px-2 py-2">Driver</th>
                  <th className="text-left px-2 py-2">Status<InfoTip term="attendanceStatus" /></th>
                  <th className="px-2 py-2">Office</th>
                  <th className="px-2 py-2">Transfer</th>
                  <th className="px-2 py-2">Night</th>
                  <th className="px-2 py-2">Normal</th>
                  <th className="text-left px-2 py-2">Incentive: what for / ₹</th>
                  <th className="text-left px-2 py-2">Extra work: what for / ₹</th>
                  <th className="text-left px-2 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {active.map((d) => {
                  const r = day[d.id];
                  return (
                    <tr key={d.id}>
                      <td className="px-2 py-1.5">
                        <div className="font-semibold">{d.name}</div>
                        <div className="text-[11px] text-gray-700">{d.driverType.replace('_', '-')}</div>
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          aria-label={`Attendance for ${d.name}`}
                          value={r?.status || ''}
                          onChange={(e) => (e.target.value ? setDriverDay(d.id, { status: e.target.value as AttendanceStatus }) : setDay((p) => ({ ...p, [d.id]: undefined })))}
                          className={input}
                        >
                          <option value="">— not marked —</option>
                          {(Object.keys(ATTENDANCE_LABELS) as AttendanceStatus[]).map((s) => (
                            <option key={s} value={s}>
                              {ATTENDANCE_LABELS[s]}
                            </option>
                          ))}
                        </select>
                      </td>
                      {(['officeTrips', 'transferTrips', 'nightTrips', 'normalTrips'] as const).map((k) => (
                        <td key={k} className="px-2 py-1.5 text-center">
                          <input
                            type="number"
                            min={0}
                            aria-label={`${k.replace('Trips', '')} trips for ${d.name}`}
                            disabled={!r}
                            value={r?.[k] ?? 0}
                            onChange={(e) => setDriverDay(d.id, { [k]: Math.max(0, Number(e.target.value)) } as any)}
                            className={`${input} w-16 text-center disabled:bg-gray-100`}
                          />
                        </td>
                      ))}
                      {(
                        [
                          ['Incentive', 'commissionNote', 'commission', 'e.g. guest boat ride'],
                          ['Extra work', 'otherWorkNote', 'otherWork', 'e.g. car wash'],
                        ] as const
                      ).map(([what, noteKey, amountKey, hint]) => (
                        <td key={what} className="px-2 py-1.5">
                          <div className="flex gap-1">
                            <input
                              aria-label={`${what} description for ${d.name}`}
                              placeholder={hint}
                              disabled={!r}
                              value={r?.[noteKey] || ''}
                              onChange={(e) => setDriverDay(d.id, { [noteKey]: e.target.value })}
                              className={`${input} w-32 disabled:bg-gray-100`}
                            />
                            <input
                              type="number"
                              min={0}
                              aria-label={`${what} amount for ${d.name}`}
                              placeholder="₹"
                              disabled={!r}
                              value={r?.[amountKey] || ''}
                              onChange={(e) => setDriverDay(d.id, { [amountKey]: Math.max(0, Number(e.target.value)) })}
                              className={`${input} w-20 text-right disabled:bg-gray-100`}
                            />
                          </div>
                        </td>
                      ))}
                      <td className="px-2 py-1.5">
                        <input
                          aria-label={`Notes for ${d.name}`}
                          disabled={!r}
                          value={r?.notes || ''}
                          onChange={(e) => setDriverDay(d.id, { notes: e.target.value })}
                          className={`${input} w-full disabled:bg-gray-100`}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(tab === 'register' || tab === 'salary') && active.length > 0 && (
        <label className="text-xs font-semibold inline-flex items-center gap-2 bg-white border border-gray-300 rounded-lg px-3 py-2">
          Month
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className={input} />
        </label>
      )}

      {tab === 'register' && active.length > 0 && (
        <div className="bg-white border border-gray-300 rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap gap-2 text-[11px]">
            {(Object.keys(SHORT) as AttendanceStatus[]).map((s) => (
              <span key={s} className={`px-2 py-0.5 rounded font-semibold ${CELL[s]}`}>
                {SHORT[s]} = {ATTENDANCE_LABELS[s]}
              </span>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="text-[11px] border-collapse">
              <thead>
                <tr>
                  <th className="sticky left-0 bg-white text-left px-2 py-1 border border-gray-300">Driver</th>
                  {Array.from({ length: daysInMonth }, (_, i) => (
                    <th key={i} className="px-1 py-1 border border-gray-300 w-7 text-center">
                      {i + 1}
                    </th>
                  ))}
                  <th className="px-2 py-1 border border-gray-300">Worked</th>
                </tr>
              </thead>
              <tbody>
                {active.map((d) => {
                  const s = salaries.find((x) => x.driverId === d.id)!;
                  return (
                    <tr key={d.id}>
                      <td className="sticky left-0 bg-white px-2 py-1 border border-gray-300 font-semibold whitespace-nowrap">{d.name}</td>
                      {Array.from({ length: daysInMonth }, (_, i) => {
                        const dt = `${month}-${String(i + 1).padStart(2, '0')}`;
                        const r = monthRows.find((x) => x.driverId === d.id && x.date === dt);
                        return (
                          <td key={i} className={`border border-gray-300 text-center font-bold ${r ? CELL[r.status] : ''}`} title={r ? ATTENDANCE_LABELS[r.status] : 'Not marked'}>
                            {r ? SHORT[r.status] : ''}
                          </td>
                        );
                      })}
                      <td className="px-2 py-1 border border-gray-300 text-center font-semibold">{s.presentDays + s.halfDays * 0.5}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'advances' && active.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <form
            className="bg-white border border-gray-300 rounded-xl p-4 space-y-3 text-xs"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!adv.driverId) return flash(false, 'Pick a driver.');
              try {
                await StaffService.addAdvance({ driverId: adv.driverId, date: adv.date, amount: Number(adv.amount), mode: adv.mode, note: adv.note });
                setAdvances(await StaffService.getAdvances());
                setAdv({ ...adv, amount: '', note: '' });
                flash(true, 'Advance recorded.');
              } catch (err: any) {
                flash(false, err.message);
              }
            }}
          >
            <h3 className="font-bold text-sm">Record an advance<InfoTip term="salaryAdvance" /></h3>
            <label className="block font-semibold">
              Driver
              <select value={adv.driverId} onChange={(e) => setAdv({ ...adv, driverId: e.target.value })} className={`${input} w-full mt-1`} required>
                <option value="">— pick —</option>
                {active.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block font-semibold">
                Date
                <input type="date" value={adv.date} onChange={(e) => setAdv({ ...adv, date: e.target.value })} className={`${input} w-full mt-1`} required />
              </label>
              <label className="block font-semibold">
                Amount ₹
                <input type="number" min={1} value={adv.amount} onChange={(e) => setAdv({ ...adv, amount: e.target.value })} className={`${input} w-full mt-1`} required />
              </label>
            </div>
            <label className="block font-semibold">
              Paid by
              <select value={adv.mode} onChange={(e) => setAdv({ ...adv, mode: e.target.value as any })} className={`${input} w-full mt-1`}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank transfer</option>
              </select>
            </label>
            <label className="block font-semibold">
              Note
              <input value={adv.note} onChange={(e) => setAdv({ ...adv, note: e.target.value })} className={`${input} w-full mt-1`} />
            </label>
            <button type="submit" className="w-full py-2 rounded-lg bg-brand text-white font-semibold hover:bg-brand-dark">
              Save advance
            </button>
          </form>
          <div className="lg:col-span-2 bg-white border border-gray-300 rounded-xl p-4 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-100">
                <tr>
                  <th className="text-left px-2 py-2">Date</th>
                  <th className="text-left px-2 py-2">Driver</th>
                  <th className="text-right px-2 py-2">Amount</th>
                  <th className="text-left px-2 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {advances.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-2 py-4 text-center text-gray-700">
                      No advances recorded.
                    </td>
                  </tr>
                )}
                {advances.map((a) => (
                  <tr key={a.id}>
                    <td className="px-2 py-1.5 font-mono">{a.date}</td>
                    <td className="px-2 py-1.5">{drivers.find((d) => d.id === a.driverId)?.name || '—'}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{inr(a.amount)}</td>
                    <td className="px-2 py-1.5">{a.recoveredInMonth ? `Recovered in ${a.recoveredInMonth}` : <span className="font-semibold text-amber-800">Outstanding</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'salary' && active.length > 0 && (
        <div className="space-y-3">
          {active.map((d) => {
            const s = salaries.find((x) => x.driverId === d.id)!;
            const done = settled.find((x) => x.driverId === d.id);
            const permanent = d.driverType === 'permanent';
            return (
              <div key={d.id} className="bg-white border border-gray-300 rounded-xl p-4 text-xs grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <div className="font-bold text-sm">{d.name}</div>
                  <div className="text-gray-700">{d.driverType.replace('_', '-')}</div>
                  {d.payMode === 'percent' && (
                    <div className="text-[11px] bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                      {permanent
                        ? `Paid the minimum salary or ${d.payPercent}% of what customers paid for this driver's bookings, whichever is higher (change in Fleet → Drivers).`
                        : `Paid ${d.payPercent}% of each booking${d.payMinAmount ? `, minimum ₹${d.payMinAmount} per trip` : ''} (change in Fleet → Drivers).`}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <label className="font-semibold">
                      {permanent ? (d.payMode === 'percent' ? 'Minimum monthly salary ₹' : 'Monthly salary ₹') : 'Day rate ₹'}
                      <input
                        type="number"
                        min={0}
                        defaultValue={(permanent ? d.monthlySalary : d.dayRate) ?? ''}
                        onBlur={(e) => savePay(d, permanent ? { monthlySalary: e.target.value ? Number(e.target.value) : null } : { dayRate: e.target.value ? Number(e.target.value) : null })}
                        className={`${input} w-full mt-1`}
                      />
                    </label>
                    {!permanent && (
                      <label className="font-semibold">
                        Waiting bata ₹
                        <input
                          type="number"
                          min={0}
                          defaultValue={d.dailyBataRate ?? ''}
                          onBlur={(e) => savePay(d, { dailyBataRate: e.target.value ? Number(e.target.value) : null })}
                          className={`${input} w-full mt-1`}
                        />
                      </label>
                    )}
                    {(['office', 'transfer', 'night', 'normal'] as const).map((k) => (
                      <label key={k} className="font-semibold capitalize">
                        {k} trip ₹
                        <input
                          type="number"
                          min={0}
                          defaultValue={d.incentiveRates?.[k] ?? ''}
                          onBlur={(e) => savePay(d, { incentiveRates: { ...(d.incentiveRates || {}), [k]: e.target.value ? Number(e.target.value) : 0 } })}
                          className={`${input} w-full mt-1`}
                        />
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Days</span>
                    <span>
                      {s.presentDays} present · {s.halfDays} half · {s.leaveDays} leave · {s.absentDays} absent
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Base pay</span>
                    <span className="font-mono">{inr(s.basePay)}</span>
                  </div>
                  <div className="text-[11px] text-gray-700 text-right">{s.basis}</div>
                  <div className="flex justify-between">
                    <span>
                      Incentives ({s.tripCounts.office} office, {s.tripCounts.transfer} transfer, {s.tripCounts.night} night, {s.tripCounts.normal} normal)
                    </span>
                    <span className="font-mono">{inr(s.incentives.total)}</span>
                  </div>
                  {s.waitingBata > 0 && (
                    <div className="flex justify-between">
                      <span>Waiting bata ({s.waitingDays} day(s))</span>
                      <span className="font-mono">{inr(s.waitingBata)}</span>
                    </div>
                  )}
                  {(
                    [
                      ['Incentive', s.commission, s.incentiveItems],
                      ['Extra work', s.otherWork, s.extraWorkItems],
                    ] as const
                  ).map(([what, total, items]) => (
                    <div key={what}>
                      <div className="flex justify-between">
                        <span>{what}</span>
                        <span className="font-mono">{inr(total)}</span>
                      </div>
                      {items.map((it) => (
                        <div key={it.date} className="flex justify-between pl-3 text-[11px] text-gray-700">
                          <span>
                            {it.date.slice(8)}/{it.date.slice(5, 7)} · {it.note || 'no description'}
                          </span>
                          <span className="font-mono">{inr(it.amount)}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                  <div className="flex justify-between border-t border-gray-300 pt-1 font-semibold">
                    <span>Gross</span>
                    <span className="font-mono">{inr(s.gross)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Less advances ({s.advances.length})</span>
                    <span className="font-mono">−{inr(s.advancesTotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold">
                    <span>Net pay</span>
                    <span className="font-mono">{inr(s.net)}</span>
                  </div>
                  {s.warnings.map((w) => (
                    <div key={w} className="text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded px-2 py-1">
                      {w}
                    </div>
                  ))}
                </div>
                <div className="flex flex-col justify-end items-end gap-2">
                  {done ? (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                      <CheckCircle2 className="w-4 h-4" /> Settled {inr(done.net)} on {done.settledAt.slice(0, 10)}
                    </span>
                  ) : null}
                  <button
                    onClick={async () => {
                      try {
                        await StaffService.settle(s);
                        setAdvances(await StaffService.getAdvances());
                        reloadMonth();
                        flash(true, `${d.name}: ${month} pay recorded (${inr(s.net)}).`);
                      } catch (e: any) {
                        flash(false, `Not saved: ${e.message}`);
                      }
                    }}
                    className="px-4 py-2 rounded-lg bg-brand text-white font-semibold hover:bg-brand-dark"
                  >
                    {done ? 'Re-settle month' : 'Settle month'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
