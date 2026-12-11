import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { friendlyDbError } from './mastersService';
import type { BookingInvoiceDraft } from './dispatchService';

/** A loose / on-call trip run outside contracts and quotes (Daily Trips register). */
export type TripPaymentMode = 'cash' | 'upi' | 'credit';

export const PAYMENT_MODE_LABELS: Record<TripPaymentMode, string> = { cash: 'Cash', upi: 'UPI', credit: 'Credit' };

export interface DailyTrip {
  id: string;
  tripDate: string;
  customerId?: string | null;
  customerName: string;
  customerPhone?: string | null;
  vehicleId?: string | null;
  driverId?: string | null;
  fromPlace?: string | null;
  toPlace?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  startKm?: number | null;
  closeKm?: number | null;
  amount: number;
  tollParking: number;
  paymentMode: TripPaymentMode;
  collected: boolean;
  invoiceId?: string | null;
  invoiceNumber?: string | null;
  notes?: string | null;
  createdBy?: string | null;
}

const num = (v: any) => (v === null || v === undefined || v === '' ? null : Number(v));

export function mapDailyTripRow(r: any): DailyTrip {
  return {
    id: r.id,
    tripDate: r.trip_date,
    customerId: r.customer_id,
    customerName: r.customer_name,
    customerPhone: r.customer_phone,
    vehicleId: r.vehicle_id,
    driverId: r.driver_id,
    fromPlace: r.from_place,
    toPlace: r.to_place,
    startTime: r.start_time,
    endTime: r.end_time,
    startKm: num(r.start_km),
    closeKm: num(r.close_km),
    amount: Number(r.amount || 0),
    tollParking: Number(r.toll_parking || 0),
    paymentMode: r.payment_mode,
    collected: Boolean(r.collected),
    invoiceId: r.invoice_id,
    invoiceNumber: r.invoice_number,
    notes: r.notes,
    createdBy: r.created_by,
  };
}

function toRow(t: DailyTrip) {
  return {
    id: t.id,
    trip_date: t.tripDate,
    customer_id: t.customerId || null,
    customer_name: t.customerName.trim(),
    customer_phone: t.customerPhone || null,
    vehicle_id: t.vehicleId || null,
    driver_id: t.driverId || null,
    from_place: t.fromPlace || null,
    to_place: t.toPlace || null,
    start_time: t.startTime || null,
    end_time: t.endTime || null,
    start_km: t.startKm ?? null,
    close_km: t.closeKm ?? null,
    amount: t.amount || 0,
    toll_parking: t.tollParking || 0,
    payment_mode: t.paymentMode,
    collected: t.paymentMode === 'credit' ? false : t.collected,
    notes: t.notes || null,
    created_by: t.createdBy || null,
  };
}

/** Problems that stop a trip from being saved (empty list = fine). */
export function validateDailyTrip(t: Partial<DailyTrip>): string[] {
  const out: string[] = [];
  if (!t.tripDate) out.push('Pick the trip date.');
  if (!t.customerName?.trim()) out.push('Enter the customer name (or "Walk-in").');
  if (t.startKm != null && t.closeKm != null && t.closeKm < t.startKm) out.push('Closing km is less than starting km.');
  if (!(Number(t.amount) >= 0)) out.push('Amount cannot be negative.');
  if (t.paymentMode === 'credit' && !t.customerId) out.push('Credit trips must be for a saved customer, so they can be billed later.');
  return out;
}

export const tripKm = (t: Pick<DailyTrip, 'startKm' | 'closeKm'>) =>
  t.startKm != null && t.closeKm != null && t.closeKm >= t.startKm ? t.closeKm - t.startKm : 0;

export const tripTotal = (t: Pick<DailyTrip, 'amount' | 'tollParking'>) => (t.amount || 0) + (t.tollParking || 0);

