import React, { useEffect, useState } from 'react';
import { Referrer, RewardTerms, describeTerms, validateTerms } from '../../engine/referrals';
import { ReferralService } from '../../services/referralService';

export interface ReferralValue {
  referrerId?: string;
  referrerName?: string;
  /** Set only when this guest's reward differs from the referrer's usual terms. */
  referralTerms?: RewardTerms;
}

const input = 'w-full px-3 py-2 border border-line rounded-lg text-sm bg-white';

/**
 * "Referred by": someone who is not an agent (hotel front office, shop staff, a friend) who sent this guest.
 * They are rewarded when the trip is done, on the referrer's usual terms unless changed here.
 */
export const ReferrerPicker: React.FC<{ value: ReferralValue; onChange: (v: ReferralValue) => void; className?: string }> = ({ value, onChange, className }) => {
  const [list, setList] = useState<Referrer[]>([]);
  const [custom, setCustom] = useState(Boolean(value.referralTerms));

  useEffect(() => {
    ReferralService.listReferrers().then(setList).catch(() => setList([]));
  }, []);
  useEffect(() => setCustom(Boolean(value.referralTerms)), [value.referrerId, value.referralTerms]);

  const chosen = list.find((r) => r.id === value.referrerId);
  const terms: RewardTerms | undefined = value.referralTerms || (chosen && { rewardType: chosen.rewardType, rewardValue: chosen.rewardValue });
  const problems = value.referralTerms ? validateTerms(value.referralTerms) : [];

  const pick = (id: string) => {
    const r = list.find((x) => x.id === id);
    onChange(r ? { referrerId: r.id, referrerName: r.name } : {});
  };

  return (
    <div className={className}>
      <label className="block font-semibold text-ink mb-1">Referred by (not an agent)</label>
      <select aria-label="Referred by" value={value.referrerId || ''} onChange={(e) => pick(e.target.value)} className={input}>
        <option value="">No referrer</option>
        {list
          .filter((r) => r.isActive || r.id === value.referrerId)
          .map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
              {r.organisation ? ` · ${r.organisation}` : ''}
            </option>
          ))}
      </select>
      {list.length === 0 && <p className="text-[11px] text-ink-faint mt-1">No referrers saved yet. Add them under Customers → Referrers.</p>}
      {value.referrerId && terms && (
        <div className="mt-1 text-[11px] text-ink-muted">
          Reward when the trip is done: <span className="font-semibold text-ink">{describeTerms(terms)}</span>
          {!custom && (
            <button type="button" onClick={() => { setCustom(true); onChange({ ...value, referralTerms: { ...terms } }); }} className="ml-2 underline text-brand-dark">
              Different for this guest
            </button>
          )}
          {custom && (
            <div className="mt-1 flex items-center gap-2">
              <select
                aria-label="Reward type for this guest"
                value={value.referralTerms?.rewardType || 'fixed'}
                onChange={(e) => onChange({ ...value, referralTerms: { rewardValue: value.referralTerms?.rewardValue || 0, rewardType: e.target.value as RewardTerms['rewardType'] } })}
                className="px-2 py-1 border border-line rounded text-xs bg-white"
              >
                <option value="fixed">Fixed ₹</option>
                <option value="percent">Percent %</option>
              </select>
              <input
                aria-label="Reward amount for this guest"
                type="number"
                min={0}
                value={value.referralTerms?.rewardValue ?? ''}
                onChange={(e) => onChange({ ...value, referralTerms: { rewardType: value.referralTerms?.rewardType || 'fixed', rewardValue: Number(e.target.value) } })}
                className="w-24 px-2 py-1 border border-line rounded text-xs"
              />
              <button type="button" onClick={() => { setCustom(false); onChange({ referrerId: value.referrerId, referrerName: value.referrerName }); }} className="underline text-brand-dark">
                Use usual terms
              </button>
            </div>
          )}
          {problems.length > 0 && <div className="text-red-600 mt-0.5">{problems[0]}</div>}
        </div>
      )}
    </div>
  );
};
