// Daily Trip Ledger Service - Database Sync & State Management
import { DayLedgerEntry, detectLedgerAnomalies, LedgerAnomaly } from '../engine';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { approvalTokenService } from './approvalTokenService';


import { MastersService } from './mastersService';
import { SettingsService } from './settingsService';
import { monthEndIso } from '../engine/invoiceFormats';

const VTL_CONTRACT_ID = 'b0000000-0000-0000-0000-000000000001';
const CONTRACT_ALIASES: Record<string, string> = {
  vtl: VTL_CONTRACT_ID,
  school: 'b0000000-0000-0000-0000-000000000002',
};

const vehicleLabel = (vehicleId: string): string | undefined => {
  const v = MastersService.getVehiclesSync().find((x) => x.id === vehicleId);
  return v ? v.displayRegNo : undefined;
};

export interface MonthApprovalStatus {
  contractId: string;
  yearMonth: string; // YYYY-MM
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected';
  token?: string; // Generated dynamically and shown once to admin
  tokenHash: string;
  expiresAt?: string;
  isRevoked?: boolean;
  approvedBy?: string;
  approvedAt?: string;
  coordinatorDesignation?: string;
  notes?: string;
}

// Exact row-by-row seed verified directly against Log_book_VTL_Aug_2026.xlsx
export const EXACT_SEED_VTL_AUG_2026: DayLedgerEntry[] = [
  { date: '2026-08-01', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 155622, closeKm: 155670, usedKm: 48, startTime: '05:00', closeTime: '18:00', durationMinutes: 780, nightBata: true, outstationBata: false, permit: 0, remarks: 'Kachani, Airport (AVP)' },
  { date: '2026-08-02', driverName: 'Hemanth', dayStatus: 'SUNDAY', vehiclePlate: undefined, startKm: null, closeKm: null, usedKm: 0, durationMinutes: 0 },
  { date: '2026-08-03', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 155705, closeKm: 155823, usedKm: 118, startTime: '06:15', closeTime: '19:30', durationMinutes: 795, remarks: 'Kattakada KSEB' },
  { date: '2026-08-04', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 155833, closeKm: 155881, usedKm: 48, startTime: '08:45', closeTime: '20:00', durationMinutes: 675, remarks: 'Site Trips' },
  { date: '2026-08-05', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 155888, closeKm: 156103, usedKm: 215, startTime: '08:30', closeTime: '21:30', durationMinutes: 780, outstationBata: true, permit: 600, remarks: 'Premit Kaushel Kanyakumari' },
  { date: '2026-08-06', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156110, closeKm: 156184, usedKm: 74, startTime: '08:30', closeTime: '20:00', durationMinutes: 690, remarks: 'Kattakada' },
  { date: '2026-08-07', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156190, closeKm: 156233, usedKm: 43, startTime: '09:00', closeTime: '21:00', durationMinutes: 720, remarks: 'P.H + V.B Trips' },
  { date: '2026-08-08', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156239, closeKm: 156285, usedKm: 46, startTime: '08:45', closeTime: '18:30', durationMinutes: 585, remarks: 'Kachani' },
  { date: '2026-08-09', driverName: 'Hemanth', dayStatus: 'SUNDAY', vehiclePlate: undefined, startKm: null, closeKm: null, usedKm: 0, durationMinutes: 0 },
  { date: '2026-08-10', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156300, closeKm: 156354, usedKm: 54, startTime: '08:45', closeTime: '19:00', durationMinutes: 615, remarks: 'VB, CE' },
  { date: '2026-08-11', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156363, closeKm: 156388, usedKm: 25, startTime: '08:45', closeTime: '19:00', durationMinutes: 615, remarks: 'VB, CE' },
  { date: '2026-08-12', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156395, closeKm: 156465, usedKm: 70, startTime: '09:00', closeTime: '18:30', durationMinutes: 570, remarks: 'Kachani, Airport VP' },
  { date: '2026-08-13', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156472, closeKm: 156505, usedKm: 33, startTime: '08:30', closeTime: '19:00', durationMinutes: 630, remarks: 'VB, CE' },
  { date: '2026-08-14', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156510, closeKm: 156565, usedKm: 55, startTime: '09:00', closeTime: '19:00', durationMinutes: 600, remarks: 'VP trips' },
  { date: '2026-08-15', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156570, closeKm: 156578, usedKm: 8, startTime: '10:15', closeTime: '13:00', durationMinutes: 165, remarks: 'Guest House' },
  { date: '2026-08-16', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156632, closeKm: 156829, usedKm: 197, startTime: '08:00', closeTime: '20:30', durationMinutes: 750, outstationBata: true, permit: 600, remarks: 'Premit Kanyakumari' },
  { date: '2026-08-17', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156840, closeKm: 156874, usedKm: 34, startTime: '09:00', closeTime: '19:00', durationMinutes: 600 },
  { date: '2026-08-18', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156880, closeKm: 156905, usedKm: 25, startTime: '08:45', closeTime: '19:00', durationMinutes: 615 },
  { date: '2026-08-19', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 156911, closeKm: 157101, usedKm: 190, startTime: '09:00', closeTime: '22:00', durationMinutes: 780, outstationBata: true, remarks: 'Kollam' },
  { date: '2026-08-20', driverName: 'Afzal', dayStatus: 'SUBSTITUTE', vehiclePlate: 'KL74 E 3694', startKm: 41834, closeKm: 41884, usedKm: 50, startTime: '09:00', closeTime: '18:00', durationMinutes: 540, remarks: 'AVP Trips (Afzal substitute)' },
  { date: '2026-08-21', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 157107, closeKm: 157190, usedKm: 83, startTime: '09:00', closeTime: '20:30', durationMinutes: 690, remarks: 'AVP Trips' },
  { date: '2026-08-22', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 157197, closeKm: 157338, usedKm: 141, startTime: '05:00', closeTime: '20:30', durationMinutes: 930, nightBata: true, remarks: 'Kattakada' },
  { date: '2026-08-23', driverName: 'Hemanth', dayStatus: 'SUNDAY', vehiclePlate: undefined, startKm: null, closeKm: null, usedKm: 0, durationMinutes: 0 },
  { date: '2026-08-24', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 157344, closeKm: 157437, usedKm: 93, startTime: '07:00', closeTime: '18:00', durationMinutes: 660 },
  { date: '2026-08-25', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 157438, closeKm: 157490, usedKm: 52, startTime: '08:00', closeTime: '12:00', durationMinutes: 240 },
  { date: '2026-08-26', driverName: 'Hemanth', dayStatus: 'HOLIDAY', vehiclePlate: undefined, startKm: null, closeKm: null, usedKm: 0, durationMinutes: 0, remarks: 'ONAM' },
  { date: '2026-08-27', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 157497, closeKm: 157519, usedKm: 22, startTime: '09:00', closeTime: '18:00', durationMinutes: 540 },
  { date: '2026-08-28', driverName: 'Hemanth', dayStatus: 'HOLIDAY', vehiclePlate: undefined, startKm: null, closeKm: null, usedKm: 0, durationMinutes: 0, remarks: 'Holiday' },
  { date: '2026-08-29', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 157580, closeKm: 157633, usedKm: 53, startTime: '09:00', closeTime: '18:00', durationMinutes: 540, remarks: 'AVP Trips' },
  { date: '2026-08-30', driverName: 'Hemanth', dayStatus: 'SUNDAY', vehiclePlate: undefined, startKm: null, closeKm: null, usedKm: 0, durationMinutes: 0 },
  { date: '2026-08-31', driverName: 'Hemanth', dayStatus: 'RUN', vehiclePlate: 'KL01 CP 3284', startKm: 157641, closeKm: 157748, usedKm: 107, startTime: '08:30', closeTime: '22:00', durationMinutes: 810 },
];

