import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Receipt, Trash2, X } from 'lucide-react';
import { Customer, Driver, MastersService, Vehicle } from '../../services/mastersService';
import {
  DailyTrip,
  DailyTripsService,
  PAYMENT_MODE_LABELS,
  TripPaymentMode,
  buildCreditInvoiceDraft,
  findLikelyDuplicate,
  searchTrips,
  tripMargin,
  summariseTrips,
  tripKm,
  tripTotal,
  validateDailyTrip,
} from '../../services/dailyTripsService';
import type { BookingInvoiceDraft } from '../../services/dispatchService';
import { QuickInvoiceModal } from '../billing/QuickInvoiceModal';
import { useAuth } from '../../context/AuthContext';
import { VehiclePicker } from '../common/VehiclePicker';
import { vehicleModel } from '../common/vehicleSearch';
import { MoneyInput } from '../common/MoneyInput';

/**
 * Daily Trips: loose / on-call trips run every day outside contracts and quotes.
 * Cash and UPI are collected on the spot (from the driver); credit trips are billed together later.
 */

const localIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shiftDay = (iso: string, by: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return localIso(new Date(y, m - 1, d + by));
};
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const input = 'w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none bg-white';
const label = 'block font-semibold text-ink mb-1';

const MODE_STYLES: Record<TripPaymentMode, string> = {
  cash: 'bg-emerald-100 text-emerald-800',
  upi: 'bg-sky-100 text-sky-800',
  credit: 'bg-amber-100 text-amber-800',
};

const blankTrip = (date: string): DailyTrip => ({
  id: crypto.randomUUID(),
  tripDate: date,
  customerId: null,
  customerName: '',
  customerPhone: '',
  amount: 0,
  tollParking: 0,
  parking: 0,
  costAmount: null,
  commissionAmount: 0,
  paymentMode: 'cash',
  collected: false,
});

