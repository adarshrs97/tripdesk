// Staff attendance, salary advances and settlements (requirements 4.6).
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { AttendanceRecord, AdvanceRecord, SalaryResult } from '../engine/payroll';
import { ledgerService } from './ledgerService';
import { MastersService } from './mastersService';
import { monthEndIso } from '../engine/invoiceFormats';

const local = {
  attendance: [] as AttendanceRecord[],
  advances: [] as AdvanceRecord[],
  settlements: [] as Array<{ driverId: string; month: string; gross: number; advancesDeducted: number; net: number; settledAt: string }>,
};

const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `id-${Date.now()}-${Math.random()}`);

const fromRow = (r: any): AttendanceRecord => ({
  driverId: r.driver_id,
  date: r.att_date,
  status: r.status,
  officeTrips: r.office_trips || 0,
  transferTrips: r.transfer_trips || 0,
  nightTrips: r.night_trips || 0,
  normalTrips: r.normal_trips || 0,
  commission: Number(r.commission || 0),
  otherWork: Number(r.other_work_amount || 0),
  commissionNote: r.commission_note || undefined,
  otherWorkNote: r.other_work_note || undefined,
  notes: r.notes || undefined,
});

export const StaffService = {
  async getAttendance(month: string): Promise<AttendanceRecord[]> {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('driver_attendance')
        .select('*')
        .gte('att_date', `${month}-01`)
        .lte('att_date', monthEndIso(month));
      if (!error && data) return data.map(fromRow);
    }
    return local.attendance.filter((a) => a.date.startsWith(month));
  },

  /** Upserts attendance for one or more driver-days (one row per driver per day). */
  async saveAttendance(rows: AttendanceRecord[]): Promise<void> {
    for (const r of rows) {
      const i = local.attendance.findIndex((x) => x.driverId === r.driverId && x.date === r.date);
      if (i >= 0) local.attendance[i] = r;
      else local.attendance.push(r);
    }
    if (!isSupabaseConfigured || rows.length === 0) return;
    const { error } = await supabase.from('driver_attendance').upsert(
      rows.map((r) => ({
        driver_id: r.driverId,
        att_date: r.date,
        status: r.status,
        office_trips: r.officeTrips || 0,
        transfer_trips: r.transferTrips || 0,
        night_trips: r.nightTrips || 0,
        normal_trips: r.normalTrips || 0,
        commission: r.commission || 0,
        other_work_amount: r.otherWork || 0,
        commission_note: r.commissionNote?.trim() || null,
        other_work_note: r.otherWorkNote?.trim() || null,
        notes: r.notes || null,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: 'driver_id,att_date' }
    );
    if (error) throw new Error(error.message);
  },

  /**
   * Suggests attendance for a date from the Daily Trip Ledger: a driver who appears on a working
   * row that day is "present" (night trips counted where night bata was ticked).
   */
  async suggestFromLedger(date: string): Promise<AttendanceRecord[]> {
    const month = date.slice(0, 7);
    const [contracts, drivers] = await Promise.all([MastersService.getContracts(), MastersService.getDrivers()]);
    const out: AttendanceRecord[] = [];
    for (const c of contracts) {
      const rows = await ledgerService.fetchEntriesFromDb(c.id, month);
      for (const e of rows.filter((x) => x.date === date && (x.dayStatus === 'RUN' || x.dayStatus === 'SUBSTITUTE') && x.driverName)) {
        const d =
          drivers.find((x) => x.id === e.driverId) ||
          drivers.find((x) => x.name.toLowerCase().startsWith(String(e.driverName).toLowerCase()) || String(e.driverName).toLowerCase().startsWith(x.name.toLowerCase().split(' ')[0]));
        if (!d || out.some((o) => o.driverId === d.id)) continue;
        out.push({
          driverId: d.id,
          date,
          status: 'present',
          officeTrips: 0,
          transferTrips: 0,
          nightTrips: e.nightBata ? 1 : 0,
          normalTrips: 1,
          commission: 0,
          notes: e.remarks ? `Ledger: ${e.remarks}` : 'From ledger',
        });
      }
    }
    return out;
  },

  async getAdvances(): Promise<AdvanceRecord[]> {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('salary_advances').select('*').order('advance_date', { ascending: false });
      if (!error && data)
        return data.map((r: any) => ({ id: r.id, driverId: r.driver_id, date: r.advance_date, amount: Number(r.amount), recoveredInMonth: r.recovered_in_month }));
    }
    return [...local.advances];
  },

  async addAdvance(a: { driverId: string; date: string; amount: number; mode: 'cash' | 'upi' | 'bank_transfer'; note?: string }): Promise<void> {
    if (!(a.amount > 0)) throw new Error('Enter an amount above zero.');
    const rec: AdvanceRecord = { id: uuid(), driverId: a.driverId, date: a.date, amount: a.amount };
    local.advances.unshift(rec);
    if (!isSupabaseConfigured) return;
    const { error } = await supabase
      .from('salary_advances')
      .insert({ id: rec.id, driver_id: a.driverId, advance_date: a.date, amount: a.amount, mode: a.mode, note: a.note || null });
    if (error) throw new Error(error.message);
  },

  async getSettlements(month: string): Promise<Array<{ driverId: string; net: number; settledAt: string }>> {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('salary_settlements').select('driver_id, net, settled_at').eq('month', month);
      if (!error && data) return data.map((r: any) => ({ driverId: r.driver_id, net: Number(r.net), settledAt: r.settled_at }));
    }
    return local.settlements.filter((s) => s.month === month);
  },

  /** Records the month's pay and marks the advances it deducted as recovered. */
  async settle(result: SalaryResult): Promise<void> {
    const rec = { driverId: result.driverId, month: result.month, gross: result.gross, advancesDeducted: result.advancesTotal, net: result.net, settledAt: new Date().toISOString() };
    local.settlements = local.settlements.filter((s) => !(s.driverId === rec.driverId && s.month === rec.month)).concat(rec);
    for (const a of local.advances) if (result.advances.some((x) => x.id === a.id)) a.recoveredInMonth = result.month;
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.from('salary_settlements').upsert(
      { driver_id: rec.driverId, month: rec.month, gross: rec.gross, advances_deducted: rec.advancesDeducted, net: rec.net, details: result },
      { onConflict: 'driver_id,month' }
    );
    if (error) throw new Error(error.message);
    const ids = result.advances.map((a) => a.id);
    if (ids.length) {
      const { error: e2 } = await supabase.from('salary_advances').update({ recovered_in_month: result.month }).in('id', ids);
      if (e2) throw new Error(e2.message);
    }
  },
};
