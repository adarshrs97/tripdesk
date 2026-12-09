import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DayLedgerEntry,
  detectLedgerAnomalies,
  calculateTripDurationMinutes,
  calculateMonthlyFixedInvoice,
  calculateFormat1Invoice,
  formatMinutesToHM,
  parseTimeString,
  LedgerAnomaly,
  monthEndIso,
} from '../../engine';
import { ledgerService } from '../../services/ledgerService';
import { MastersService, Contract, Customer, Vehicle, Driver, ContractTerm } from '../../services/mastersService';
import {
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Share2,
  Smartphone,
  Check,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { ExcelImportWizard } from './ExcelImportWizard';
import { SettingsService } from '../../services/settingsService';
import { InfoTip } from '../help/InfoTip';
import { useAuth } from '../../context/AuthContext';

interface OfficeLedgerGridProps {
  onOpenDriverView: () => void;
  onOpenCustomerApproval: () => void;
  onOpenMonthClose?: () => void;
}

/** Day status labels from requirements §4.4a: Working, Sunday, Holiday, Leave, Substituted. */
const DAY_STATUS_OPTIONS: Array<{ value: DayLedgerEntry['dayStatus']; label: string }> = [
  { value: 'RUN', label: 'Working' },
  { value: 'SUNDAY', label: 'Sunday' },
  { value: 'HOLIDAY', label: 'Holiday' },
  { value: 'LEAVE', label: 'Leave' },
  { value: 'SUBSTITUTE', label: 'Substituted' },
  { value: 'NO_RUN', label: 'No run' },
  { value: 'BREAKDOWN', label: 'Breakdown' },
];

const plateKey = (p?: string | null) => (p || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();

/** Every calendar day of the month, so non-working days still appear and the month is complete. */
function buildMonthRows(yearMonth: string, saved: DayLedgerEntry[], defaults: { vehiclePlate?: string; driverName?: string }): DayLedgerEntry[] {
  const last = Number(monthEndIso(yearMonth).slice(-2));
  const rows: DayLedgerEntry[] = [];
  for (let d = 1; d <= last; d++) {
    const date = `${yearMonth}-${String(d).padStart(2, '0')}`;
    const forDay = saved.filter((e) => e.date === date);
    if (forDay.length > 0) {
      rows.push(...forDay);
    } else {
      const isSunday = new Date(`${date}T00:00:00Z`).getUTCDay() === 0;
      rows.push({
        date,
        dayStatus: isSunday ? 'SUNDAY' : 'RUN',
        vehiclePlate: isSunday ? undefined : defaults.vehiclePlate,
        driverName: defaults.driverName,
        startKm: null,
        closeKm: null,
        usedKm: 0,
        durationMinutes: 0,
      });
    }
  }
  return rows;
}

const rowKey = (e: DayLedgerEntry, i: number) => `${e.date}-${plateKey(e.vehiclePlate)}-${i}`;

export const OfficeLedgerGrid: React.FC<OfficeLedgerGridProps> = ({
  onOpenDriverView,
  onOpenCustomerApproval,
  onOpenMonthClose,
}) => {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [contractId, setContractId] = useState<string>('b0000000-0000-0000-0000-000000000001');
  const [yearMonth, setYearMonth] = useState<string>('2026-08');
  const [terms, setTerms] = useState<ContractTerm | undefined>();
  const [entries, setEntries] = useState<DayLedgerEntry[]>([]);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isAnomalyDrawerOpen, setIsAnomalyDrawerOpen] = useState(false);
  const { currentUser } = useAuth();
  const [ackVersion, setAckVersion] = useState(0);
  useEffect(() => ledgerService.onAcknowledgementsChange(() => setAckVersion((v) => v + 1)), []);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isImportWizardOpen, setIsImportWizardOpen] = useState(false);

  useEffect(() => {
    SettingsService.getOperationalRules();
    Promise.all([MastersService.getContracts(), MastersService.getCustomers(), MastersService.getVehicles(), MastersService.getDrivers()]).then(
      ([c, cu, v, d]) => {
        setContracts(c);
        setCustomers(cu);
        setVehicles(v);
        setDrivers(d);
      }
    );
  }, []);

  const contract = contracts.find((c) => c.id === contractId);
  const customer = customers.find((c) => c.id === contract?.customerId);

  // Load the month: saved rows (DB first, then local) padded to a full calendar month
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [saved, term] = await Promise.all([
        ledgerService.fetchEntriesFromDb(contractId, yearMonth),
        MastersService.getTermsForDate(contractId, `${yearMonth}-01`),
      ]);
      if (cancelled) return;
      setTerms(term);
      // default vehicle / driver = the most used on this contract's ledger
      const lastRun = [...saved].reverse().find((e) => e.dayStatus === 'RUN' && e.vehiclePlate);
      setEntries(buildMonthRows(yearMonth, saved, { vehiclePlate: lastRun?.vehiclePlate || undefined, driverName: lastRun?.driverName || undefined }));
    })();
    return () => {
      cancelled = true;
    };
  }, [contractId, yearMonth]);

  const includedHoursPerDay = terms?.includedHoursPerDay ?? Number(contract?.pricingParams?.included_hours ?? 0);
  const approvalStatus = useMemo(() => ledgerService.getApprovalStatus(contractId, yearMonth), [contractId, yearMonth]);

  const anomalies = useMemo(() => {
    const rules = SettingsService.rulesCache;
    // Same ids as month close, so an acknowledgement made on either page shows on both
    return detectLedgerAnomalies(entries, { kmGapThreshold: rules.kmGapThreshold, maxDailyHours: rules.maxDailyHours }).map((a) => ({
      ...a,
      id: ledgerService.anomalyKey(contractId, a.id),
    }));
  }, [entries, vehicles, contractId]);
  useEffect(() => {
    ledgerService.loadAcknowledgements(contractId, yearMonth);
  }, [contractId, yearMonth]);
  const activeAnomalies = useMemo(() => anomalies.filter((a) => !ledgerService.isAnomalyAcknowledged(a.id)), [anomalies, ackVersion]);
  const anomaliesByDate = useMemo(() => {
    const map = new Map<string, LedgerAnomaly[]>();
    for (const a of anomalies) map.set(a.entryDate, [...(map.get(a.entryDate) || []), a]);
    return map;
  }, [anomalies]);

  /** Persist one row (local store immediately, database best-effort). */
  const persist = (all: DayLedgerEntry[], entry: DayLedgerEntry) => {
    // Untouched "Working" placeholder rows are not saved, so the month-close check still sees missing days.
    const meaningful = all.filter(
      (e) => e.dayStatus !== 'RUN' || (e.usedKm || 0) > 0 || (e.durationMinutes || 0) > 0 || e.startKm != null || Boolean(e.remarks)
    );
    ledgerService.replaceEntries(contractId, yearMonth, meaningful);
    void entry;
    // Debounced whole-month save so quick typing does not fire a save per keystroke
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSaveError(null);
    saveTimer.current = setTimeout(async () => {
      const res = await ledgerService.saveMonthToDb(contractId, yearMonth, meaningful);
      if (res.error) setSaveError(res.error);
      else setSavedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
    }, 900);
  };

  const handleCellChange = (index: number, field: keyof DayLedgerEntry, value: any) => {
    {
      const prev = entries;
      const updated = [...prev];
      const entry = prev[index];
      const next: DayLedgerEntry = { ...entry, [field]: value };

      if (field === 'startKm' || field === 'closeKm') {
        const st = field === 'startKm' ? (value === '' ? null : Number(value)) : entry.startKm ?? null;
        const cl = field === 'closeKm' ? (value === '' ? null : Number(value)) : entry.closeKm ?? null;
        next[field] = value === '' ? null : Number(value);
        if (st !== null && cl !== null && !isNaN(st) && !isNaN(cl)) next.usedKm = Math.max(0, cl - st);
      }

      if (field === 'startTime' || field === 'closeTime') {
        const stTime = field === 'startTime' ? value : entry.startTime;
        const clTime = field === 'closeTime' ? value : entry.closeTime;
        if (stTime && clTime) {
          try {
            next.durationMinutes = calculateTripDurationMinutes(stTime, clTime, entry.endsNextDay);
            const sMin = parseTimeString(stTime);
            const cMin = parseTimeString(clTime);
            const rules = SettingsService.rulesCache;
            if ((sMin < parseTimeString(rules.nightBataStartBefore) || cMin > parseTimeString(rules.nightBataCloseAfter)) && next.nightBata === undefined) next.nightBata = true;
          } catch {
            /* partial time while typing */
          }
        }
      }

      if (field === 'vehiclePlate') {
        // Start KM defaults to the vehicle's previous close KM (4.4a)
        const key = plateKey(value);
        for (let i = index - 1; i >= 0; i--) {
          if (plateKey(prev[i].vehiclePlate) === key && prev[i].closeKm != null) {
            if (next.startKm == null) next.startKm = prev[i].closeKm;
            break;
          }
        }
        const v = vehicles.find((x) => plateKey(x.displayRegNo) === key || plateKey(x.regNo) === key);
        if (v) next.vehicleType = v.vehicleType;
      }

      if (field === 'dayStatus' && value !== 'RUN' && value !== 'SUBSTITUTE') {
        next.usedKm = 0;
        next.durationMinutes = 0;
        next.startKm = null;
        next.closeKm = null;
      }

      updated[index] = next;
      setEntries(updated);
      persist(updated, next);
    }
  };

  const handleAutoFillStartKm = (index: number) => {
    const key = plateKey(entries[index].vehiclePlate);
    for (let i = index - 1; i >= 0; i--) {
      if (entries[i].closeKm != null && (!key || plateKey(entries[i].vehiclePlate) === key)) {
        handleCellChange(index, 'startKm', entries[i].closeKm);
        break;
      }
    }
  };

  /** Adds a second row for the same day (backup car / second vehicle). */
  const addRowForDay = (index: number) => {
    setEntries((prev) => {
      const base = prev[index];
      const copy: DayLedgerEntry = {
        date: base.date,
        dayStatus: 'SUBSTITUTE',
        vehiclePlate: undefined,
        driverName: undefined,
        startKm: null,
        closeKm: null,
        usedKm: 0,
        durationMinutes: 0,
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const isItemised = contract?.billingStyle ? contract.billingStyle === 'format_b' : contract?.pricingModel === 'per_trip_package';
  const rateCard = isItemised ? MastersService.getRateCardSync(contractId) : undefined;
  const itemised = useMemo(() => {
    if (!isItemised || !rateCard) return null;
    return calculateFormat1Invoice(entries, {
      baseAmount: rateCard.baseAmount,
      includedHours: rateCard.includedHours,
      includedKm: rateCard.includedKm,
      extraHourRate: rateCard.extraHourRate,
      extraKmRate: rateCard.extraKmRate,
    });
  }, [entries, isItemised, rateCard]);

  // Month-end summary computed by the billing engine from the contract's versioned rate card.
  const summary = useMemo(() => {
    if (!terms || isItemised) return null;
    return calculateMonthlyFixedInvoice(`${yearMonth}-01`, monthEndIso(yearMonth), entries, {
      fixedAmount: terms.fixedAmount,
      includedKm: terms.includedKm,
      includedHoursPerDay: terms.includedHoursPerDay,
      extraKmRate: terms.extraKmRate,
      extraHourRate: terms.extraHourRate,
      nightBataRate: terms.nightBata,
      outstationBataRate: terms.outstationBata,
      contractWorkingDays: terms.workingDays,
      roundingMode: terms.roundingMode,
    });
  }, [entries, terms, yearMonth, isItemised]);

  const totals = useMemo(() => {
    let runDays = 0;
    let totalKm = 0;
    let extra = 0;
    for (const e of entries) {
      // A day counts as worked only once it has KM or duty time (blank "Working" rows don't)
      if ((e.usedKm || 0) > 0 || (e.durationMinutes || 0) > 0) {
        runDays++;
        totalKm += e.usedKm || 0;
        extra += Math.max(0, (e.durationMinutes || 0) - includedHoursPerDay * 60);
      }
    }
    return { runDays, totalKm, extra };
  }, [entries, includedHoursPerDay]);

  const monthLabel = new Date(`${yearMonth}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const daysInMonth = Number(monthEndIso(yearMonth).slice(-2));
  const approvalUrl = `${window.location.origin}${window.location.pathname}#approvals?contract=${contractId}&month=${yearMonth}&token=${approvalStatus.token || ''}`;

  const copyApprovalUrl = () => {
    navigator.clipboard?.writeText(approvalUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  if (isImportWizardOpen) {
    return (
      <ExcelImportWizard
        onImportComplete={() => {
          setIsImportWizardOpen(false);
          setEntries(buildMonthRows(yearMonth, ledgerService.getEntries(contractId, yearMonth), {}));
        }}
        onCancel={() => setIsImportWizardOpen(false)}
      />
    );
  }

  const inputCls =
    'w-full font-mono text-xs border border-transparent hover:border-gray-300 focus:border-emerald-500 rounded px-1 py-0.5 bg-transparent focus:bg-white text-gray-800';

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
            <Calendar className="w-5 h-5" />
          </span>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-gray-900 font-display">Daily Trip Ledger</h1>
              <span className="bg-emerald-100 text-emerald-800 text-[11px] font-semibold px-2 py-0.5 rounded-full">{monthLabel}</span>
              {savedAt && !saveError && <span className="text-[11px] text-gray-500">Saved {savedAt}</span>}
              {saveError && <span className="text-[11px] text-red-700 font-semibold">Not saved: {saveError}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs" data-guide-step="ledger-pickers" data-guide-title="Contract and month" data-guide-text="Pick which contract and month you are filling. Each contract has its own ledger.">
              <label className="flex items-center gap-1.5">
                <span className="text-gray-500">Contract</span>
                <select
                  value={contractId}
                  onChange={(e) => setContractId(e.target.value)}
                  className="border border-gray-300 rounded-lg px-2 py-1 text-xs font-semibold"
                  aria-label="Contract"
                >
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {customers.find((cu) => cu.id === c.customerId)?.name || c.agreementNo} — {c.agreementNo}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                <span className="text-gray-500">Month</span>
                <input
                  type="month"
                  value={yearMonth}
                  onChange={(e) => e.target.value && setYearMonth(e.target.value)}
                  className="border border-gray-300 rounded-lg px-2 py-1 text-xs font-mono"
                  aria-label="Ledger month"
                />
              </label>
              {isItemised ? null : terms ? (
                <span className="text-gray-500">
                  Duty {terms.includedHoursPerDay} h/day · Min {terms.includedKm} km · Extra ₹{terms.extraHourRate}/h, ₹{terms.extraKmRate}/km
                </span>
              ) : (
                <span className="text-amber-700">No rate card in force for this month — set contract terms before closing.</span>
              )}
            </div>
            {customer && <p className="text-[11px] text-gray-500">{customer.name}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeAnomalies.length > 0 ? (
            <button
              onClick={() => setIsAnomalyDrawerOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-lg text-xs font-semibold"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>{activeAnomalies.length} flagged</span>
            </button>
          ) : (
            <span className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Odometer &amp; hours verified
            </span>
          )}
          <button
            onClick={() => setIsShareModalOpen(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
              approvalStatus.status === 'approved' ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : 'bg-indigo-50 border-indigo-200 text-indigo-800 hover:bg-indigo-100'
            }`}
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{approvalStatus.status === 'approved' ? `Approved by ${approvalStatus.approvedBy || 'coordinator'}` : 'Send for sign-off'}</span>
          </button>
          <button onClick={onOpenDriverView} className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-xs font-medium">
            <Smartphone className="w-3.5 h-3.5 text-gray-600" />
            <span>Driver app</span>
          </button>
          <button onClick={() => setIsImportWizardOpen(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-800 rounded-lg text-xs font-semibold">
            <Upload className="w-3.5 h-3.5" />
            <span>Import Excel</span>
          </button>
          {onOpenMonthClose && (
            <button onClick={onOpenMonthClose} className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Close month &amp; invoice</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto max-h-[600px]" data-guide-step="ledger-grid" data-guide-title="One row per day" data-guide-text="Enter km and times for each day. Totals, extra hours and warnings are calculated as you type, and the month saves automatically.">
          <table className="w-full text-xs text-left border-collapse min-w-[1400px]">
            <thead className="bg-gray-100 text-gray-700 uppercase font-bold text-[10px] tracking-wider sticky top-0 z-10 border-b border-gray-200">
              <tr>
                <th className="px-2 py-3 text-center w-10 border-r border-gray-200">SL</th>
                <th className="px-2 py-3 w-28 border-r border-gray-200">Date</th>
                <th className="px-2 py-3 w-28 border-r border-gray-200">Day status<InfoTip term="dayStatus" /></th>
                <th className="px-2 py-3 w-32 border-r border-gray-200">Driver</th>
                <th className="px-2 py-3 w-36 border-r border-gray-200">Vehicle</th>
                <th className="px-2 py-3 text-right w-24 border-r border-gray-200">St KM</th>
                <th className="px-2 py-3 text-right w-24 border-r border-gray-200">Cl KM</th>
                <th className="px-2 py-3 text-right w-16 border-r border-gray-200 bg-emerald-50/60">T KM</th>
                <th className="px-2 py-3 text-center w-20 border-r border-gray-200">St time</th>
                <th className="px-2 py-3 text-center w-20 border-r border-gray-200">Cl time</th>
                <th className="px-2 py-3 text-center w-16 border-r border-gray-200">Hours<InfoTip term="dutyHours" /></th>
                <th className="px-2 py-3 text-center w-16 border-r border-gray-200 bg-amber-50/60">Addl hrs<InfoTip term="extraHours" /></th>
                <th className="px-2 py-3 text-center w-14 border-r border-gray-200">Night bata<InfoTip term="nightBata" /></th>
                <th className="px-2 py-3 text-center w-14 border-r border-gray-200">Outstn bata<InfoTip term="outstationBata" /></th>
                <th className="px-2 py-3 text-right w-20 border-r border-gray-200">Airport tax<InfoTip term="airportTax" /></th>
                <th className="px-2 py-3 text-right w-20 border-r border-gray-200">Permit / toll</th>
                <th className="px-2 py-3 border-r border-gray-200">Remarks / destination</th>
                <th className="px-2 py-3 text-center w-14">&nbsp;</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {entries.map((entry, idx) => {
                const dayName = new Date(`${entry.date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
                const isRun = entry.dayStatus === 'RUN' || entry.dayStatus === 'SUBSTITUTE';
                const rowAnomalies = anomaliesByDate.get(entry.date) || [];
                const durMinutes = entry.durationMinutes || 0;
                const extraMinutes = Math.max(0, durMinutes - includedHoursPerDay * 60);
                return (
                  <tr
                    key={rowKey(entry, idx)}
                    className={!isRun ? 'bg-gray-100/70 text-gray-400' : rowAnomalies.length > 0 ? 'bg-amber-50/40' : idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/40'}
                  >
                    <td className="px-2 py-1.5 text-center font-mono text-gray-500 border-r border-gray-100">{idx + 1}</td>
                    <td className="px-2 py-1.5 border-r border-gray-100 whitespace-nowrap font-medium text-gray-800">
                      {entry.date.split('-').reverse().join('/')}
                      <span className={`ml-1 text-[10px] font-bold ${dayName === 'Sun' ? 'text-red-600' : 'text-gray-500'}`}>{dayName}</span>
                    </td>
                    <td className="px-1.5 py-1 border-r border-gray-100">
                      <select
                        value={entry.dayStatus}
                        onChange={(e) => handleCellChange(idx, 'dayStatus', e.target.value)}
                        aria-label={`Day status for ${entry.date}`}
                        className="w-full text-xs font-semibold rounded px-1 py-1 border border-gray-200 bg-white"
                      >
                        {DAY_STATUS_OPTIONS.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1.5 py-1 border-r border-gray-100">
                      <select
                        value={drivers.find((d) => d.name === entry.driverName || (entry.driverName && d.name.toLowerCase().startsWith(entry.driverName.toLowerCase())))?.id || ''}
                        onChange={(e) => {
                          const d = drivers.find((x) => x.id === e.target.value);
                          handleCellChange(idx, 'driverName', d?.name || undefined);
                        }}
                        aria-label={`Driver for ${entry.date}`}
                        className="w-full text-xs rounded px-1 py-1 border border-gray-200 bg-white"
                      >
                        <option value="">—</option>
                        {drivers.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-1.5 py-1 border-r border-gray-100">
                      {isRun ? (
                        <select
                          value={vehicles.find((v) => plateKey(v.displayRegNo) === plateKey(entry.vehiclePlate) || plateKey(v.regNo) === plateKey(entry.vehiclePlate))?.id || ''}
                          onChange={(e) => {
                            const v = vehicles.find((x) => x.id === e.target.value);
                            handleCellChange(idx, 'vehiclePlate', v?.displayRegNo || undefined);
                          }}
                          aria-label={`Vehicle for ${entry.date}`}
                          className="w-full text-xs font-mono rounded px-1 py-1 border border-gray-200 bg-white"
                        >
                          <option value="">— pick vehicle —</option>
                          {vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.displayRegNo}
                              {v.makeModel ? ` · ${v.makeModel}` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-semibold text-gray-500">{DAY_STATUS_OPTIONS.find((o) => o.value === entry.dayStatus)?.label}</span>
                      )}
                    </td>
                    <td className="px-1 py-1 border-r border-gray-100 text-right">
                      {isRun ? (
                        <input
                          type="number"
                          value={entry.startKm ?? ''}
                          onChange={(e) => handleCellChange(idx, 'startKm', e.target.value)}
                          onDoubleClick={() => handleAutoFillStartKm(idx)}
                          aria-label={`Start KM for ${entry.date}`}
                          className={`${inputCls} text-right`}
                          title="Double-click to copy the vehicle's previous close KM"
                        />
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-1 py-1 border-r border-gray-100 text-right">
                      {isRun ? (
                        <input
                          type="number"
                          value={entry.closeKm ?? ''}
                          onChange={(e) => handleCellChange(idx, 'closeKm', e.target.value)}
                          aria-label={`Close KM for ${entry.date}`}
                          className={`${inputCls} text-right`}
                        />
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-2 py-1.5 border-r border-gray-100 text-right font-mono font-bold text-emerald-900 bg-emerald-50/20">{isRun ? entry.usedKm ?? 0 : ''}</td>
                    <td className="px-1 py-1 border-r border-gray-100 text-center">
                      {isRun ? (
                        <input
                          type="text"
                          value={entry.startTime ?? ''}
                          onChange={(e) => handleCellChange(idx, 'startTime', e.target.value)}
                          aria-label={`Start time for ${entry.date}`}
                          className={`${inputCls} text-center`}
                          placeholder="08:30"
                        />
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-1 py-1 border-r border-gray-100 text-center">
                      {isRun ? (
                        <input
                          type="text"
                          value={entry.closeTime ?? ''}
                          onChange={(e) => handleCellChange(idx, 'closeTime', e.target.value)}
                          aria-label={`Close time for ${entry.date}`}
                          className={`${inputCls} text-center`}
                          placeholder="19:00"
                        />
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-2 py-1.5 border-r border-gray-100 text-center font-mono">{isRun && durMinutes > 0 ? formatMinutesToHM(durMinutes) : ''}</td>
                    <td className="px-2 py-1.5 border-r border-gray-100 text-center font-mono font-bold text-amber-900 bg-amber-50/20">
                      {isRun && extraMinutes > 0 ? formatMinutesToHM(extraMinutes) : ''}
                    </td>
                    <td className="px-1 py-1 border-r border-gray-100 text-center">
                      {isRun && (
                        <input
                          type="checkbox"
                          checked={entry.nightBata || false}
                          onChange={(e) => handleCellChange(idx, 'nightBata', e.target.checked)}
                          aria-label={`Night bata for ${entry.date}`}
                          className="rounded text-emerald-600 h-3.5 w-3.5"
                        />
                      )}
                    </td>
                    <td className="px-1 py-1 border-r border-gray-100 text-center">
                      {isRun && (
                        <input
                          type="checkbox"
                          checked={entry.outstationBata || false}
                          onChange={(e) => handleCellChange(idx, 'outstationBata', e.target.checked)}
                          aria-label={`Outstation bata for ${entry.date}`}
                          className="rounded text-emerald-600 h-3.5 w-3.5"
                        />
                      )}
                    </td>
                    <td className="px-1 py-1 border-r border-gray-100 text-right">
                      {isRun ? (
                        <input
                          type="number"
                          value={entry.airportTax || ''}
                          onChange={(e) => handleCellChange(idx, 'airportTax', e.target.value === '' ? 0 : Number(e.target.value))}
                          aria-label={`Airport tax for ${entry.date}`}
                          className={`${inputCls} text-right`}
                          placeholder="0"
                        />
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-1 py-1 border-r border-gray-100 text-right">
                      {isRun ? (
                        <input
                          type="number"
                          value={entry.permit || ''}
                          onChange={(e) => handleCellChange(idx, 'permit', e.target.value === '' ? 0 : Number(e.target.value))}
                          aria-label={`Permit or toll for ${entry.date}`}
                          className={`${inputCls} text-right`}
                          placeholder="0"
                        />
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-1.5 py-1 border-r border-gray-100">
                      <input
                        type="text"
                        value={entry.remarks ?? ''}
                        onChange={(e) => handleCellChange(idx, 'remarks', e.target.value)}
                        aria-label={`Remarks for ${entry.date}`}
                        className="w-full text-xs text-gray-800 border border-transparent hover:border-gray-300 focus:border-emerald-500 rounded px-1.5 py-0.5 bg-transparent focus:bg-white"
                        placeholder={entry.dayStatus === 'HOLIDAY' ? 'e.g. Onam' : 'e.g. Kachani, Airport'}
                      />
                    </td>
                    <td className="px-1 py-1 text-center whitespace-nowrap">
                      {rowAnomalies.length > 0 && (
                        <button
                          onClick={() => setIsAnomalyDrawerOpen(true)}
                          aria-label={`View anomalies for ${entry.date}`}
                          className="p-1 rounded hover:bg-amber-100 text-amber-600"
                          title={rowAnomalies.map((a) => a.title).join(', ')}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => addRowForDay(idx)}
                        className="p-1 rounded hover:bg-gray-200 text-gray-500 text-[11px] font-bold"
                        title="Add another vehicle / driver for this day"
                        aria-label={`Add another vehicle for ${entry.date}`}
                      >
                        +
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {isItemised && (
          <div className="bg-gray-900 text-white p-4 border-t border-gray-800 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap gap-6">
              <div>
                <span className="text-[10px] text-gray-400 uppercase block">Vehicle-days billed</span>
                <span className="font-bold text-sm text-emerald-400">{itemised?.rows.length ?? 0}</span>
              </div>
              <div>
                <span className="text-[10px] text-gray-400 uppercase block">Total KM</span>
                <span className="font-mono font-bold text-sm">{totals.totalKm}</span>
              </div>
              <div>
                <span className="text-[10px] text-gray-400 uppercase block">Rate card</span>
                <span className="font-mono">{rateCard ? `₹${rateCard.baseAmount} for ${rateCard.includedHours}h / ${rateCard.includedKm} km · +₹${rateCard.extraHourRate}/h · +₹${rateCard.extraKmRate}/km` : 'No rate card — add one to the contract'}</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] text-gray-400 uppercase block">Total payable (Format B)</span>
              <span className="font-display font-bold text-lg text-emerald-400">{itemised ? `₹${itemised.totalAmount.toLocaleString('en-IN')}` : '—'}</span>
            </div>
          </div>
        )}
        {/* Month-end summary (4.4a), calculated by the billing engine from the contract's rate card */}
        {!isItemised && (
        <div className="bg-gray-900 text-white p-4 border-t border-gray-800 grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-4 text-xs">
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Working days</span>
            <span className="font-bold text-sm text-emerald-400">
              {totals.runDays} <span className="text-xs text-gray-400 font-normal">/ {daysInMonth}</span>
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Minimum / used KM</span>
            <span className="font-mono font-bold text-sm">
              {summary ? summary.fixedKm : '—'} / {totals.totalKm}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Amount for addl. KM</span>
            <span className="font-mono font-bold text-sm">₹{(summary?.extraKmAmount ?? 0).toLocaleString('en-IN')}</span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Additional hours</span>
            <span className="font-mono font-bold text-sm text-amber-400">
              {formatMinutesToHM(totals.extra)}{' '}
              <span className="text-[10px] font-normal text-gray-300">(₹{(summary?.extraHoursAmount ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })})</span>
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Night / outstation bata</span>
            <span className="font-bold">
              ₹{summary?.nightBataAmount ?? 0} / ₹{summary?.outstationBataAmount ?? 0}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Airport tax / permit &amp; toll</span>
            <span className="font-mono font-bold">
              ₹{summary?.airportTaxAmount ?? 0} / ₹{summary?.tollPermitAmount ?? 0}
            </span>
          </div>
          <div>
            <span className="text-[10px] text-gray-400 uppercase block">Contractual amount</span>
            <span className="font-mono font-bold">₹{(summary?.monthlyFixedAmount ?? 0).toLocaleString('en-IN')}</span>
          </div>
          <div className="text-right">
            <span className="text-[10px] text-gray-400 uppercase block">Total payable</span>
            <span className="font-display font-bold text-lg text-emerald-400">{summary ? `₹${summary.totalAmount.toLocaleString('en-IN')}` : '—'}</span>
          </div>
        </div>
        )}
      </div>

      {isAnomalyDrawerOpen && (
        <div className="fixed inset-0 bg-black/50 flex justify-end z-50">
          <div className="w-full max-w-md bg-white h-full shadow-2xl p-6 overflow-y-auto flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-gray-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                  <h2 className="text-base font-bold text-gray-900 font-display">Ledger review</h2>
                </div>
                <button onClick={() => setIsAnomalyDrawerOpen(false)} className="p-1 rounded-md text-gray-400 hover:text-gray-600" aria-label="Close">
                  ✕
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-2">Odometer continuity per vehicle, duty hours, holiday runs and bata rules (same checks as section 4.9).</p>
              <div className="mt-4 space-y-3">
                {anomalies.map((a) => {
                  const isAck = ledgerService.isAnomalyAcknowledged(a.id);
                  return (
                    <div
                      key={a.id}
                      className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                        isAck ? 'bg-gray-50 border-gray-200 opacity-60' : a.severity === 'critical' ? 'bg-red-50 border-red-200' : a.severity === 'warning' ? 'bg-amber-50 border-amber-200' : 'bg-blue-50 border-blue-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-gray-900">
                          <span className="font-mono text-gray-500">{a.entryDate}</span> · {a.title}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded uppercase bg-white border border-gray-200">{a.severity}</span>
                      </div>
                      <p className="text-gray-600">{a.description}</p>
                      <div className="pt-1 flex justify-end">
                        <button
                          onClick={() =>
                            isAck ? ledgerService.unacknowledgeAnomaly(a.id) : ledgerService.acknowledgeAnomaly(a.id, currentUser?.name || 'office')
                          }
                          className="flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded bg-white hover:bg-gray-100 border border-gray-300"
                        >
                          <Check className="w-3 h-3" />
                          <span>{isAck ? 'Acknowledged' : 'Acknowledge'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {isShareModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <div className="flex items-center gap-2">
                <Share2 className="w-5 h-5 text-emerald-700" />
                <h3 className="text-base font-bold text-gray-900 font-display">Customer ledger sign-off</h3>
              </div>
              <button onClick={() => setIsShareModalOpen(false)} className="text-gray-400 hover:text-gray-600" aria-label="Close">
                ✕
              </button>
            </div>
            <p className="text-xs text-gray-600">
              Send this link to the coordinator at {customer?.name || 'the customer'} to review and sign off the {monthLabel} ledger before invoicing.
            </p>
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs font-mono text-emerald-800 break-all select-all">{approvalUrl}</div>
            <div className="flex items-center gap-2 pt-2">
              <button onClick={copyApprovalUrl} className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold">
                <Check className="w-4 h-4" />
                <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
              </button>
              <button
                onClick={() => {
                  setIsShareModalOpen(false);
                  onOpenCustomerApproval();
                }}
                className="flex-1 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg text-xs font-semibold"
              >
                Open approval portal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