export const DailyTripsView: React.FC = () => {
  const { currentUser } = useAuth();
  const [date, setDate] = useState(localIso());
  const [trips, setTrips] = useState<DailyTrip[]>([]);
  const [credit, setCredit] = useState<DailyTrip[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [blockedVendors, setBlockedVendors] = useState<Map<string, string>>(new Map());
  const [editing, setEditing] = useState<DailyTrip | null>(null);
  const [draft, setDraft] = useState<{ ids: string[]; invoice: BookingInvoiceDraft } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Looking across all dates: a search, or the list of trips still to come
  const [query, setQuery] = useState('');
  const [upcoming, setUpcoming] = useState(false);
  const [allTrips, setAllTrips] = useState<DailyTrip[]>([]);
  const searching = upcoming || query.trim() !== '';

  const vehicleName = (id?: string | null) => vehicles.find((v) => v.id === id)?.displayRegNo || '';
  const driverName = (id?: string | null) => drivers.find((d) => d.id === id)?.name || '';

  const load = async () => {
    setError(null);
    try {
      const [t, c] = await Promise.all([DailyTripsService.list(date, date), DailyTripsService.unbilledCredit()]);
      if (searching) setAllTrips(await DailyTripsService.list('2000-01-01', '2999-12-31'));
      setTrips(t);
      setCredit(c);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.all([MastersService.getCustomers(), MastersService.getVehicles(), MastersService.getDrivers(), MastersService.getVendors()]).then(([c, v, d, ven]) => {
      setBlockedVendors(new Map(ven.filter((x) => x.isBlocked).map((x) => [x.id, x.blockReason || ''])));
      setCustomers(c.filter((x) => x.isActive));
      setVehicles(v.filter((x) => x.isActive));
      setDrivers(d.filter((x) => x.isActive));
    });
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, searching]);

  const rows = useMemo(() => {
    if (!searching) return trips;
    // Vehicles are searched by model as well as number
    const vehicleText = (id?: string | null) => {
      const v = vehicles.find((x) => x.id === id);
      return v ? `${vehicleModel(v)} ${v.displayRegNo}` : '';
    };
    const found = searchTrips(allTrips, query, vehicleText, driverName);
    return upcoming ? found.filter((t) => t.tripDate > localIso()).reverse() : found;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searching, upcoming, query, trips, allTrips, vehicles, drivers]);

  const day = useMemo(() => summariseTrips(trips), [trips]);

  // Cash / UPI the office has not yet received, per driver
  const toCollect = useMemo(() => {
    const map = new Map<string, { driverId: string; trips: DailyTrip[]; total: number }>();
    for (const t of trips) {
      if (t.paymentMode === 'credit' || t.collected) continue;
      const key = t.driverId || '';
      const row = map.get(key) || { driverId: key, trips: [], total: 0 };
      row.trips.push(t);
      row.total += tripTotal(t);
      map.set(key, row);
    }
    return [...map.values()];
  }, [trips]);

  // Unbilled credit trips (any date), per customer
  const creditByCustomer = useMemo(() => {
    const map = new Map<string, { customerId: string; name: string; trips: DailyTrip[]; total: number }>();
    for (const t of credit) {
      const key = t.customerId || t.customerName;
      const row = map.get(key) || { customerId: t.customerId || '', name: t.customerName, trips: [], total: 0 };
      row.trips.push(t);
      row.total += tripTotal(t);
      map.set(key, row);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [credit]);

  const markCollected = async (ids: string[], value: boolean) => {
    try {
      await DailyTripsService.setCollected(ids, value);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const remove = async (t: DailyTrip) => {
    if (!window.confirm(`Delete the trip for ${t.customerName} on ${t.tripDate}? This cannot be undone.`)) return;
    try {
      await DailyTripsService.remove(t.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const billCustomer = (row: { customerId: string; name: string; trips: DailyTrip[] }) => {
    const cust = customers.find((c) => c.id === row.customerId);
    if (!cust) return setError(`${row.name} is not in the customer list, so these trips cannot be billed. Edit the trips and pick the saved customer.`);
    setDraft({ ids: row.trips.map((t) => t.id), invoice: buildCreditInvoiceDraft(row.trips, cust, vehicleName) });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5 text-xs">
      <div className="bg-card border border-line p-5 rounded-xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink font-heading">Daily Trips</h2>
          <p className="text-ink-soft">Loose and on-call trips run each day, outside contracts and quotes. Cash and UPI are collected on the spot; credit trips are billed together later.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setDate(shiftDay(date, -1))} aria-label="Previous day" className="p-2 border border-line rounded-lg bg-white">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Trip date" className="px-3 py-2 border border-line rounded-lg font-mono bg-white" />
          <button onClick={() => setDate(shiftDay(date, 1))} aria-label="Next day" className="p-2 border border-line rounded-lg bg-white">
            <ChevronRight className="w-4 h-4" />
          </button>
          {date !== localIso() && (
            <button onClick={() => setDate(localIso())} className="px-3 py-2 border border-line rounded-lg bg-white font-semibold">
              Today
            </button>
          )}
          <button onClick={() => setEditing(blankTrip(date))} className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand text-white rounded-lg font-semibold">
            <Plus className="w-4 h-4" /> Add trip
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search all trips"
          placeholder="Search all dates: customer, phone, place, vehicle, driver…"
          className="flex-1 min-w-[16rem] px-3 py-2 border border-line rounded-lg bg-white"
        />
        <button onClick={() => setUpcoming(!upcoming)} aria-pressed={upcoming} className={`px-3 py-2 border rounded-lg font-semibold ${upcoming ? 'bg-brand text-white border-brand' : 'bg-white border-line'}`}>
          Upcoming trips
        </button>
        {searching && (
          <span role="status" className="text-ink-soft">
            {rows.length} trip(s) from all dates, {inr(rows.reduce((s, t) => s + tripTotal(t), 0))}
          </span>
        )}
      </div>

      {!searching && (
        <>
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {(
          [
            ['Trips', String(day.count), 'text-ink'],
            ['KM run', day.km.toLocaleString('en-IN'), 'text-ink'],
            ['Cash', inr(day.cash), 'text-emerald-700'],
            ['UPI', inr(day.upi), 'text-sky-700'],
            ['Credit', inr(day.credit), 'text-amber-700'],
            ['Still to collect', inr(day.toCollect), day.toCollect > 0 ? 'text-red-700' : 'text-ink'],
            ['Our margin', inr(day.margin), day.margin < 0 ? 'text-red-700' : 'text-ink'],
          ] as const
        ).map(([l, v, c]) => (
          <div key={l} className="bg-card border border-line rounded-xl p-3">
            <div className="text-ink-soft font-medium">{l}</div>
            <div className={`text-xl font-bold font-heading mt-0.5 ${c}`}>{v}</div>
          </div>
        ))}
      </div>

      {day.withoutCost > 0 && (
        <p className="text-ink-soft">
          Margin leaves out {day.withoutCost} trip(s) with no cost entered.
        </p>
      )}

        </>
      )}

      <div className="bg-card border border-line rounded-xl overflow-x-auto">
        <table className="min-w-full divide-y divide-line">
          <thead className="bg-paper text-ink-soft uppercase">
            <tr>
              <th className="px-3 py-2 text-left">{searching ? 'Date / time' : 'Time'}</th>
              <th className="px-3 py-2 text-left">Customer</th>
              <th className="px-3 py-2 text-left">From → To</th>
              <th className="px-3 py-2 text-left">Vehicle / driver</th>
              <th className="px-3 py-2 text-right">KM</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2 text-right">Margin</th>
              <th className="px-3 py-2 text-left">Payment</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading ? (
              <tr>
                <td colSpan={9} className="px-3 py-6 text-center text-ink-soft">
                  Loading…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-ink-soft">
                  {searching ? 'No trips found.' : `No trips on ${date}. Press “Add trip” to record one.`}
                </td>
              </tr>
            ) : (
              rows.map((t) => (
                <tr key={t.id} className="hover:bg-paper/50">
                  <td className="px-3 py-2 font-mono whitespace-nowrap">
                    {searching && (
                      <button
                        onClick={() => {
                          setQuery('');
                          setUpcoming(false);
                          setDate(t.tripDate);
                        }}
                        title="Open this day"
                        className="block text-brand font-semibold hover:underline"
                      >
                        {t.tripDate.split('-').reverse().join('/')}
                      </button>
                    )}
                    {[t.startTime, t.endTime].filter(Boolean).join('–') || '—'}
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-semibold text-ink">{t.customerName}</div>
                    {t.customerPhone && <div className="font-mono text-ink-faint">{t.customerPhone}</div>}
                  </td>
                  <td className="px-3 py-2">{[t.fromPlace, t.toPlace].filter(Boolean).join(' → ') || '—'}</td>
                  <td className="px-3 py-2">
                    <div className="font-mono">{vehicleName(t.vehicleId) || '—'}</div>
                    <div className="text-ink-faint">{driverName(t.driverId)}</div>
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{tripKm(t) || '—'}</td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">
                    {inr(tripTotal(t))}
                    {t.tollParking > 0 && <div className="text-[10px] text-ink-faint font-normal">incl. toll/parking {inr(t.tollParking)}</div>}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {tripMargin(t) === null ? <span className="text-ink-faint">—</span> : <span className={tripMargin(t)! < 0 ? 'text-red-700 font-semibold' : 'font-semibold'}>{inr(tripMargin(t)!)}</span>}
                    {(t.commissionAmount || 0) > 0 && (
                      <div className="text-[10px] text-ink-faint">
                        commission {inr(t.commissionAmount!)}
                        {t.commissionTo ? ` to ${t.commissionTo}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${MODE_STYLES[t.paymentMode]}`}>{PAYMENT_MODE_LABELS[t.paymentMode]}</span>
                    {t.paymentMode === 'credit' ? (
                      <div className="text-[11px] mt-0.5">{t.invoiceNumber ? `Invoice ${t.invoiceNumber}` : <span className="text-amber-800">Not billed yet</span>}</div>
                    ) : (
                      <label className="flex items-center gap-1 mt-0.5 text-[11px]">
                        <input type="checkbox" checked={t.collected} onChange={(e) => markCollected([t.id], e.target.checked)} /> Collected
                      </label>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <button onClick={() => setEditing(t)} className="text-brand font-semibold hover:underline mr-3">
                      {t.invoiceId ? 'View' : 'Edit'}
                    </button>
                    {!t.invoiceId && (
                      <button onClick={() => remove(t)} aria-label={`Delete trip for ${t.customerName}`} className="text-ink-faint hover:text-red-700 align-middle">
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!searching && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-card border border-line rounded-xl p-4 space-y-2">
          <h3 className="font-bold text-ink text-sm">Cash &amp; UPI to collect on {date}</h3>
          {toCollect.length === 0 ? (
            <p className="text-ink-soft">Nothing pending. Every cash and UPI trip this day is marked collected.</p>
          ) : (
            toCollect.map((r) => (
              <div key={r.driverId} className="flex items-center justify-between border border-line rounded-lg p-2.5">
                <div>
                  <div className="font-semibold text-ink">{driverName(r.driverId) || 'No driver set'}</div>
                  <div className="text-ink-soft">{r.trips.length} trip(s)</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-sm">{inr(r.total)}</span>
                  <button onClick={() => markCollected(r.trips.map((t) => t.id), true)} className="px-3 py-1.5 bg-emerald-700 text-white rounded-lg font-semibold">
                    Mark collected
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="bg-card border border-line rounded-xl p-4 space-y-2">
          <h3 className="font-bold text-ink text-sm">Credit trips not yet billed (all dates)</h3>
          {creditByCustomer.length === 0 ? (
            <p className="text-ink-soft">No unbilled credit trips.</p>
          ) : (
            creditByCustomer.map((r) => (
              <div key={r.customerId || r.name} className="flex items-center justify-between border border-line rounded-lg p-2.5">
                <div>
                  <div className="font-semibold text-ink">{r.name}</div>
                  <div className="text-ink-soft">
                    {r.trips.length} trip(s), {r.trips[0].tripDate}
                    {r.trips.length > 1 ? ` to ${r.trips[r.trips.length - 1].tripDate}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-sm">{inr(r.total)}</span>
                  <button onClick={() => billCustomer(r)} className="inline-flex items-center gap-1 px-3 py-1.5 bg-brand text-white rounded-lg font-semibold">
                    <Receipt className="w-3.5 h-3.5" /> Bill these trips
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
      )}

      {editing && (
        <TripForm
          trip={editing}
          customers={customers}
          vehicles={vehicles}
          drivers={drivers}
          blockedVendors={blockedVendors}
          createdBy={currentUser?.name || currentUser?.email || ''}
          onClose={() => setEditing(null)}
          onSaved={async (saved) => {
            setEditing(null);
            if (saved.tripDate !== date) setDate(saved.tripDate);
            else await load();
          }}
        />
      )}

      {draft && (
        <QuickInvoiceModal
          prefill={draft.invoice}
          onClose={() => {
            setDraft(null);
            load();
          }}
          onIssued={(invoiceId, invoiceNumber) => {
            DailyTripsService.markInvoiced(draft.ids, invoiceId, invoiceNumber)
              .then(load)
              .catch((e) => setError(`Invoice ${invoiceNumber} was issued, but the trips could not be marked as billed: ${e.message}`));
          }}
        />
      )}
    </div>
  );
};

interface FormProps {
  trip: DailyTrip;
  customers: Customer[];
  vehicles: Vehicle[];
  drivers: Driver[];
  /** vendor id → why they are blocked */
  blockedVendors: Map<string, string>;
  createdBy: string;
  onClose: () => void;
  onSaved: (t: DailyTrip) => void;
}

const TripForm: React.FC<FormProps> = ({ trip, customers, vehicles, drivers, blockedVendors, createdBy, onClose, onSaved }) => {
  const [f, setF] = useState<DailyTrip>({ ...trip });
  const [custQuery, setCustQuery] = useState(trip.customerName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = Boolean(trip.invoiceId);
  const set = (p: Partial<DailyTrip>) => setF((x) => ({ ...x, ...p }));
  const parking = f.parking || 0;
  const toll = (f.tollParking || 0) - parking;
  const margin = tripMargin(f);
  const blockedWhy = (vendorId?: string | null) => (vendorId && blockedVendors.has(vendorId) ? `vendor blocked: ${blockedVendors.get(vendorId)}` : undefined);
  const numOrNull = (v: string) => (v === '' ? null : Number(v));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const matches = useMemo(() => {
    const q = custQuery.trim().toLowerCase();
    if (q.length < 2 || f.customerId) return [];
    const digits = q.replace(/\D/g, '');
    return customers
      .filter((c) => c.name.toLowerCase().includes(q) || (digits.length >= 3 && [c.phone, ...(c.extraPhones || [])].some((p) => (p || '').replace(/\D/g, '').includes(digits))))
      .slice(0, 6);
  }, [custQuery, customers, f.customerId]);

  const pickVehicle = (vehicleId: string) => {
    // The vehicle's regular driver is filled in; change it if someone else drove.
    const regular = drivers.find((d) => d.assignedVehicleId === vehicleId || d.currentVehicleId === vehicleId);
    set({ vehicleId: vehicleId || null, ...(regular && !f.driverId ? { driverId: regular.id } : {}) });
  };

  const save = async () => {
    const t = { ...f, customerName: custQuery.trim(), createdBy: f.createdBy || createdBy };
    const problems = validateDailyTrip(t);
    if (problems.length) return setError(problems.join(' '));
    setBusy(true);
    setError(null);
    try {
      // Warn about a likely duplicate for a new trip, or when an edit changes what identifies it
      const identity = (x: DailyTrip) => [x.tripDate, x.customerName, x.vehicleId, x.startTime, x.startKm, x.fromPlace, x.toPlace].join('|');
      const unchanged = Boolean(trip.customerName) && identity(trip) === identity(t);
      const dup = unchanged ? null : findLikelyDuplicate(t, await DailyTripsService.list(t.tripDate, t.tripDate));
      if (dup) {
        const o = dup.trip;
        const what = [o.customerName, [o.fromPlace, o.toPlace].filter(Boolean).join(' → '), o.startTime, inr(tripTotal(o))].filter(Boolean).join(', ');
        if (!window.confirm(`This may already be entered (${dup.reason}):\n\n${what}\n\nSave it as a separate trip anyway?`)) return;
      }
      onSaved(await DailyTripsService.save(t));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Daily trip" className="bg-white rounded-2xl shadow-xl border border-line max-w-2xl w-full max-h-[92vh] flex flex-col text-xs">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-line">
          <h3 className="text-base font-bold text-ink">{locked ? `Trip (billed on ${trip.invoiceNumber})` : trip.customerName ? 'Edit trip' : 'Add trip'}</h3>
          <button onClick={onClose} aria-label="Close" className="text-ink-faint hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
        <fieldset disabled={locked} className="space-y-3 min-w-0">
          {locked && <p className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">This trip is on an invoice, so it can no longer be changed.</p>}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className={label}>Date *</label>
              <input type="date" value={f.tripDate} onChange={(e) => set({ tripDate: e.target.value })} className={`${input} font-mono`} />
            </div>
            <div className="col-span-2 md:col-span-3 relative">
              <label className={label}>Customer * (saved customer, or type a walk-in name)</label>
              <div className="flex gap-1.5">
                <input
                  value={custQuery}
                  onChange={(e) => {
                    setCustQuery(e.target.value);
                    if (f.customerId) set({ customerId: null });
                  }}
                  className={input}
                  placeholder="Name or phone… e.g. Walk-in"
                />
                {f.customerId && <span className="self-center px-2 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] whitespace-nowrap">Saved customer</span>}
              </div>
              {matches.length > 0 && (
                <ul className="absolute z-10 left-0 right-0 mt-1 bg-white border border-line rounded-lg shadow-lg max-h-48 overflow-y-auto">
                  {matches.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setCustQuery(c.name);
                          set({ customerId: c.id, customerName: c.name, customerPhone: c.phone || f.customerPhone });
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-paper"
                      >
                        <span className="font-semibold">{c.name}</span> <span className="font-mono text-ink-faint">{c.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <label className={label}>Phone</label>
              <input value={f.customerPhone || ''} inputMode="tel" onChange={(e) => set({ customerPhone: e.target.value })} className={`${input} font-mono`} />
            </div>
            <div className="col-span-1 md:col-span-3 grid grid-cols-2 gap-3">
              <div>
                <label className={label}>From</label>
                <input value={f.fromPlace || ''} onChange={(e) => set({ fromPlace: e.target.value })} className={input} />
              </div>
              <div>
                <label className={label}>To</label>
                <input value={f.toPlace || ''} onChange={(e) => set({ toPlace: e.target.value })} className={input} />
              </div>
            </div>
            <div className="col-span-2">
              <label className={label}>Vehicle</label>
              <VehiclePicker
                vehicles={vehicles}
                value={f.vehicleId}
                onChange={pickVehicle}
                emptyLabel="Pick: type model, e.g. Ertiga"
                note={(x) => (x.engagement === 'on_call' ? 'on call' : '')}
                blocked={(x) => blockedWhy(x.vendorId)}
                className={input}
              />
            </div>
            <div className="col-span-2">
              <label className={label}>Driver</label>
              <select value={f.driverId || ''} onChange={(e) => set({ driverId: e.target.value || null })} className={input}>
                <option value="">—</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id} disabled={Boolean(blockedWhy(d.vendorId)) && f.driverId !== d.id}>
                    {d.name}
                    {blockedWhy(d.vendorId) ? ' (vendor blocked)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={label}>Start time</label>
              <input type="time" value={f.startTime || ''} onChange={(e) => set({ startTime: e.target.value })} className={`${input} font-mono`} />
            </div>
            <div>
              <label className={label}>End time</label>
              <input type="time" value={f.endTime || ''} onChange={(e) => set({ endTime: e.target.value })} className={`${input} font-mono`} />
            </div>
            <div>
              <label className={label}>Start km</label>
              <input type="number" min={0} value={f.startKm ?? ''} onChange={(e) => set({ startKm: numOrNull(e.target.value) })} className={`${input} font-mono`} />
            </div>
            <div>
              <label className={label}>Close km</label>
              <input type="number" min={0} value={f.closeKm ?? ''} onChange={(e) => set({ closeKm: numOrNull(e.target.value) })} className={`${input} font-mono`} />
            </div>
            <div className="col-span-2">
              <label className={label}>Trip amount ₹ (customer pays)</label>
              <MoneyInput value={f.amount} onChange={(n) => set({ amount: n || 0 })} className={`${input} font-mono text-sm`} />
            </div>
            <div>
              <label className={label}>Toll ₹</label>
              <MoneyInput value={toll} onChange={(n) => set({ tollParking: (n || 0) + parking })} className={`${input} font-mono`} />
            </div>
            <div>
              <label className={label}>Parking ₹</label>
              <MoneyInput value={parking} onChange={(n) => set({ parking: n || 0, tollParking: toll + (n || 0) })} className={`${input} font-mono`} />
            </div>
          </div>

          <div className="p-3 rounded-xl border border-line space-y-2">
            <span className={label}>Our side (office only, never on the invoice)</span>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div>
                <label className={label}>Our cost ₹</label>
                <MoneyInput value={f.costAmount} onChange={(n) => set({ costAmount: n })} className={`${input} font-mono`} placeholder="Owner / fuel / driver" />
              </div>
              <div>
                <label className={label}>Commission paid ₹</label>
                <MoneyInput value={f.commissionAmount} onChange={(n) => set({ commissionAmount: n || 0 })} className={`${input} font-mono`} />
              </div>
              <div>
                <label className={label}>Commission to</label>
                <input value={f.commissionTo || ''} onChange={(e) => set({ commissionTo: e.target.value })} className={input} placeholder="Agent / hotel" />
              </div>
              <div>
                <span className={label}>Our margin</span>
                <output className={`block py-2 font-mono text-sm font-bold ${margin !== null && margin < 0 ? 'text-red-700' : 'text-ink'}`}>{margin === null ? 'Enter cost' : inr(margin)}</output>
              </div>
            </div>
            <p className="text-[11px] text-ink-soft">Margin = trip amount − our cost − commission. Toll and parking are passed on to the customer, so they are not counted.</p>
          </div>

          <div className="p-3 rounded-xl border border-line bg-paper space-y-2">
            <span className={label}>Payment</span>
            <div role="radiogroup" aria-label="Payment" className="flex flex-wrap gap-2">
              {(Object.keys(PAYMENT_MODE_LABELS) as TripPaymentMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={f.paymentMode === m}
                  onClick={() => set({ paymentMode: m })}
                  className={`px-4 py-1.5 rounded-lg border font-semibold ${f.paymentMode === m ? 'bg-brand text-white border-brand' : 'bg-white border-line'}`}
                >
                  {PAYMENT_MODE_LABELS[m]}
                </button>
              ))}
            </div>
            {f.paymentMode === 'credit' ? (
              <p className="text-[11px] text-ink-soft">Credit trips must be for a saved customer. They are listed under “Credit trips not yet billed” until you bill them on one invoice.</p>
            ) : (
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={f.collected} onChange={(e) => set({ collected: e.target.checked })} /> Money received by the office
              </label>
            )}
          </div>

          <div>
            <label className={label}>Notes</label>
            <input value={f.notes || ''} onChange={(e) => set({ notes: e.target.value })} className={input} />
          </div>
          {error && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
        </fieldset>
        </div>

        <div className="flex justify-between items-center gap-2 px-6 py-3 border-t border-line">
          <span className="font-mono text-sm font-bold text-ink">Total {inr(tripTotal(f))}</span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 border border-line rounded-lg">
              {locked ? 'Close' : 'Cancel'}
            </button>
            {!locked && (
              <button onClick={save} disabled={busy} className="px-4 py-2 bg-brand text-white rounded-lg font-semibold disabled:opacity-50">
                Save trip
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
