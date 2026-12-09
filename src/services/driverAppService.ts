import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface DriverBooking {
  id: string;
  bookingNumber: string;
  customerName: string;
  customerPhone?: string | null;
  pickupDateTime?: string | null;
  returnDateTime?: string | null;
  pickupAddress?: string | null;
  destination?: string | null;
  specialInstructions?: string | null;
  status?: string | null;
  vehicleName?: string | null;
  openingKm?: number | null;
  openingTime?: string | null;
}

export interface DriverHome {
  driver?: { id: string; name: string; phone?: string | null };
  vehicle?: { id: string; regNo: string; displayRegNo?: string | null; makeModel?: string | null; vehicleType?: string | null; currentOdometer?: number | null } | null;
  contract?: { id: string; agreementNo?: string | null; customerName?: string | null } | null;
  lastCloseKm?: number | null;
  bookings: DriverBooking[];
}

/** Local calendar date (not UTC), so a duty at 1 am is logged on the right day. */
export function localIsoDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Minutes between two "HH:MM" times; a close time earlier than the start means the duty ran past midnight. */
export function dutyMinutes(start: string, close: string): number {
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  if (!/^\d{1,2}:\d{2}$/.test(start) || !/^\d{1,2}:\d{2}$/.test(close)) return 0;
  const d = toMin(close) - toMin(start);
  return d >= 0 ? d : d + 24 * 60;
}

export function formatDuration(mins: number): string {
  return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;
}

export const DriverAppService = {
  /** Start or finish a booking trip; readings go on the booking's duty slip for the office and the invoice. */
  async bookingTrip(
    bookingId: string,
    action: 'start' | 'finish',
    km: number,
    time: string,
    extras: { toll?: number; parking?: number; notes?: string } = {}
  ): Promise<void> {
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.rpc('driver_booking_trip', {
      p_booking: bookingId,
      p_action: action,
      p_km: km,
      p_time: time,
      p_toll: extras.toll || 0,
      p_parking: extras.parking || 0,
      p_notes: extras.notes || null,
    });
    if (error) throw new Error(error.message);
  },

  /** The signed-in driver's vehicle, current contract and next few days of assigned bookings (from the office). */
  async getHome(): Promise<DriverHome> {
    if (!isSupabaseConfigured) return { bookings: [] };
    const { data, error } = await supabase.rpc('driver_home', { p_from: localIsoDate(), p_days: 3 });
    if (error) throw new Error(error.message);
    return { ...(data as DriverHome), bookings: (data as DriverHome)?.bookings || [] };
  },
};
