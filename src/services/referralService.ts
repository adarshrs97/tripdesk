import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { friendlyDbError } from './mastersService';
import {
  PayMode,
  ReferralReward,
  Referrer,
  RewardTerms,
  computeReward,
  validateTerms,
} from '../engine/referrals';

const num = (v: any) => Number(v || 0);

export function mapReferrerRow(r: any): Referrer {
  return {
    id: r.id,
    name: r.name,
    organisation: r.organisation,
    role: r.role,
    phone: r.phone,
    altPhone: r.alt_phone,
    email: r.email,
    city: r.city,
    rewardType: r.reward_type || 'fixed',
    rewardValue: num(r.reward_value),
    payoutDetails: r.payout_details,
    notes: r.notes,
    isActive: r.is_active !== false,
  };
}

function referrerRow(r: Partial<Referrer> & { name: string }) {
  return {
    ...(r.id ? { id: r.id } : {}),
    name: r.name.trim(),
    organisation: r.organisation?.trim() || null,
    role: r.role?.trim() || null,
    phone: r.phone?.trim() || null,
    alt_phone: r.altPhone?.trim() || null,
    email: r.email?.trim() || null,
    city: r.city?.trim() || null,
    reward_type: r.rewardType || 'fixed',
    reward_value: r.rewardValue || 0,
    payout_details: r.payoutDetails?.trim() || null,
    notes: r.notes?.trim() || null,
    is_active: r.isActive !== false,
  };
}

export function mapRewardRow(r: any): ReferralReward {
  return {
    id: r.id,
    referrerId: r.referrer_id,
    bookingId: r.booking_id,
    bookingNumber: r.booking_number,
    guestName: r.guest_name,
    tripDate: r.trip_date,
    rewardType: r.reward_type,
    rewardValue: num(r.reward_value),
    baseAmount: num(r.base_amount),
    amount: num(r.amount),
    status: r.status,
    paidOn: r.paid_on,
    paidMode: r.paid_mode,
    paidRef: r.paid_ref,
    notes: r.notes,
    createdAt: r.created_at,
  };
}

/** Problems that stop a referrer from being saved (empty = fine). */
export function validateReferrer(r: Partial<Referrer>): string[] {
  const out: string[] = [];
  if (!r.name?.trim()) out.push('Enter the referrer’s name.');
  out.push(...validateTerms({ rewardType: r.rewardType || 'fixed', rewardValue: r.rewardValue || 0 }));
  return out;
}

const digits = (s?: string | null) => (s || '').replace(/\D/g, '').slice(-10);

/** An existing referrer with the same phone number, so the same person is not added twice. */
export function findSamePhone(list: Referrer[], phone?: string | null, exceptId?: string): Referrer | undefined {
  const d = digits(phone);
  if (d.length < 10) return undefined;
  return list.find((r) => r.id !== exceptId && (digits(r.phone) === d || digits(r.altPhone) === d));
}

export interface BookingForReward {
  id: string;
  bookingNumber: string;
  customerName: string;
  pickupDateTime?: string;
}