/** Day / period totals by payment mode, plus cash and UPI still to collect. */
export function summariseTrips(trips: DailyTrip[]) {
  const s = { count: trips.length, km: 0, cash: 0, upi: 0, credit: 0, total: 0, toCollect: 0, creditUnbilled: 0 };
  for (const t of trips) {
    const amt = tripTotal(t);
    s.km += tripKm(t);
    s[t.paymentMode] += amt;
    s.total += amt;
    if (t.paymentMode !== 'credit' && !t.collected) s.toCollect += amt;
    if (t.paymentMode === 'credit' && !t.invoiceId) s.creditUnbilled += amt;
  }
  return s;
}

/** One invoice for a customer's unbilled credit trips: a line per trip, plus toll & parking. */
export function buildCreditInvoiceDraft(
  trips: DailyTrip[],
  customer: { id: string; name: string; phone?: string | null; email?: string | null },
  vehicleName: (id?: string | null) => string
): BookingInvoiceDraft {
  const sorted = [...trips].sort((a, b) => a.tripDate.localeCompare(b.tripDate));
  const items: BookingInvoiceDraft['items'] = sorted.map((t) => {
    const route = [t.fromPlace, t.toPlace].filter(Boolean).join(' → ');
    const km = tripKm(t);
    const desc = [`Trip ${t.tripDate}`, route, vehicleName(t.vehicleId), km ? `${km} km` : ''].filter(Boolean).join(' · ');
    return { description: desc, quantity: 1, unit: 'trip', rate: t.amount };
  });
  const toll = sorted.reduce((s, t) => s + (t.tollParking || 0), 0);
  if (toll > 0) items.push({ description: 'Toll & parking (at actuals)', quantity: 1, unit: 'lump sum', rate: toll });
  const first = sorted[0]?.tripDate;
  const last = sorted[sorted.length - 1]?.tripDate;
  return {
    bookingId: '',
    bookingNumber: '',
    customerId: customer.id,
    customer: { name: customer.name, phone: customer.phone || '', email: customer.email || '' },
    items,
    taxRatePercent: 0,
    advanceReceived: 0,
    notes: `${sorted.length} trip(s) from ${first}${last && last !== first ? ` to ${last}` : ''}.`,
  };
}

export const DailyTripsService = {
  async list(from: string, to: string): Promise<DailyTrip[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase
      .from('daily_trips')
      .select('*')
      .gte('trip_date', from)
      .lte('trip_date', to)
      .order('trip_date')
      .order('created_at');
    if (error) throw new Error(friendlyDbError(error.message));
    return (data || []).map(mapDailyTripRow);
  },

  async unbilledCredit(): Promise<DailyTrip[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase.from('daily_trips').select('*').eq('payment_mode', 'credit').is('invoice_id', null).order('trip_date');
    if (error) throw new Error(friendlyDbError(error.message));
    return (data || []).map(mapDailyTripRow);
  },

  async save(t: DailyTrip): Promise<DailyTrip> {
    const problems = validateDailyTrip(t);
    if (problems.length) throw new Error(problems.join(' '));
    if (!isSupabaseConfigured) return t;
    const { data, error } = await supabase.from('daily_trips').upsert(toRow(t)).select().single();
    if (error) throw new Error(/daily_trips_km_check/.test(error.message) ? 'Closing km is less than starting km.' : friendlyDbError(error.message));
    return mapDailyTripRow(data);
  },

  async setCollected(ids: string[], collected: boolean): Promise<void> {
    if (!isSupabaseConfigured || ids.length === 0) return;
    const { error } = await supabase.from('daily_trips').update({ collected }).in('id', ids).neq('payment_mode', 'credit');
    if (error) throw new Error(friendlyDbError(error.message));
  },

  async remove(id: string): Promise<void> {
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase.from('daily_trips').delete().eq('id', id).select('id');
    if (error) throw new Error(friendlyDbError(error.message));
    if (!data?.length) throw new Error('This trip is already on an invoice and cannot be deleted.');
  },

  async markInvoiced(ids: string[], invoiceId: string, invoiceNumber: string): Promise<void> {
    if (!isSupabaseConfigured || ids.length === 0) return;
    const { error } = await supabase.from('daily_trips').update({ invoice_id: invoiceId, invoice_number: invoiceNumber }).in('id', ids);
    if (error) throw new Error(friendlyDbError(error.message));
  },
};
