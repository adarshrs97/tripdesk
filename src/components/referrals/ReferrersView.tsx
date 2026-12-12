import React, { useEffect, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  PayMode,
  ReferralReward,
  Referrer,
  REWARD_STAGE_LABELS,
  REWARD_TYPE_LABELS,
  RewardStage,
  RewardTerms,
  computeReward,
  describeTerms,
  paidByMonth,
  rewardStage,
  searchReferrers,
  summariseRewards,
} from '../../engine/referrals';
import { ReferralService, findSamePhone } from '../../services/referralService';
import { DispatchService } from '../../services/dispatchService';
import { MoneyInput } from '../common/MoneyInput';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const input = 'w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none bg-white';
const label = 'block font-semibold text-ink mb-1';
const today = () => new Date().toLocaleDateString('en-CA');

const STAGE_STYLE: Record<RewardStage, string> = {
  waiting: 'bg-amber-100 text-amber-800',
  ready: 'bg-emerald-100 text-emerald-800',
  paid: 'bg-slate-200 text-slate-700',
  cancelled: 'bg-red-100 text-red-700',
};

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }> = ({ title, onClose, children, footer }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="bg-white rounded-2xl shadow-xl border border-line max-w-lg w-full max-h-[92vh] flex flex-col text-xs">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-line">
          <h3 className="text-base font-bold text-ink">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="text-ink-faint hover:text-ink"><X className="w-5 h-5" /></button>
        </div>
        <div className="overflow-y-auto px-6 py-4 space-y-3">{children}</div>
        <div className="flex justify-end gap-2 px-6 py-3 border-t border-line">{footer}</div>
      </div>
    </div>
  );
};

/** The reward terms: fixed ₹ or a percentage. */
const TermsFields: React.FC<{ terms: RewardTerms; onChange: (t: RewardTerms) => void }> = ({ terms, onChange }) => (
  <div className="grid grid-cols-2 gap-3">
    <div>
      <label className={label}>Reward is</label>
      <select aria-label="Reward type" value={terms.rewardType} onChange={(e) => onChange({ ...terms, rewardType: e.target.value as RewardTerms['rewardType'] })} className={input}>
        {(Object.keys(REWARD_TYPE_LABELS) as RewardTerms['rewardType'][]).map((t) => <option key={t} value={t}>{REWARD_TYPE_LABELS[t]}</option>)}
      </select>
    </div>
    <div>
      <label className={label}>{terms.rewardType === 'fixed' ? 'Amount ₹' : 'Percentage %'}</label>
      <input aria-label="Reward value" type="number" min={0} max={terms.rewardType === 'percent' ? 100 : undefined} step="0.5" value={terms.rewardValue} onChange={(e) => onChange({ ...terms, rewardValue: Number(e.target.value) })} className={`${input} font-mono`} />
    </div>
  </div>
);

const ReferrerModal: React.FC<{ referrer: Partial<Referrer>; all: Referrer[]; onClose: () => void; onSaved: () => void }> = ({ referrer, all, onClose, onSaved }) => {
  const [f, setF] = useState<Partial<Referrer>>({ rewardType: 'fixed', rewardValue: 0, isActive: true, ...referrer });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Referrer>) => setF((x) => ({ ...x, ...p }));
  const save = async () => {
    setErr(null);
    const dup = findSamePhone(all, f.phone, f.id);
    if (dup && !window.confirm(`${dup.name} already has this phone number. Save another referrer anyway?`)) return;
    setBusy(true);
    try {
      await ReferralService.saveReferrer(f as Referrer);
      onSaved();
    } catch (e: any) {
      setErr(e.message || 'Could not save.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={f.id ? 'Edit referrer' : 'Add referrer'}
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose} className="px-4 py-2 border border-line rounded-lg">Cancel</button>
          <button onClick={save} disabled={busy || !f.name?.trim()} className="px-4 py-2 bg-brand text-white rounded-lg font-semibold disabled:opacity-50">Save referrer</button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2"><label className={label}>Name *</label><input value={f.name || ''} onChange={(e) => set({ name: e.target.value })} className={input} /></div>
        <div><label className={label}>Hotel / shop / company</label><input value={f.organisation || ''} onChange={(e) => set({ organisation: e.target.value })} className={input} placeholder="e.g. Hotel Sea Pearl" /></div>
        <div><label className={label}>Role</label><input value={f.role || ''} onChange={(e) => set({ role: e.target.value })} className={input} placeholder="e.g. Front office" /></div>
        <div><label className={label}>Phone</label><input value={f.phone || ''} inputMode="tel" onChange={(e) => set({ phone: e.target.value })} className={`${input} font-mono`} /></div>
        <div><label className={label}>Alternate phone</label><input value={f.altPhone || ''} inputMode="tel" onChange={(e) => set({ altPhone: e.target.value })} className={`${input} font-mono`} /></div>
        <div><label className={label}>Email</label><input value={f.email || ''} onChange={(e) => set({ email: e.target.value })} className={input} /></div>
        <div><label className={label}>City</label><input value={f.city || ''} onChange={(e) => set({ city: e.target.value })} className={input} /></div>
      </div>
      <fieldset className="border border-line rounded-xl p-3 space-y-2">
        <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Usual reward</legend>
        <TermsFields terms={{ rewardType: f.rewardType || 'fixed', rewardValue: f.rewardValue || 0 }} onChange={(t) => set(t)} />
        <p className="text-[11px] text-ink-faint">Paid once the guest&rsquo;s trip is done. A percentage is worked out on the trip amount before tax, without toll and parking. You can change it for one guest.</p>
      </fieldset>
      <div><label className={label}>Pay reward to (UPI / bank)</label><input value={f.payoutDetails || ''} onChange={(e) => set({ payoutDetails: e.target.value })} className={input} placeholder="e.g. UPI name@bank" /></div>
      <div><label className={label}>Notes (office only)</label><textarea rows={2} value={f.notes || ''} onChange={(e) => set({ notes: e.target.value })} className={input} /></div>
      <label className="flex items-center gap-2 font-semibold text-ink"><input type="checkbox" checked={f.isActive !== false} onChange={(e) => set({ isActive: e.target.checked })} /> Active</label>
      {err && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{err}</p>}
    </Modal>
  );
};

