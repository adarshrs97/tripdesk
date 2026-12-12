import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Vendor, MastersService, OperatingArea, VENDOR_TYPE_LABELS, VendorType, isServiceVendor } from '../../services/mastersService';
import { useAuth } from '../../context/AuthContext';
import { PhoneListInput } from '../common/PhoneListInput';

/**
 * Add / edit a vendor.
 * Permanent vendors: contact details only (no profit %, rent or maintenance).
 * On-call vendors: the terms agreed for the job, either one rate for the whole job,
 * or a rate plus extras (extra km rate, toll, parking).
 */
interface Props {
  vendor: Partial<Vendor>;
  vendors: Vendor[];
  onClose: () => void;
  onSaved: () => void;
}

const input = 'w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none bg-white';
const label = 'block font-semibold text-ink mb-1';
const numOrNull = (v: string) => (v === '' ? null : Number(v));

export const VendorModal: React.FC<Props> = ({ vendor, vendors, onClose, onSaved }) => {
  const [f, setF] = useState<Partial<Vendor>>({ engagement: 'permanent', vendorType: 'vehicle', isActive: true, ...vendor });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Vendor>) => setF((x) => ({ ...x, ...p }));
  const { currentUser } = useAuth();
  const areas: OperatingArea[] = f.operatingAreas?.length ? f.operatingAreas : [{ country: 'India' }];
  const setArea = (i: number, p: OperatingArea) => set({ operatingAreas: areas.map((a, j) => (j === i ? { ...a, ...p } : a)) });
  const onCall = f.engagement === 'on_call';
  const serviceVendor = isServiceVendor(f.vendorType);
  const plusExtras = f.onCallRateMode === 'rate_plus_extras';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = async () => {
    setError(null);
    if (!f.name?.trim()) return setError('Vendor name is required.');
    if (f.isBlocked && !f.blockReason?.trim()) return setError('Write why this vendor is blocked.');
    const name = f.name.trim().toLowerCase();
    const dup = vendors.find((x) => x.id !== f.id && x.name.trim().toLowerCase() === name);
    if (dup && !window.confirm(`A vendor called "${dup.name}" already exists. Save another one anyway?`)) return;
    setBusy(true);
    try {
      await MastersService.saveVendor({
        ...(f as Vendor),
        name: f.name.trim(),
        onCallRateMode: onCall ? f.onCallRateMode || 'lump_sum' : null,
        // A country on its own (the pre-filled one) is not an area
        operatingAreas: areas.filter((a) => a.city?.trim() || a.state?.trim() || (a.country?.trim() && a.country.trim() !== 'India')),
        ...(f.isBlocked && !vendor.isBlocked ? { blockedBy: currentUser?.name || currentUser?.email || '', blockedAt: new Date().toISOString() } : {}),
      });
      onSaved();
    } catch (e: any) {
      setError(e.message || 'Could not save the vendor.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={f.id ? 'Edit vendor' : 'Add vendor'} className="bg-white rounded-2xl shadow-xl border border-line max-w-lg w-full max-h-[92vh] flex flex-col text-xs">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-line">
          <h3 className="text-base font-bold text-ink">{f.id ? 'Edit vendor' : 'Add vendor'}</h3>
          <button onClick={onClose} aria-label="Close" className="text-ink-faint hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-4 space-y-3">
          <div role="radiogroup" aria-label="Vendor category" className="grid grid-cols-2 gap-2">
            {(
              [
                ['permanent', 'Permanent', 'Regular, long-standing arrangement'],
                ['on_call', 'On call', 'Hired when needed, rate agreed per job'],
              ] as const
            ).map(([val, title, hint]) => (
              <button
                key={val}
                type="button"
                role="radio"
                aria-checked={f.engagement === val}
                onClick={() => set({ engagement: val })}
                className={`text-left p-3 rounded-xl border-2 ${f.engagement === val ? 'border-brand bg-brand/5' : 'border-line bg-white'}`}
              >
                <span className="block font-bold text-ink text-[13px]">{title}</span>
                <span className="block text-ink-soft">{hint}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className={label}>Name *</label>
              <input value={f.name || ''} onChange={(e) => set({ name: e.target.value })} className={input} />
            </div>
            <div>
              <label className={label}>Type</label>
              <select value={f.vendorType || 'vehicle'} onChange={(e) => set({ vendorType: e.target.value as Vendor['vendorType'] })} className={input}>
                <optgroup label="For trips">
                  {(['vehicle', 'hotel', 'activity', 'food', 'guide'] as VendorType[]).map((t) => (
                    <option key={t} value={t}>{VENDOR_TYPE_LABELS[t]}</option>
                  ))}
                </optgroup>
                <optgroup label="For vehicle upkeep and cover">
                  {(['workshop', 'tyres', 'insurance', 'spares'] as VendorType[]).map((t) => (
                    <option key={t} value={t}>{VENDOR_TYPE_LABELS[t]}</option>
                  ))}
                </optgroup>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className={label}>Contact person</label>
              <input value={f.contactPerson || ''} onChange={(e) => set({ contactPerson: e.target.value })} className={input} />
            </div>
            <div>
              <label className={label}>Phone</label>
              <input value={f.phone || ''} inputMode="tel" onChange={(e) => set({ phone: e.target.value })} className={`${input} font-mono`} />
            </div>
            <div>
              <label className={label}>Email</label>
              <input value={f.email || ''} onChange={(e) => set({ email: e.target.value })} className={input} />
            </div>
            <div className="col-span-2">
              <PhoneListInput value={f.extraPhones} onChange={(extraPhones) => set({ extraPhones })} />
            </div>
            <div>
              <label className={label}>Alternate contact person</label>
              <input value={f.altContactPerson || ''} onChange={(e) => set({ altContactPerson: e.target.value })} className={input} />
            </div>
            <div>
              <label className={label}>Alternate person's phone</label>
              <input value={f.altPhone || ''} inputMode="tel" onChange={(e) => set({ altPhone: e.target.value })} className={`${input} font-mono`} />
            </div>
            <div className="col-span-2">
              <label className={label}>Address</label>
              <textarea rows={2} value={f.address || ''} onChange={(e) => set({ address: e.target.value })} className={input} />
            </div>
          </div>

          <fieldset className="border border-line rounded-xl p-4 space-y-2">
            <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Area of operation</legend>
            {areas.map((a, i) => (
              <div key={i} className="flex gap-1.5">
                <input aria-label={`City ${i + 1}`} placeholder="City" value={a.city || ''} onChange={(e) => setArea(i, { city: e.target.value })} className={input} />
                <input aria-label={`State ${i + 1}`} placeholder="State" value={a.state || ''} onChange={(e) => setArea(i, { state: e.target.value })} className={input} />
                <input aria-label={`Country ${i + 1}`} placeholder="Country" value={a.country || ''} onChange={(e) => setArea(i, { country: e.target.value })} className={input} />
                <button type="button" onClick={() => set({ operatingAreas: areas.filter((_, j) => j !== i) })} disabled={areas.length === 1} aria-label={`Remove area ${i + 1}`} className="px-2 border border-line rounded-lg text-ink-faint hover:text-red-700 disabled:opacity-30">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <button type="button" onClick={() => set({ operatingAreas: [...areas, { country: 'India' }] })} className="text-brand font-semibold text-[11px] hover:underline">
              + Add another location
            </button>
          </fieldset>

          <div>
            <label className={label}>Special notes (office only)</label>
            <textarea rows={3} value={f.notes || ''} onChange={(e) => set({ notes: e.target.value })} className={input} placeholder={serviceVendor ? 'e.g. Does AC and electrical work. Credit 30 days. Ask for Suresh.' : 'e.g. Pays by month end. Good for Munnar runs.'} />
          </div>

          {serviceVendor && (
            <p className="rounded-lg bg-brand-tint text-ink px-3 py-2">
              Bills from this vendor are kept together: pick the name when you add a maintenance cost or a vendor bill, then open <b>Bills</b> on the vendor list.
            </p>
          )}

          {onCall && !serviceVendor && (
            <fieldset className="border border-line rounded-xl p-4 space-y-3">
              <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Agreed terms</legend>
              <div role="radiogroup" aria-label="How this vendor is paid" className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 font-semibold">
                  <input type="radio" name="rate-mode" checked={!plusExtras} onChange={() => set({ onCallRateMode: 'lump_sum' })} />
                  One rate for the whole job
                </label>
                <label className="flex items-center gap-2 font-semibold">
                  <input type="radio" name="rate-mode" checked={plusExtras} onChange={() => set({ onCallRateMode: 'rate_plus_extras' })} />
                  Rate + extras
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={label}>{plusExtras ? 'Base rate ₹' : 'Rate for the job ₹'}</label>
                  <input type="number" min={0} value={f.onCallRate ?? ''} onChange={(e) => set({ onCallRate: numOrNull(e.target.value) })} className={`${input} font-mono`} />
                </div>
                <div>
                  <label className={label}>Our margin % (optional)</label>
                  <input type="number" min={0} max={100} step="0.5" value={f.profitPercent ?? ''} onChange={(e) => set({ profitPercent: numOrNull(e.target.value) })} className={`${input} font-mono`} />
                </div>
                {plusExtras && (
                  <>
                    <div>
                      <label className={label}>KM included (optional)</label>
                      <input type="number" min={0} value={f.kmLimit ?? ''} onChange={(e) => set({ kmLimit: numOrNull(e.target.value), noKmLimit: false })} className={`${input} font-mono`} />
                    </div>
                    <div>
                      <label className={label}>Extra km rate ₹</label>
                      <input type="number" min={0} value={f.additionalKmRate ?? ''} onChange={(e) => set({ additionalKmRate: numOrNull(e.target.value) })} className={`${input} font-mono`} />
                    </div>
                    <label className="flex items-center gap-2 font-semibold">
                      <input type="checkbox" checked={Boolean(f.tollExtra)} onChange={(e) => set({ tollExtra: e.target.checked })} /> Toll extra
                    </label>
                    <label className="flex items-center gap-2 font-semibold">
                      <input type="checkbox" checked={Boolean(f.parkingExtra)} onChange={(e) => set({ parkingExtra: e.target.checked })} /> Parking extra
                    </label>
                  </>
                )}
                <div className="col-span-2">
                  <label className={label}>Other terms (optional)</label>
                  <input value={f.otherExtras || ''} onChange={(e) => set({ otherExtras: e.target.value })} className={input} placeholder="e.g. driver bata extra, night halt ₹500" />
                </div>
              </div>
              <p className="text-[11px] text-ink-faint">Every field here is optional, so you can save with whatever was agreed.</p>
            </fieldset>
          )}

          <label className="flex items-center gap-2 font-semibold text-ink">
            <input type="checkbox" checked={f.isActive !== false} onChange={(e) => set({ isActive: e.target.checked })} /> Active
          </label>
          <div className={`rounded-xl border p-3 space-y-2 ${f.isBlocked ? 'border-red-300 bg-red-50' : 'border-line'}`}>
            <label className="flex items-center gap-2 font-semibold text-ink">
              <input type="checkbox" checked={Boolean(f.isBlocked)} onChange={(e) => set({ isBlocked: e.target.checked })} /> Block this vendor (their vehicles and drivers cannot be picked)
            </label>
            {f.isBlocked && (
              <div>
                <label className={label}>Why blocked *</label>
                <textarea rows={2} value={f.blockReason || ''} onChange={(e) => set({ blockReason: e.target.value })} className={input} />
                {f.blockedAt && <p className="text-[11px] text-ink-soft mt-1">Blocked {f.blockedAt.slice(0, 10)}{f.blockedBy ? ` by ${f.blockedBy}` : ''}</p>}
              </div>
            )}
          </div>
          {error && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 px-6 py-3 border-t border-line">
          <button onClick={onClose} className="px-4 py-2 border border-line rounded-lg">
            Cancel
          </button>
          <button onClick={save} disabled={busy || !f.name?.trim()} className="px-4 py-2 bg-brand text-white rounded-lg font-semibold disabled:opacity-50">
            Save vendor
          </button>
        </div>
      </div>
    </div>
  );
};

/** One-line summary of an on-call vendor's agreed terms, for the vendor list. */
export function vendorTermsSummary(v: Vendor): string {
  if (v.engagement !== 'on_call') return '—';
  const rate = v.onCallRate != null ? `₹${v.onCallRate.toLocaleString('en-IN')}` : 'rate not set';
  if (v.onCallRateMode !== 'rate_plus_extras') return `${rate} for the job`;
  const extras = [
    v.additionalKmRate != null ? `₹${v.additionalKmRate}/extra km` : '',
    v.tollExtra ? 'toll' : '',
    v.parkingExtra ? 'parking' : '',
  ].filter(Boolean);
  return `${rate} + ${extras.length ? extras.join(', ') : 'extras'}`;
}