export const ReferralService = {
  async listReferrers(): Promise<Referrer[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase.from('referrers').select('*').order('name');
    if (error) throw new Error(friendlyDbError(error.message));
    return (data || []).map(mapReferrerRow);
  },

  async saveReferrer(r: Partial<Referrer> & { name: string }): Promise<Referrer> {
    const problems = validateReferrer(r);
    if (problems.length) throw new Error(problems.join(' '));
    if (!isSupabaseConfigured) return { ...(r as Referrer), id: r.id || 'local', isActive: r.isActive !== false } as Referrer;
    const { data, error } = await supabase.from('referrers').upsert(referrerRow(r)).select().single();
    if (error) throw new Error(friendlyDbError(error.message));
    return mapReferrerRow(data);
  },

  async listRewards(): Promise<ReferralReward[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase.from('referral_rewards').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(friendlyDbError(error.message));
    return (data || []).map(mapRewardRow);
  },

  /**
   * A booking from a referred guest earns its referrer a reward. The terms are copied onto the reward, so
   * changing the referrer's usual terms later does not change rewards already earned. One per booking.
   */
  async createForBooking(booking: BookingForReward, referrerId: string, terms: RewardTerms, baseAmount: number): Promise<void> {
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.from('referral_rewards').insert({
      referrer_id: referrerId,
      booking_id: booking.id,
      booking_number: booking.bookingNumber,
      guest_name: booking.customerName,
      trip_date: booking.pickupDateTime ? booking.pickupDateTime.slice(0, 10) : null,
      reward_type: terms.rewardType,
      reward_value: terms.rewardValue,
      base_amount: baseAmount,
      amount: computeReward(terms, baseAmount),
    });
    if (error && !/referral_rewards_one_per_booking|duplicate key/i.test(error.message)) throw new Error(friendlyDbError(error.message));
  },

  /** A reward for a trip that is not a booking (done already), added by hand. */
  async addManual(input: { referrerId: string; guestName: string; tripDate: string; baseAmount: number; terms: RewardTerms; notes?: string }): Promise<ReferralReward> {
    const problems = validateTerms(input.terms);
    if (!input.guestName.trim()) problems.push('Enter the guest’s name.');
    if (!input.tripDate) problems.push('Pick the trip date.');
    if (problems.length) throw new Error(problems.join(' '));
    if (!isSupabaseConfigured) throw new Error('Not connected to the database.');
    const { data, error } = await supabase
      .from('referral_rewards')
      .insert({
        referrer_id: input.referrerId,
        guest_name: input.guestName.trim(),
        trip_date: input.tripDate,
        reward_type: input.terms.rewardType,
        reward_value: input.terms.rewardValue,
        base_amount: input.baseAmount || 0,
        amount: computeReward(input.terms, input.baseAmount),
        notes: input.notes?.trim() || null,
      })
      .select()
      .single();
    if (error) throw new Error(friendlyDbError(error.message));
    return mapRewardRow(data);
  },

  /** Change the amount worked out on, or the reward itself, before it is paid. */
  async updateAmounts(id: string, terms: RewardTerms, baseAmount: number, amountOverride?: number | null): Promise<void> {
    const problems = validateTerms(terms);
    if (problems.length) throw new Error(problems.join(' '));
    if (!isSupabaseConfigured) return;
    const amount = amountOverride != null && amountOverride >= 0 ? amountOverride : computeReward(terms, baseAmount);
    const { data, error } = await supabase
      .from('referral_rewards')
      .update({ reward_type: terms.rewardType, reward_value: terms.rewardValue, base_amount: baseAmount, amount })
      .eq('id', id)
      .neq('status', 'paid')
      .select('id');
    if (error) throw new Error(friendlyDbError(error.message));
    if (!data?.length) throw new Error('This reward is already paid and cannot be changed.');
  },

  async markPaid(id: string, paidOn: string, mode: PayMode, ref?: string): Promise<void> {
    if (!paidOn) throw new Error('Enter the date it was paid.');
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase
      .from('referral_rewards')
      .update({ status: 'paid', paid_on: paidOn, paid_mode: mode, paid_ref: ref?.trim() || null })
      .eq('id', id)
      .eq('status', 'pending')
      .select('id');
    if (error) throw new Error(friendlyDbError(error.message));
    if (!data?.length) throw new Error('This reward is already paid or cancelled.');
  },

  /** Undo a payment recorded by mistake. */
  async markUnpaid(id: string): Promise<void> {
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.from('referral_rewards').update({ status: 'pending', paid_on: null, paid_mode: null, paid_ref: null }).eq('id', id).eq('status', 'paid');
    if (error) throw new Error(friendlyDbError(error.message));
  },

  async cancel(id: string): Promise<void> {
    if (!isSupabaseConfigured) return;
    const { data, error } = await supabase.from('referral_rewards').update({ status: 'cancelled' }).eq('id', id).eq('status', 'pending').select('id');
    if (error) throw new Error(friendlyDbError(error.message));
    if (!data?.length) throw new Error('Only a reward that is not yet paid can be cancelled.');
  },
};
