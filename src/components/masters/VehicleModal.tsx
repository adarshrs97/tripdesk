import React, { useState } from 'react';
import { VehiclePhotos } from './VehiclePhotos';
import { X } from 'lucide-react';
import { Vehicle, Vendor, MastersService, VEHICLE_FEATURE_OPTIONS, findVehicleDuplicate } from '../../services/mastersService';

/** Add / edit a vehicle: master details, ownership (owned / hired / attached) and document expiries (4.2). */
interface Props {
  vehicle?: Vehicle | null;
  vendors: Vendor[];
  onClose: () => void;
  onSaved: (v: Vehicle) => void;
}

const input = 'w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none bg-white';
const label = 'block font-semibold text-ink mb-1';

export const VehicleModal: React.FC<Props> = ({ vehicle, vendors, onClose, onSaved }) => {
  const [f, setF] = useState<Partial<Vehicle>>(
    vehicle
      ? { ...vehicle }
      : { displayRegNo: '', makeModel: '', vehicleType: 'sedan', fuelType: 'diesel', seats: 5, ownership: 'owned', engagement: 'permanent', currentOdometer: 0, kmGapThreshold: 15, serviceIntervalKm: 10000, isActive: true }
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vendorQuery, setVendorQuery] = useState('');
  const onCall = f.engagement === 'on_call';
  const set = (p: Partial<Vehicle>) => setF((x) => ({ ...x, ...p }));

  const save = async () => {
    setError(null);
    if (!f.displayRegNo?.trim()) return setError('Registration number is required.');
    if (!/^[A-Z]{2}[-\s]?\d{1,2}[-\s]?[A-Z]{0,3}[-\s]?\d{1,4}$/i.test(f.displayRegNo.trim())) return setError('Registration number looks wrong (e.g. KL-01-CP-3284).');
    if (f.ownership !== 'owned' && !f.vendorId) return setError('Pick the vendor for a hired / attached vehicle.');
    setBusy(true);
    try {
      const dup = findVehicleDuplicate(await MastersService.getVehicles(), f.displayRegNo, f.id);
      if (dup) {
        setError(`${dup.displayRegNo} is already in the fleet${dup.isActive ? '' : ' (inactive)'} — edit that vehicle instead of adding it again.`);
        return;
      }
      const saved = await MastersService.saveVehicle({ ...(f as Vehicle), displayRegNo: f.displayRegNo.trim().toUpperCase() });
      onSaved(saved);
    } catch (e: any) {
      setError(/duplicate|unique/i.test(e.message) ? 'A vehicle with this registration number already exists.' : e.message);
    } finally {
      setBusy(false);
    }
  };

  const dateField = (lbl: string, key: keyof Vehicle) => (
    <div>
      <label className={label}>{lbl}</label>
      <input type="date" value={(f[key] as string) || ''} onChange={(e) => set({ [key]: e.target.value || null } as any)} className={`${input} font-mono`} />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-line max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-ink">{vehicle ? `Vehicle ${vehicle.displayRegNo}` : 'Add vehicle'}</h3>
          <button onClick={onClose} aria-label="Close" className="text-ink-faint hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div role="radiogroup" aria-label="Vehicle category" className="grid grid-cols-2 gap-2">
          {(
            [
              ['permanent', 'Permanent', 'Our own / long-term vehicle'],
              ['on_call', 'On call', 'Hired when needed. No EMI or maintenance details'],
            ] as const
          ).map(([val, title, hint]) => (
            <button
              key={val}
              type="button"
              role="radio"
              aria-checked={(f.engagement || 'permanent') === val}
              onClick={() => set({ engagement: val, ...(val === 'on_call' && f.ownership === 'owned' ? { ownership: 'hired' } : {}) })}
              className={`text-left p-3 rounded-xl border-2 ${(f.engagement || 'permanent') === val ? 'border-brand bg-brand/5' : 'border-line bg-white'}`}
            >
              <span className="block font-bold text-ink text-[13px]">{title}</span>
              <span className="block text-ink-soft">{hint}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="col-span-2">
            <label className={label}>Registration no. *</label>
            <input value={f.displayRegNo || ''} onChange={(e) => set({ displayRegNo: e.target.value })} className={`${input} font-mono uppercase`} placeholder="KL-01-CP-3284" />
          </div>
          <div className="col-span-2">
            <label className={label}>Make / model</label>
            <input value={f.makeModel || ''} onChange={(e) => set({ makeModel: e.target.value })} className={input} placeholder="e.g. 7 seat AC car, Dzire" />
          </div>
          <div>
            <label className={label}>Type</label>
            <select value={f.vehicleType} onChange={(e) => set({ vehicleType: e.target.value as Vehicle['vehicleType'] })} className={input}>
              <option value="sedan">Sedan</option>
              <option value="ertiga">Ertiga / MUV</option>
              <option value="innova">Innova</option>
              <option value="tempo_traveller">Tempo Traveller</option>
              <option value="luxury">Luxury</option>
            </select>
          </div>
          <div>
            <label className={label}>Seats</label>
            <input type="number" min={1} value={f.seats ?? ''} onChange={(e) => set({ seats: Number(e.target.value) })} className={`${input} font-mono`} />
          </div>
          <div>
            <label className={label}>Fuel</label>
            <select value={f.fuelType} onChange={(e) => set({ fuelType: e.target.value as Vehicle['fuelType'] })} className={input}>
              <option value="diesel">Diesel</option>
              <option value="petrol">Petrol</option>
              <option value="cng">CNG</option>
              <option value="cng_petrol">CNG + Petrol</option>
              <option value="electric">Electric</option>
            </select>
          </div>
          <div>
            <label className={label}>Ownership</label>
            <select value={f.ownership} onChange={(e) => set({ ownership: e.target.value as Vehicle['ownership'] })} className={input}>
              <option value="owned">Owned</option>
              <option value="hired">Hired (outsourced)</option>
              <option value="attached">Attached</option>
            </select>
          </div>
          {f.ownership !== 'owned' && (
            <div className="col-span-2">
              <label className={label}>Vendor *</label>
              <input
                type="search"
                value={vendorQuery}
                onChange={(e) => setVendorQuery(e.target.value)}
                placeholder="Search vendor by name or phone…"
                aria-label="Search vendor"
                className={`${input} mb-1.5`}
              />
              <select value={f.vendorId || ''} onChange={(e) => set({ vendorId: e.target.value })} className={input}>
                <option value="">— pick vendor —</option>
                {vendors
                  .filter((v) => v.vendorType === 'vehicle' && (!v.isBlocked || v.id === f.vendorId))
                  .filter((v) => {
                    const q = vendorQuery.trim().toLowerCase();
                    if (!q || v.id === f.vendorId) return true;
                    const digits = q.replace(/[^0-9]/g, '');
                    const phones = [v.phone, v.altPhone, ...(v.extraPhones || [])].map((p) => (p || '').replace(/[^0-9]/g, ''));
                    return v.name.toLowerCase().includes(q) || (v.contactPerson || '').toLowerCase().includes(q) || (digits.length >= 3 && phones.some((p) => p.includes(digits)));
                  })
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                      {v.engagement === 'on_call' ? ' (on call)' : ''}
                      {v.phone ? ` · ${v.phone}` : ''}
                    </option>
                  ))}
              </select>
            </div>
          )}
          <div>
            <label className={label}>Current odometer</label>
            <input type="number" min={0} value={f.currentOdometer ?? 0} onChange={(e) => set({ currentOdometer: Number(e.target.value) })} className={`${input} font-mono`} />
          </div>
          <div>
            <label className={label}>KM gap warning</label>
            <input type="number" min={1} value={f.kmGapThreshold ?? 15} onChange={(e) => set({ kmGapThreshold: Number(e.target.value) })} className={`${input} font-mono`} />
            <p className="text-[10px] text-gray-500 mt-0.5">The ledger flags a day whose opening km is more than this far from the previous day's closing km.</p>
          </div>
          <div className="col-span-2">
            <label className={label}>Features / sub-category</label>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set([...VEHICLE_FEATURE_OPTIONS, ...(f.features || [])])).map((opt) => {
                const on = (f.features || []).includes(opt);
                return (
                  <button
                    type="button"
                    key={opt}
                    aria-pressed={on}
                    onClick={() => {
                      let next = on ? (f.features || []).filter((x) => x !== opt) : [...(f.features || []), opt];
                      if (!on && opt === 'AC') next = next.filter((x) => x !== 'Non-AC');
                      if (!on && opt === 'Non-AC') next = next.filter((x) => x !== 'AC');
                      set({ features: next });
                    }}
                    className={`px-2 py-1 rounded-full border text-[11px] ${on ? 'bg-brand text-white border-brand' : 'bg-white border-gray-300 text-gray-700'}`}
                  >
                    {opt}
                  </button>
                );
              })}
              <input
                placeholder="Add other…"
                className="px-2 py-1 border border-gray-300 rounded-full text-[11px] w-28"
                onKeyDown={(e) => {
                  const val = (e.target as HTMLInputElement).value.trim();
                  if (e.key === 'Enter' && val) {
                    e.preventDefault();
                    if (!(f.features || []).includes(val)) set({ features: [...(f.features || []), val] });
                    (e.target as HTMLInputElement).value = '';
                  }
                }}
              />
            </div>
          </div>
          {!onCall && (
            <div>
              <label className={label}>Service every (km)</label>
              <input type="number" min={0} value={f.serviceIntervalKm ?? 10000} onChange={(e) => set({ serviceIntervalKm: Number(e.target.value) })} className={`${input} font-mono`} />
            </div>
          )}
        </div>

        <fieldset className="border border-line rounded-xl p-4">
          <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Document expiry dates</legend>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {dateField('RC', 'rcExpiry')}
            {dateField('Insurance', 'insuranceExpiry')}
            {dateField('Pollution', 'pollutionExpiry')}
            {dateField('Permit', 'permitExpiry')}
            {dateField('Fitness', 'fitnessExpiry')}
            {dateField('GPS', 'gpsExpiry')}
            {dateField('Speed governor', 'speedGovernorExpiry')}
          </div>
        </fieldset>

        {!onCall && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={label}>Monthly EMI ₹</label>
            <input type="number" min={0} value={f.monthlyEmiAmount ?? ''} onChange={(e) => set({ monthlyEmiAmount: e.target.value ? Number(e.target.value) : null })} className={`${input} font-mono`} />
          </div>
          <div>
            <label className={label}>EMI due day (1–28)</label>
            <input type="number" min={1} max={28} value={f.emiDueDay ?? ''} onChange={(e) => set({ emiDueDay: e.target.value ? Number(e.target.value) : null })} className={`${input} font-mono`} />
          </div>
        </div>
        )}

        {vehicle?.id ? (
          <VehiclePhotos vehicleId={vehicle.id} regNo={vehicle.displayRegNo} />
        ) : (
          <p className="text-[11px] text-ink-faint">Save the vehicle first, then open it again to add photos.</p>
        )}

        <label className="flex items-center gap-2 font-semibold text-ink">
          <input type="checkbox" checked={f.isActive !== false} onChange={(e) => set({ isActive: e.target.checked })} /> In service
        </label>

        {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">{error}</div>}

        <div className="flex justify-end gap-2 pt-3 border-t border-line">
          <button onClick={onClose} className="px-4 py-2 border border-line rounded-lg">
            Cancel
          </button>
          <button onClick={save} disabled={busy} className="px-4 py-2 bg-brand text-white rounded-lg font-semibold disabled:opacity-50">
            Save vehicle
          </button>
        </div>
      </div>
    </div>
  );
};