type RewardRow = { reward: ReferralReward; stage: RewardStage; referrer?: Referrer };

const PayModal: React.FC<{ row: RewardRow; onClose: () => void; onDone: () => void }> = ({ row, onClose, onDone }) => {
  const [date, setDate] = useState(today());
  const [mode, setMode] = useState<PayMode>('upi');
  const [ref, setRef] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const pay = async () => {
    try {
      await ReferralService.markPaid(row.reward.id, date, mode, ref);
      onDone();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  return (
    <Modal title="Record reward paid" onClose={onClose} footer={<><button onClick={onClose} className="px-4 py-2 border border-line rounded-lg">Cancel</button><button onClick={pay} className="px-4 py-2 bg-brand text-white rounded-lg font-semibold">Mark paid</button></>}>
      <p>Pay <b>{row.referrer?.name}</b> <b className="font-mono">{inr(row.reward.amount)}</b>{row.reward.guestName ? ` for ${row.reward.guestName}` : ''}.</p>
      {row.referrer?.payoutDetails && <p className="text-ink-soft">Pay to: {row.referrer.payoutDetails}</p>}
      <div className="grid grid-cols-2 gap-3">
        <div><label className={label}>Paid on</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} /></div>
        <div><label className={label}>How</label><select value={mode} onChange={(e) => setMode(e.target.value as PayMode)} className={input}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank transfer</option></select></div>
        <div className="col-span-2"><label className={label}>Reference (optional)</label><input value={ref} onChange={(e) => setRef(e.target.value)} className={input} /></div>
      </div>
      {err && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{err}</p>}
    </Modal>
  );
};

const EditRewardModal: React.FC<{ row: RewardRow; onClose: () => void; onDone: () => void }> = ({ row, onClose, onDone }) => {
  const [terms, setTerms] = useState<RewardTerms>({ rewardType: row.reward.rewardType, rewardValue: row.reward.rewardValue });
  const [base, setBase] = useState<number | null>(row.reward.baseAmount);
  const [fixedAmount, setFixedAmount] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const worked = computeReward(terms, base || 0);
  const save = async () => {
    try {
      await ReferralService.updateAmounts(row.reward.id, terms, base || 0, fixedAmount);
      onDone();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  return (
    <Modal title="Change reward" onClose={onClose} footer={<><button onClick={onClose} className="px-4 py-2 border border-line rounded-lg">Cancel</button><button onClick={save} className="px-4 py-2 bg-brand text-white rounded-lg font-semibold">Save</button></>}>
      <TermsFields terms={terms} onChange={setTerms} />
      {terms.rewardType === 'percent' && (
        <div><label className={label}>Trip amount it is worked out on ₹</label><MoneyInput aria-label="Trip amount" value={base} onChange={setBase} className={`${input} font-mono`} /></div>
      )}
      <p>Reward: <b className="font-mono">{inr(fixedAmount ?? worked)}</b></p>
      <div><label className={label}>Or set the exact amount ₹ (optional)</label><MoneyInput aria-label="Exact amount" value={fixedAmount} onChange={setFixedAmount} className={`${input} font-mono`} /></div>
      {err && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{err}</p>}
    </Modal>
  );
};

const ManualRewardModal: React.FC<{ referrers: Referrer[]; onClose: () => void; onDone: () => void }> = ({ referrers, onClose, onDone }) => {
  const [referrerId, setReferrerId] = useState('');
  const chosen = referrers.find((r) => r.id === referrerId);
  const [guest, setGuest] = useState('');
  const [date, setDate] = useState(today());
  const [base, setBase] = useState<number | null>(null);
  const [terms, setTerms] = useState<RewardTerms>({ rewardType: 'fixed', rewardValue: 0 });
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (chosen) setTerms({ rewardType: chosen.rewardType, rewardValue: chosen.rewardValue }); }, [referrerId]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    if (!referrerId) return setErr('Pick the referrer.');
    try {
      await ReferralService.addManual({ referrerId, guestName: guest, tripDate: date, baseAmount: base || 0, terms });
      onDone();
    } catch (e: any) {
      setErr(e.message);
    }
  };
  return (
    <Modal title="Add a reward by hand" onClose={onClose} footer={<><button onClick={onClose} className="px-4 py-2 border border-line rounded-lg">Cancel</button><button onClick={save} className="px-4 py-2 bg-brand text-white rounded-lg font-semibold">Add reward</button></>}>
      <p className="text-ink-soft">For a guest whose trip is already done and is not a booking here (for example a loose daily trip).</p>
      <div><label className={label}>Referrer *</label><select aria-label="Referrer" value={referrerId} onChange={(e) => setReferrerId(e.target.value)} className={input}><option value="">Pick…</option>{referrers.filter((r) => r.isActive).map((r) => <option key={r.id} value={r.id}>{r.name}{r.organisation ? ` · ${r.organisation}` : ''}</option>)}</select></div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className={label}>Guest name *</label><input aria-label="Guest name" value={guest} onChange={(e) => setGuest(e.target.value)} className={input} /></div>
        <div><label className={label}>Trip date *</label><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} /></div>
      </div>
      <TermsFields terms={terms} onChange={setTerms} />
      {terms.rewardType === 'percent' && <div><label className={label}>Trip amount ₹</label><MoneyInput aria-label="Trip amount" value={base} onChange={setBase} className={`${input} font-mono`} /></div>}
      <p>Reward: <b className="font-mono">{inr(computeReward(terms, base || 0))}</b></p>
      {err && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{err}</p>}
    </Modal>
  );
};

