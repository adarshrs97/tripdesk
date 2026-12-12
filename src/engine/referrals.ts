/**
 * Referrers: people who send us guests but are not travel agents (hotel front office, shop staff, friends).
 * They are rewarded a fixed amount or a percentage once the guest's trip is done.
 */
export type RewardType = 'fixed' | 'percent';

export const REWARD_TYPE_LABELS: Record<RewardType, string> = { fixed: 'Fixed amount', percent: 'Percentage' };

export interface RewardTerms {
  rewardType: RewardType;
  rewardValue: number;
}

export interface Referrer extends RewardTerms {
  id: string;
  name: string;
  organisation?: string | null;
  role?: string | null;
  phone?: string | null;
  altPhone?: string | null;
  email?: string | null;
  city?: string | null;
  /** UPI id or bank details to pay the reward to. */
  payoutDetails?: string | null;
  notes?: string | null;
  isActive: boolean;
}

export type RewardRecordStatus = 'pending' | 'paid' | 'cancelled';
export type PayMode = 'cash' | 'upi' | 'bank';

export interface ReferralReward extends RewardTerms {
  id: string;
  referrerId: string;
  bookingId?: string | null;
  bookingNumber?: string | null;
  guestName?: string | null;
  tripDate?: string | null;
  /** What a percentage is worked out on. */
  baseAmount: number;
  amount: number;
  status: RewardRecordStatus;
  paidOn?: string | null;
  paidMode?: PayMode | null;
  paidRef?: string | null;
  notes?: string | null;
  createdAt?: string;
}

/** What the office sees: waiting for the trip, ready to pay, paid, or dropped. */
export type RewardStage = 'waiting' | 'ready' | 'paid' | 'cancelled';

export const REWARD_STAGE_LABELS: Record<RewardStage, string> = {
  waiting: 'Waiting for trip to finish',
  ready: 'Ready to pay',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** The reward for one booking: the fixed amount, or the percentage of the base amount. */
export function computeReward(terms: RewardTerms, baseAmount: number): number {
  const value = Math.max(0, Number(terms.rewardValue) || 0);
  if (terms.rewardType === 'fixed') return round2(value);
  return round2((Math.max(0, baseAmount || 0) * Math.min(value, 100)) / 100);
}

/** Problems with a referrer's reward terms (empty = fine). */
export function validateTerms(terms: RewardTerms): string[] {
  const v = Number(terms.rewardValue);
  if (!Number.isFinite(v) || v < 0) return ['The reward cannot be negative.'];
  if (terms.rewardType === 'percent' && v > 100) return ['A percentage cannot be more than 100.'];
  return [];
}

/** "₹500 fixed" or "5% of the trip amount". */
export function describeTerms(terms: RewardTerms): string {
  if (!terms.rewardValue) return 'No reward set';
  return terms.rewardType === 'fixed' ? `₹${Number(terms.rewardValue).toLocaleString('en-IN')} per booking` : `${terms.rewardValue}% of the trip amount`;
}

/**
 * The amount a percentage is worked out on: the quote before tax, without toll, parking and permit,
 * which are the customer's own expenses at actuals. Falls back to the total when there is no breakdown.
 */
export function rewardBaseFromBreakdown(b?: { subtotal?: number; tollParkingAmount?: number; permitAmount?: number; grandTotal?: number } | null): number {
  if (!b) return 0;
  if (b.subtotal != null && b.subtotal > 0) return Math.max(0, round2(b.subtotal - (b.tollParkingAmount || 0) - (b.permitAmount || 0)));
  return Math.max(0, round2(b.grandTotal || 0));
}

/**
 * Where a reward stands. It is only payable once the trip is done: a booking marked completed
 * (by the driver closing the duty slip, or by the office). A reward added by hand is for a trip already done.
 */
export function rewardStage(r: Pick<ReferralReward, 'status' | 'bookingId'>, bookingStatus?: string | null): RewardStage {
  if (r.status === 'paid') return 'paid';
  if (r.status === 'cancelled' || bookingStatus === 'cancelled') return 'cancelled';
  if (!r.bookingId || bookingStatus === 'completed') return 'ready';
  return 'waiting';
}

export interface RewardTotals {
  waiting: number;
  ready: number;
  paid: number;
  count: number;
  /** Paid plus ready plus waiting: everything this will cost. */
  expense: number;
}

export function summariseRewards(items: Array<{ reward: ReferralReward; stage: RewardStage }>): RewardTotals {
  const t: RewardTotals = { waiting: 0, ready: 0, paid: 0, count: 0, expense: 0 };
  for (const { reward, stage } of items) {
    if (stage === 'cancelled') continue;
    t.count += 1;
    t[stage] += reward.amount;
    t.expense += reward.amount;
  }
  return { waiting: round2(t.waiting), ready: round2(t.ready), paid: round2(t.paid), count: t.count, expense: round2(t.expense) };
}

/** Paid out per month (by the date paid), newest first: the real expense of rewards. */
export function paidByMonth(rewards: ReferralReward[]): Array<{ month: string; amount: number; count: number }> {
  const m = new Map<string, { amount: number; count: number }>();
  for (const r of rewards) {
    if (r.status !== 'paid' || !r.paidOn) continue;
    const k = r.paidOn.slice(0, 7);
    const cur = m.get(k) || { amount: 0, count: 0 };
    m.set(k, { amount: round2(cur.amount + r.amount), count: cur.count + 1 });
  }
  return [...m.entries()].map(([month, v]) => ({ month, ...v })).sort((a, b) => b.month.localeCompare(a.month));
}

/** Search across name, organisation, role, phone, city. */
export function searchReferrers(list: Referrer[], query: string): Referrer[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((r) => {
    const hay = [r.name, r.organisation, r.role, r.city, r.phone, r.altPhone, r.email].map((v) => String(v || '').toLowerCase());
    const digits = (r.phone || '') + (r.altPhone || '');
    return words.every((w) => hay.some((h) => h.includes(w)) || (/^\d{4,}$/.test(w) && digits.replace(/\D/g, '').includes(w)));
  });
}