// The eight lines legible on page 1 of the StarCiti → Global Public School invoice photo (Aug 2026).
// Hours are written HH.MM on paper ("12.15" = 12 h 15 min). Vehicle names are not printed on the photo.
export const EXACT_SEED_SCHOOL_AUG_2026_PAGE1: DayLedgerEntry[] = [
  { date: '2026-08-01', dayStatus: 'RUN', vehicleType: 'Sedan', usedKm: 82, durationMinutes: 600 },
  { date: '2026-08-03', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 1', usedKm: 80, durationMinutes: 735 },
  { date: '2026-08-03', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 2', usedKm: 84, durationMinutes: 660 },
  { date: '2026-08-04', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 1', usedKm: 80, durationMinutes: 705 },
  { date: '2026-08-04', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 2', usedKm: 90, durationMinutes: 615 },
  { date: '2026-08-05', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 1', usedKm: 80, durationMinutes: 630 },
  { date: '2026-08-05', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 2', usedKm: 80, durationMinutes: 600 },
  { date: '2026-08-05', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 1', usedKm: 80, durationMinutes: 750 },
];

class LedgerService {
  private entries: Map<string, DayLedgerEntry[]> = new Map();
  private approvals: Map<string, MonthApprovalStatus> = new Map();
  // Acknowledged odometer gaps etc. survive reloads (previously lost on refresh, so gaps kept reappearing)
  private acknowledgedAnomalies: Set<string> = (() => {
    try {
      return new Set<string>(JSON.parse(globalThis.localStorage?.getItem('starciti_ack_anomalies') || '[]'));
    } catch {
      return new Set<string>();
    }
  })();

  constructor() {
    this.entries.set(this.keyFor(VTL_CONTRACT_ID, '2026-08'), [...EXACT_SEED_VTL_AUG_2026]);
    this.entries.set(this.keyFor('school', '2026-08'), [...EXACT_SEED_SCHOOL_AUG_2026_PAGE1]);
    const generated = approvalTokenService.generateSecureToken(90);
    this.approvals.set(this.keyFor(VTL_CONTRACT_ID, '2026-08'), {
      contractId: 'b0000000-0000-0000-0000-000000000001',
      yearMonth: '2026-08',
      status: 'pending_approval',
      token: generated.rawToken, // Available on creation to display once
      tokenHash: generated.tokenHash, // Stored hash
      isRevoked: false,
      expiresAt: generated.expiresAt,
    });
  }

  /** One ledger per contract per month; legacy aliases ('vtl', 'school') resolve to the contract ids. */
  keyFor(contractId: string, yearMonth: string): string {
    const id = CONTRACT_ALIASES[contractId] || contractId;
    return `${id}-${yearMonth}`;
  }

  getEntries(contractId = 'vtl', yearMonth = '2026-08'): DayLedgerEntry[] {
    const key = this.keyFor(contractId, yearMonth);
    // Previously fell back to the VTL August rows for ANY contract/month with no data,
    // so another contract (or another month) would silently be billed for VTL's trips.
    return this.entries.get(key) || [];
  }

  async fetchEntriesFromDb(contractId = 'b0000000-0000-0000-0000-000000000001', yearMonth = '2026-08'): Promise<DayLedgerEntry[]> {
    if (isSupabaseConfigured) {
      const startDate = `${yearMonth}-01`;
      const endDate = monthEndIso(yearMonth); // "-31" is an invalid date for 30-day months
      const { data, error } = await supabase
        .from('trip_ledger')
        .select('*')
        .eq('contract_id', contractId)
        .gte('trip_date', startDate)
        .lte('trip_date', endDate)
        .order('trip_date', { ascending: true });

      if (!error && data && data.length > 0) {
        const mapped: DayLedgerEntry[] = data.map((row: any) => ({
          date: row.trip_date,
          dayStatus: row.day_status,
          // Resolve the actual vehicle/driver of the day (a substitute car must print its own plate)
          vehiclePlate: row.vehicle_id ? vehicleLabel(row.vehicle_id) : undefined,
          vehicleType: row.vehicle_id ? MastersService.getVehiclesSync().find((v) => v.id === row.vehicle_id)?.vehicleType : undefined,
          driverId: row.driver_id || undefined,
          driverName: row.driver_id ? MastersService.getDriversSync().find((d) => d.id === row.driver_id)?.name : undefined,
          airportTax: Number(row.airport_tax || row.airport_tax_amount || 0),
          parking: Number(row.parking_amount || 0),
          startKm: row.start_km,
          closeKm: row.close_km,
          usedKm: row.used_km,
          startTime: row.start_time,
          closeTime: row.close_time,
          durationMinutes: row.duration_minutes,
          nightBata: row.night_bata,
          outstationBata: row.outstation_bata,
          permit: Number(row.permit_amount || 0),
          toll: Number(row.toll_amount || 0),
          remarks: row.remarks,
          vehicleSlot: row.extra?.vehicleSlot,
          ...(row.extra?.vehicleType && !row.vehicle_id ? { vehicleType: row.extra.vehicleType } : {}),
          extra: row.extra,
        }));
        this.entries.set(this.keyFor(contractId, yearMonth), mapped);
        return mapped;
      }
    }
    return this.getEntries(contractId, yearMonth);
  }

  /** Replaces the whole month (office grid edits); rows stay ordered by date. */
  replaceEntries(contractId: string, yearMonth: string, rows: DayLedgerEntry[]): DayLedgerEntry[] {
    const list = rows.map((r) => ({ ...r })).sort((a, b) => a.date.localeCompare(b.date));
    this.entries.set(this.keyFor(contractId, yearMonth), list);
    return list;
  }

  saveEntry(contractId: string, yearMonth: string, entry: DayLedgerEntry): DayLedgerEntry[] {
    const key = this.keyFor(contractId, yearMonth);
    const list = this.entries.get(key) || [];
    const entryVeh = (entry.vehiclePlate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const entryStart = entry.startKm ?? -1;

    const idx = list.findIndex(
      (e) =>
        e.date === entry.date &&
        (e.vehiclePlate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === entryVeh &&
        (e.startKm ?? -1) === entryStart
    );

    if (idx >= 0) {
      list[idx] = { ...entry };
    } else {
      list.push({ ...entry });
      list.sort((a, b) => a.date.localeCompare(b.date));
    }
    this.entries.set(key, list);
    return list;
  }

  /**
   * Idempotent import of multiple entries using composite key: vehicle + date + start_km.
   * Importing the exact same file twice adds 0 new rows.
   */
  importEntries(
    contractId: string,
    yearMonth: string,
    newEntries: DayLedgerEntry[]
  ): { addedCount: number; updatedCount: number; totalCount: number } {
    const key = this.keyFor(contractId, yearMonth);
    const list = this.entries.get(key) || [];
    let addedCount = 0;
    let updatedCount = 0;

    for (const entry of newEntries) {
      const entryVeh = (entry.vehiclePlate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
      const entryStart = entry.startKm ?? -1;

      const idx = list.findIndex(
        (e) =>
          e.date === entry.date &&
          (e.vehiclePlate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase() === entryVeh &&
          (e.startKm ?? -1) === entryStart
      );

      if (idx >= 0) {
        list[idx] = { ...list[idx], ...entry };
        updatedCount++;
      } else {
        list.push({ ...entry });
        addedCount++;
      }
    }

    list.sort((a, b) => a.date.localeCompare(b.date));
    this.entries.set(key, list);
    return { addedCount, updatedCount, totalCount: list.length };
  }

  private toDbRow(contractId: string, entry: DayLedgerEntry): Record<string, any> {
    const plateKey = (entry.vehiclePlate || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const vehicle = plateKey ? MastersService.getVehiclesSync().find((v) => v.regNo.toUpperCase() === plateKey) : undefined;
    const driver = entry.driverId
      ? { id: entry.driverId }
      : MastersService.getDriversSync().find((d) => d.name && entry.driverName && d.name.toLowerCase().startsWith(entry.driverName.toLowerCase()));
    return {
      contract_id: CONTRACT_ALIASES[contractId] || contractId,
      vehicle_id: vehicle?.id || null,
      driver_id: driver?.id || null,
      trip_date: entry.date,
      day_status: entry.dayStatus,
      ends_next_day: entry.endsNextDay || false,
      toll_amount: entry.toll || 0,
      parking_amount: entry.parking || 0,
      other_charges: entry.otherCharges || 0,
      airport_tax: entry.airportTax || 0,
      start_km: entry.startKm ?? null,
      close_km: entry.closeKm ?? null,
      used_km: entry.usedKm ?? null,
      start_time: entry.startTime ?? null,
      close_time: entry.closeTime ?? null,
      duration_minutes: entry.durationMinutes ?? null,
      night_bata: entry.nightBata || false,
      outstation_bata: entry.outstationBata || false,
      permit_amount: entry.permit || 0,
      remarks: entry.remarks ?? null,
      extra: {
        ...(entry.extra || {}),
        ...(entry.vehicleSlot ? { vehicleSlot: entry.vehicleSlot } : {}),
        ...(entry.vehicleType ? { vehicleType: entry.vehicleType } : {}),
      },
    };
  }

  /**
   * Saves a whole contract-month. Saving one row at a time left the database with a partial month
   * (which then replaced the full month on the next load), and rows without a vehicle (Sundays,
   * holidays) were duplicated on every save because the unique key ignores blank vehicles.
   * Invoiced (locked) months are never touched.
   */
  async saveMonthToDb(contractId: string, yearMonth: string, rows: DayLedgerEntry[]): Promise<{ saved: number; error?: string }> {
    if (!isSupabaseConfigured) return { saved: 0 };
    const cid = CONTRACT_ALIASES[contractId] || contractId;
    const from = `${yearMonth}-01`;
    const to = monthEndIso(yearMonth);
    const { data: locked } = await supabase
      .from('trip_ledger')
      .select('trip_date')
      .eq('contract_id', cid)
      .gte('trip_date', from)
      .lte('trip_date', to)
      .eq('is_locked', true);
    if (locked && locked.length > 0) return { saved: 0, error: 'This month is invoiced and locked; raise a credit/debit note for corrections.' };
    const del = await supabase.from('trip_ledger').delete().eq('contract_id', cid).gte('trip_date', from).lte('trip_date', to);
    if (del.error) return { saved: 0, error: del.error.message };
    if (rows.length === 0) return { saved: 0 };
    const ins = await supabase.from('trip_ledger').insert(rows.map((r) => this.toDbRow(contractId, r)));
    return ins.error ? { saved: 0, error: ins.error.message } : { saved: rows.length };
  }

  /** Single-row save (driver app). Office edits use saveMonthToDb. */
  async saveEntryToDb(contractId: string, entry: DayLedgerEntry): Promise<void> {
    if (!isSupabaseConfigured) return;
    const row = this.toDbRow(contractId, entry);
    let q = supabase.from('trip_ledger').select('id').eq('contract_id', row.contract_id).eq('trip_date', row.trip_date);
    q = row.vehicle_id ? q.eq('vehicle_id', row.vehicle_id) : q.is('vehicle_id', null);
    const { data: existing, error: findError } = await q.maybeSingle();
    if (findError) throw new Error(findError.message);
    const { error } = existing?.id
      ? await supabase.from('trip_ledger').update(row).eq('id', existing.id)
      : await supabase.from('trip_ledger').insert(row);
    // Callers queue the trip on the phone when this fails, so the error must surface
    if (error) throw new Error(error.message);
  }

  detectAnomalies(contractId = 'vtl', yearMonth = '2026-08'): LedgerAnomaly[] {
    const entries = this.getEntries(contractId, yearMonth);
    const rules = SettingsService.rulesCache;
    const id = CONTRACT_ALIASES[contractId] || contractId;
    // Ids are per contract, so acknowledging a gap on one contract does not hide another contract's gap that day
    return detectLedgerAnomalies(entries, { kmGapThreshold: rules.kmGapThreshold, maxDailyHours: rules.maxDailyHours }).map(
      (a) => ({ ...a, id: `${id}:${a.id}` })
    );
  }

  isAnomalyAcknowledged(anomalyId: string): boolean {
    return this.acknowledgedAnomalies.has(anomalyId);
  }

  /** Ledger page and month close share one list, stored in the database so every office user sees the same acknowledgements. */
  private ackListeners = new Set<() => void>();
  onAcknowledgementsChange(fn: () => void): () => void {
    this.ackListeners.add(fn);
    return () => this.ackListeners.delete(fn);
  }
  private persistAcks(): void {
    try {
      globalThis.localStorage?.setItem('starciti_ack_anomalies', JSON.stringify([...this.acknowledgedAnomalies]));
    } catch {
      /* storage unavailable */
    }
    this.ackListeners.forEach((fn) => fn());
  }

  /** The id used everywhere for an anomaly: contract + the engine's per-day id. */
  anomalyKey(contractId: string, engineId: string): string {
    const id = CONTRACT_ALIASES[contractId] || contractId;
    return engineId.startsWith(`${id}:`) ? engineId : `${id}:${engineId}`;
  }

  /** Loads the month's acknowledgements from the database (replacing this browser's copy for that month). */
  async loadAcknowledgements(contractId: string, yearMonth: string): Promise<void> {
    if (!isSupabaseConfigured) return;
    const id = CONTRACT_ALIASES[contractId] || contractId;
    const { data, error } = await supabase
      .from('anomaly_acks')
      .select('anomaly_id')
      .eq('contract_id', id)
      .gte('entry_date', `${yearMonth}-01`)
      .lte('entry_date', monthEndIso(yearMonth));
    if (error || !data) return;
    const prefix = `${id}:anomaly-${yearMonth}-`;
    for (const k of [...this.acknowledgedAnomalies]) if (k.startsWith(prefix)) this.acknowledgedAnomalies.delete(k);
    for (const r of data) this.acknowledgedAnomalies.add(r.anomaly_id);
    this.persistAcks();
  }

  async acknowledgeAnomaly(anomalyId: string, by = 'office'): Promise<void> {
    this.acknowledgedAnomalies.add(anomalyId);
    this.persistAcks();
    const m = anomalyId.match(/^([0-9a-f-]{36}):anomaly-(\d{4}-\d{2}-\d{2})-/i);
    if (!isSupabaseConfigured || !m) return;
    await supabase.from('anomaly_acks').delete().eq('anomaly_id', anomalyId);
    const { error } = await supabase.from('anomaly_acks').insert({ anomaly_id: anomalyId, contract_id: m[1], entry_date: m[2], acknowledged_by: by });
    if (error) console.warn('[ledger] acknowledgement not saved to database:', error.message);
  }

  async unacknowledgeAnomaly(anomalyId: string): Promise<void> {
    this.acknowledgedAnomalies.delete(anomalyId);
    this.persistAcks();
    if (isSupabaseConfigured) await supabase.from('anomaly_acks').delete().eq('anomaly_id', anomalyId);
  }

  getApprovalStatus(contractId = 'vtl', yearMonth = '2026-08'): MonthApprovalStatus {
    const key = this.keyFor(contractId, yearMonth);
    const existing = this.approvals.get(key);
    if (existing) return existing;
    // Each contract-month gets its own sign-off token (previously every month reused VTL August's).
    const generated = approvalTokenService.generateSecureToken(90);
    const created: MonthApprovalStatus = {
      contractId,
      yearMonth,
      status: 'draft',
      token: generated.rawToken,
      tokenHash: generated.tokenHash,
      expiresAt: generated.expiresAt,
    };
    this.approvals.set(key, created);
    return created;
  }

  approveMonth(
    contractId: string,
    yearMonth: string,
    approvedBy: string,
    coordinatorDesignation: string,
    notes?: string
  ): MonthApprovalStatus {
    const key = this.keyFor(contractId, yearMonth);
    const prev = this.getApprovalStatus(contractId, yearMonth);
    const updated: MonthApprovalStatus = {
      ...prev,
      contractId,
      yearMonth,
      status: 'approved',
      approvedBy,
      approvedAt: new Date().toISOString(),
      coordinatorDesignation,
      notes,
    };
    this.approvals.set(key, updated);
    return updated;
  }
}

export const ledgerService = new LedgerService();