export const ReferrersView: React.FC = () => {
  const [referrers, setReferrers] = useState<Referrer[]>([]);
  const [rewards, setRewards] = useState<ReferralReward[]>([]);
  const [bookingStatus, setBookingStatus] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'rewards' | 'referrers'>('rewards');
  const [stageFilter, setStageFilter] = useState<'all' | RewardStage>('all');
  const [search, setSearch] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Referrer> | null>(null);
  const [paying, setPaying] = useState<RewardRow | null>(null);
  const [editing, setEditing] = useState<RewardRow | null>(null);
  const [addingManual, setAddingManual] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [r, w, b] = await Promise.all([ReferralService.listReferrers(), ReferralService.listRewards(), DispatchService.getBookings().catch(() => [])]);
      setReferrers(r);
      setRewards(w);
      setBookingStatus(Object.fromEntries(b.map((x) => [x.id, x.status])));
      setLoadError(null);
    } catch (e: any) {
      setLoadError(e.message || 'Could not load referrers.');
    }
  };
  useEffect(() => { void load(); }, []);

  const rows: RewardRow[] = useMemo(
    () => rewards.map((reward) => ({ reward, referrer: referrers.find((r) => r.id === reward.referrerId), stage: rewardStage(reward, reward.bookingId ? bookingStatus[reward.bookingId] : undefined) })),
    [rewards, referrers, bookingStatus]
  );
  const totals = summariseRewards(rows);
  const thisMonth = today().slice(0, 7);
  const paidThisMonth = rewards.filter((r) => r.status === 'paid' && r.paidOn?.startsWith(thisMonth)).reduce((s, r) => s + r.amount, 0);
  const months = paidByMonth(rewards);

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shownRows = rows.filter((r) => {
    if (stageFilter === 'all' ? r.stage === 'cancelled' : r.stage !== stageFilter) return false;
    const hay = [r.referrer?.name, r.referrer?.organisation, r.reward.guestName, r.reward.bookingNumber].map((v) => String(v || '').toLowerCase());
    return words.every((w) => hay.some((h) => h.includes(w)));
  });
  const shownReferrers = searchReferrers(referrers, search);

  const act = async (fn: () => Promise<void>) => {
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (e: any) {
      setActionError(e.message || 'That did not work.');
    }
  };

  const tile = (title: string, value: number, hint: string, tone = '') => (
    <div className="p-4 rounded-xl border border-line bg-white">
      <div className="text-ink-soft font-semibold">{title}</div>
      <div className={`text-xl font-bold font-mono ${tone}`}>{inr(value)}</div>
      <div className="text-[11px] text-ink-faint">{hint}</div>
    </div>
  );

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink">Referrers &amp; rewards</h2>
          <p className="text-ink-soft max-w-2xl">People who send us guests but are not travel agents, such as hotel front office staff. Each gets a fixed amount or a percentage once the guest&rsquo;s trip is done.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setAddingManual(true)} disabled={referrers.length === 0} className="px-3 py-2 border border-line rounded-lg font-semibold hover:border-brand disabled:opacity-50">Add reward by hand</button>
          <button onClick={() => setForm({ rewardType: 'fixed', rewardValue: 0, isActive: true })} className="px-3 py-2 bg-brand text-white rounded-lg font-semibold flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add referrer</button>
        </div>
      </div>

      {loadError && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{loadError}</p>}
      {actionError && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{actionError}</p>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tile('Ready to pay', totals.ready, 'Trip done, not yet paid', 'text-emerald-700')}
        {tile('Waiting for trips', totals.waiting, 'Booked, trip not finished yet', 'text-amber-700')}
        {tile('Paid this month', paidThisMonth, 'By the date paid')}
        {tile('Total reward expense', totals.expense, `${totals.count} ${totals.count === 1 ? 'reward' : 'rewards'}: paid, ready and waiting`)}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-line">
        {([['rewards', `Rewards (${rows.filter((r) => r.stage !== 'cancelled').length})`], ['referrers', `Referrers (${referrers.length})`]] as const).map(([id, text]) => (
          <button key={id} onClick={() => setTab(id)} className={`px-3 py-2 font-semibold border-b-2 -mb-px ${tab === id ? 'border-brand text-brand' : 'border-transparent text-ink-soft'}`}>{text}</button>
        ))}
        <input aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tab === 'rewards' ? 'Search referrer, guest, booking…' : 'Search name, hotel, phone…'} className="ml-auto mb-1 px-3 py-1.5 border border-line rounded-lg w-64" />
      </div>

      {tab === 'rewards' && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'ready', 'waiting', 'paid', 'cancelled'] as const).map((s) => (
              <button key={s} onClick={() => setStageFilter(s)} className={`px-2.5 py-1 rounded-full font-semibold border ${stageFilter === s ? 'bg-brand text-white border-brand' : 'border-line text-ink-soft'}`}>
                {s === 'all' ? 'All' : s === 'cancelled' ? 'Cancelled' : REWARD_STAGE_LABELS[s]}
              </button>
            ))}
          </div>
          <div className="bg-white border border-line rounded-xl overflow-x-auto">
            <table className="w-full">
              <thead className="bg-paper text-ink-soft"><tr>
                <th className="px-3 py-2 text-left">Referrer</th><th className="px-3 py-2 text-left">Guest / booking</th><th className="px-3 py-2 text-left">Trip date</th><th className="px-3 py-2 text-left">Reward</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2 text-left">Status</th><th className="px-3 py-2" />
              </tr></thead>
              <tbody className="divide-y divide-line">
                {shownRows.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-ink-soft">{rows.length === 0 ? 'No rewards yet. Pick “Referred by” on an enquiry or quote, and the reward appears here when the booking is made.' : 'Nothing in this list.'}</td></tr>}
                {shownRows.map((r) => (
                  <tr key={r.reward.id}>
                    <td className="px-3 py-2 font-semibold text-ink">{r.referrer?.name || '—'}{r.referrer?.organisation && <div className="font-normal text-ink-soft">{r.referrer.organisation}</div>}</td>
                    <td className="px-3 py-2">{r.reward.guestName || '—'}{r.reward.bookingNumber && <div className="font-mono text-ink-faint">{r.reward.bookingNumber}</div>}</td>
                    <td className="px-3 py-2 font-mono">{r.reward.tripDate || '—'}</td>
                    <td className="px-3 py-2">{describeTerms(r.reward)}{r.reward.rewardType === 'percent' && (r.reward.baseAmount > 0 ? <div className="text-ink-faint">of {inr(r.reward.baseAmount)}</div> : <div className="text-amber-700 font-semibold">Trip amount not known: press Change</div>)}</td>
                    <td className="px-3 py-2 text-right font-mono font-bold">{inr(r.reward.amount)}</td>
                    <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${STAGE_STYLE[r.stage]}`}>{REWARD_STAGE_LABELS[r.stage]}</span>{r.reward.paidOn && <div className="text-ink-faint mt-0.5">{r.reward.paidOn} · {r.reward.paidMode}{r.reward.paidRef ? ` · ${r.reward.paidRef}` : ''}</div>}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-right space-x-1.5">
                      {r.stage === 'ready' && <button onClick={() => setPaying(r)} className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold">Mark paid</button>}
                      {(r.stage === 'ready' || r.stage === 'waiting') && <button onClick={() => setEditing(r)} className="px-2.5 py-1 rounded border border-line font-semibold hover:border-brand">Change</button>}
                      {(r.stage === 'ready' || r.stage === 'waiting') && <button onClick={() => window.confirm('Cancel this reward? It will not be paid.') && act(() => ReferralService.cancel(r.reward.id))} className="px-2.5 py-1 rounded border border-line text-ink-soft hover:text-red-700">Cancel</button>}
                      {r.stage === 'paid' && <button onClick={() => window.confirm('Undo this payment? It goes back to Ready to pay.') && act(() => ReferralService.markUnpaid(r.reward.id))} className="px-2.5 py-1 rounded border border-line text-ink-soft hover:text-red-700">Undo paid</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {months.length > 0 && (
            <div className="bg-white border border-line rounded-xl p-4 max-w-md">
              <h3 className="font-bold text-ink mb-2">Rewards paid, by month</h3>
              <table className="w-full"><tbody className="divide-y divide-line">
                {months.map((m) => <tr key={m.month}><td className="py-1 font-mono">{m.month}</td><td className="text-ink-soft">{m.count} paid</td><td className="text-right font-mono font-bold">{inr(m.amount)}</td></tr>)}
              </tbody></table>
            </div>
          )}
        </>
      )}

      {tab === 'referrers' && (
        <div className="bg-white border border-line rounded-xl overflow-x-auto">
          <table className="w-full">
            <thead className="bg-paper text-ink-soft"><tr>
              <th className="px-3 py-2 text-left">Name</th><th className="px-3 py-2 text-left">Hotel / company</th><th className="px-3 py-2 text-left">Phone</th><th className="px-3 py-2 text-left">Usual reward</th><th className="px-3 py-2 text-right">To pay</th><th className="px-3 py-2 text-right">Paid so far</th>
            </tr></thead>
            <tbody className="divide-y divide-line">
              {shownReferrers.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-ink-soft">{referrers.length === 0 ? 'No referrers yet. Press “Add referrer”.' : 'No match.'}</td></tr>}
              {shownReferrers.map((p) => {
                const mine = rows.filter((r) => r.reward.referrerId === p.id);
                const sum = summariseRewards(mine);
                return (
                  <tr key={p.id} className="hover:bg-paper/50 cursor-pointer" onClick={() => setForm(p)}>
                    <td className="px-3 py-2 font-semibold text-ink">{p.name}{!p.isActive && <span className="ml-1 text-[10px] text-ink-faint">(inactive)</span>}{p.role && <div className="font-normal text-ink-soft">{p.role}</div>}</td>
                    <td className="px-3 py-2">{p.organisation || '—'}{p.city && <div className="text-ink-faint">{p.city}</div>}</td>
                    <td className="px-3 py-2 font-mono">{p.phone || '—'}{p.altPhone && <div className="text-ink-faint">{p.altPhone}</div>}</td>
                    <td className="px-3 py-2">{describeTerms(p)}</td>
                    <td className="px-3 py-2 text-right font-mono">{inr(sum.ready + sum.waiting)}</td>
                    <td className="px-3 py-2 text-right font-mono">{inr(sum.paid)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {form && <ReferrerModal referrer={form} all={referrers} onClose={() => setForm(null)} onSaved={() => { setForm(null); void load(); }} />}
      {paying && <PayModal row={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); void load(); }} />}
      {editing && <EditRewardModal row={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void load(); }} />}
      {addingManual && <ManualRewardModal referrers={referrers} onClose={() => setAddingManual(false)} onDone={() => { setAddingManual(false); void load(); }} />}
    </div>
  );
};
