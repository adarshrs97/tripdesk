import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { Driver, Vehicle, Vendor, MastersService, normalisePhone, findDriverDuplicate, driverTripPay } from '../../services/mastersService';
import { useAuth } from '../../context/AuthContext';
import { FlagsService } from '../../services/flagsService';
import { InternalFlag } from '../../engine/flags';
import { EntityFlagBadge } from '../flags/EntityFlagBadge';
import { PhoneListInput } from '../common/PhoneListInput';

/**
 * Add / edit a driver (requirements 4.2a Permanent & Temporary, 4.2b Vendor-supplied).
 *  - Every driver starts "Pending verification" and can only be assigned once documents are cleared.
 *  - Temporary: licence + ID mandatory, police clearance may be "Pending — under review"; validity window auto-expires.
 *  - Vendor-supplied: same documents; a returning driver is matched by phone so documents and flags carry forward.
 */
interface Props {
  driver?: Driver | null;
  vehicles: Vehicle[];
  vendors: Vendor[];
  onClose: () => void;
  onSaved: (d: Driver) => void;
}

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const empty = (): Partial<Driver> => ({
  name: '',
  phone: '',
  altPhone1: '',
  altPhone2: '',
  driverType: 'permanent',
  languages: [],
  licenseClass: 'LMV',
  residentialAddress: '',
  locationOfOperation: '',
  licenseNo: '',
  licenseExpiry: '',
  idProofType: 'Aadhaar',
  idProofNo: '',
  policeClearanceStatus: 'not_provided',
  policeClearanceDate: '',
  verificationStatus: 'pending_verification',
  licenseVerified: false,
  idProofVerified: false,
  validFrom: localToday(),
  validTo: '',
  vendorId: '',
  currentVehicleId: '',
  assignedVehicleId: '',
  monthlySalary: null,
  isActive: true,
});

const input = 'w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none bg-white';
const label = 'block font-semibold text-ink mb-1';

export const DriverOnboardingModal: React.FC<Props> = ({ driver, vehicles, vendors, onClose, onSaved }) => {
  const [form, setForm] = useState<Partial<Driver>>(() => (driver ? { ...driver } : empty()));
  // Phone 2, 3… (the first two stay in the alternate-phone columns that phone matching already uses)
  const [morePhones, setMorePhones] = useState<string[]>(() =>
    [driver?.altPhone1, driver?.altPhone2, ...(driver?.extraPhones || [])].filter((x): x is string => Boolean(x && x.trim()))
  );
  const [languagesText, setLanguagesText] = useState((driver?.languages || []).join(', '));
  const [matched, setMatched] = useState<Driver | null>(null);
  const [matchedFlags, setMatchedFlags] = useState<InternalFlag[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin';
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const set = (patch: Partial<Driver>) => setForm((f) => ({ ...f, ...patch }));

  const type = form.driverType || 'permanent';

  // Vendor-supplied (and any new) driver: match by phone so the record carries forward (4.2b)
  useEffect(() => {
    if (driver || normalisePhone(form.phone).length < 10) {
      setMatched(null);
      return;
    }
    MastersService.findDriverByPhone(form.phone || '').then(async (m) => {
      setMatched(m || null);
      setMatchedFlags(m ? await FlagsService.getFlagsForEntity('driver', m.id) : []);
    });
  }, [form.phone, driver]);

  const useMatched = () => {
    if (!matched) return;
    // Keep verified documents; update the vehicle / vendor they arrived with
    setForm({ ...matched, driverType: form.driverType, vendorId: form.vendorId, currentVehicleId: form.currentVehicleId });
    setLanguagesText((matched.languages || []).join(', '));
    setMorePhones([matched.altPhone1, matched.altPhone2, ...(matched.extraPhones || [])].filter((x): x is string => Boolean(x && x.trim())));
  };
  const typeChanged = Boolean(driver && driver.driverType !== type);

  const today = localToday();
  const licenceExpired = Boolean(form.licenseExpiry && form.licenseExpiry < today);
  const docsCleared =
    Boolean(form.licenseNo) &&
    Boolean(form.licenseVerified) &&
    Boolean(form.idProofNo) &&
    Boolean(form.idProofVerified) &&
    !licenceExpired &&
    (type === 'permanent' ? form.policeClearanceStatus === 'cleared' : form.policeClearanceStatus !== 'not_provided' || type === 'vendor_supplied');

  const handleSave = async (activate: boolean, override?: string) => {
    setError(null);
    if (!form.name?.trim()) return setError('Name is required.');
    if (!form.phone?.trim()) return setError('Phone is required.');
    if (type === 'temporary' && !form.validTo) return setError('Set the validity end date for a temporary driver (days, or the date of the one trip).');
    if (type === 'vendor_supplied' && !form.vendorId) return setError('Pick the vendor this driver belongs to.');
    if (override !== undefined) {
      if (!isAdmin) return setError('Only an administrator can approve a driver without cleared documents.');
      if (override.trim().length < 5) return setError('Write the reason for approving without cleared documents.');
    }
    if (form.payMode === 'percent' && !(Number(form.payPercent) > 0 && Number(form.payPercent) <= 100)) {
      return setError('Enter the driver’s share as a percentage between 1 and 100.');
    }
    // Same phone or licence as another driver: probably the same person added twice
    const dup = findDriverDuplicate(await MastersService.getDrivers(), { id: form.id, phone: form.phone, licenseNo: form.licenseNo });
    if (dup && !(matched && dup.driver.id === matched.id && form.id === matched.id)) {
      if (!window.confirm(`${dup.driver.name} already has this ${dup.matchedOn}. Save as a separate driver anyway?`)) return;
    }
    if (activate && !docsCleared && override === undefined) {
      return setError(
        type === 'permanent'
          ? 'To activate: licence and ID verified, licence not expired, and police clearance cleared.'
          : 'To activate: licence and ID verified and licence not expired. Police clearance may be "Pending — under review".'
      );
    }
    // One vehicle, one regular driver: the driver app and the ledger look the driver up by vehicle
    const vehicleId = type === 'permanent' ? form.assignedVehicleId : form.currentVehicleId;
    if (vehicleId) {
      const others = (await MastersService.getDrivers()).filter(
        (d) => d.id !== form.id && d.isActive && (d.assignedVehicleId === vehicleId || d.currentVehicleId === vehicleId)
      );
      if (others.length > 0) {
        const reg = vehicles.find((v) => v.id === vehicleId)?.displayRegNo || 'This vehicle';
        if (!window.confirm(`${reg} is already given to ${others.map((d) => d.name).join(', ')}. Give it to ${form.name} as well?`)) return;
      }
    }
    let saved: Driver;
    try {
      const phones = morePhones.map((p) => p.trim()).filter(Boolean);
      saved = await MastersService.saveDriver({
      ...(form as Driver),
      name: form.name!.trim(),
      altPhone1: phones[0] || null,
      altPhone2: phones[1] || null,
      extraPhones: phones.slice(2),
      driverType: type,
      languages: languagesText
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean),
      verificationStatus:
        activate || override !== undefined
          ? 'active'
          : form.verificationStatus === 'active' && (docsCleared || Boolean(form.approvalOverrideReason))
          ? 'active'
          : 'pending_verification',
      ...(override !== undefined
        ? { approvalOverrideReason: override.trim(), approvalOverrideBy: currentUser?.name || currentUser?.email || 'admin', approvalOverrideAt: new Date().toISOString() }
        : activate && docsCleared
        ? { approvalOverrideReason: null, approvalOverrideBy: null, approvalOverrideAt: null }
        : {}),
      payMode: form.payMode === 'percent' ? 'percent' : 'fixed',
      licenseExpiry: form.licenseExpiry || null,
      policeClearanceDate: form.policeClearanceDate || null,
      validFrom: type === 'temporary' ? form.validFrom || today : null,
      validTo: type === 'temporary' ? form.validTo || null : null,
      vendorId: type === 'vendor_supplied' ? form.vendorId || null : null,
      assignedVehicleId: type === 'permanent' ? form.assignedVehicleId || null : null,
      currentVehicleId: type === 'permanent' ? form.assignedVehicleId || null : form.currentVehicleId || null,
      monthlySalary: type === 'permanent' ? form.monthlySalary ?? null : null,
      dayRate: type === 'permanent' ? null : form.dayRate ?? null,
    });
    } catch (e: any) {
      return setError(e.message || 'The driver could not be saved.');
    }
    onSaved(saved);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-line max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-ink">{driver ? `Driver — ${driver.name}` : 'Add driver'}</h3>
          <button onClick={onClose} aria-label="Close" className="text-ink-faint hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-1.5" role="radiogroup" aria-label="Driver type">
          {(
            [
              ['permanent', 'Permanent'],
              ['temporary', 'Temporary / substitute'],
              ['vendor_supplied', 'Vendor-supplied'],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={type === v}
              onClick={() => set({ driverType: v })}
              className={`px-3 py-1.5 rounded-lg border font-semibold ${type === v ? 'bg-brand text-white border-brand' : 'border-line bg-white text-ink'}`}
            >
              {l}
            </button>
          ))}
        </div>
        {typeChanged && (
          <div role="status" className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900">
            Changing {driver!.name} from <strong>{driver!.driverType.replace('_', '-')}</strong> to <strong>{type.replace('_', '-')}</strong>. History, documents and flags stay with the driver.
            {type === 'permanent' && ' Set the assigned vehicle and monthly salary below. A permanent driver needs police clearance cleared to stay Active.'}
            {type === 'temporary' && ' Set the validity dates and day rate below.'}
            {type === 'vendor_supplied' && ' Pick the vendor below.'}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className={label}>Name *</label>
            <input value={form.name || ''} onChange={(e) => set({ name: e.target.value })} className={input} />
          </div>
          <div>
            <label className={label}>Phone *</label>
            <input value={form.phone || ''} onChange={(e) => set({ phone: e.target.value })} className={`${input} font-mono`} />
          </div>
          <div>
            <label className={label}>Licence type</label>
            <select value={form.licenseClass || 'LMV'} onChange={(e) => set({ licenseClass: e.target.value as 'LMV' | 'HEAVY' })} className={input}>
              <option value="LMV">LMV</option>
              <option value="HEAVY">Heavy</option>
            </select>
          </div>
          <div className="md:col-span-2 md:row-span-2">
            <PhoneListInput value={morePhones} onChange={setMorePhones} label="Driver's other phone numbers" />
          </div>
          <div>
            <label className={label}>Languages known</label>
            <input value={languagesText} onChange={(e) => setLanguagesText(e.target.value)} className={input} placeholder="Malayalam, English, Tamil" />
          </div>
          <div className="md:col-span-2">
            <label className={label}>Residential address</label>
            <input value={form.residentialAddress || ''} onChange={(e) => set({ residentialAddress: e.target.value })} className={input} />
          </div>
          <div>
            <label className={label}>Location of operation</label>
            <input value={form.locationOfOperation || ''} onChange={(e) => set({ locationOfOperation: e.target.value })} className={input} placeholder="City / base, used when assigning" />
          </div>
        </div>

        <fieldset className="border border-line rounded-xl p-4">
          <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Emergency / alternative contact person</legend>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className={label}>Name</label>
              <input value={form.emergencyContactName || ''} onChange={(e) => set({ emergencyContactName: e.target.value })} className={input} />
            </div>
            <div>
              <label className={label}>Relationship</label>
              <input list="driver-relations" value={form.emergencyContactRelation || ''} onChange={(e) => set({ emergencyContactRelation: e.target.value })} className={input} placeholder="e.g. Wife, Brother, Father" />
              <datalist id="driver-relations">
                {['Wife', 'Husband', 'Father', 'Mother', 'Brother', 'Sister', 'Son', 'Daughter', 'Friend', 'Neighbour'].map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </div>
            <div>
              <label className={label}>Phone</label>
              <input value={form.emergencyContactPhone || ''} inputMode="tel" onChange={(e) => set({ emergencyContactPhone: e.target.value })} className={`${input} font-mono`} />
            </div>
          </div>
        </fieldset>

        {matched && (
          <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              This phone already belongs to <strong>{matched.name}</strong> ({matched.driverType.replace('_', '-')}, {matched.verificationStatus?.replace('_', ' ')}). Their documents and flags carry forward.
            </span>
            <span className="flex items-center gap-2">
              <EntityFlagBadge flags={matchedFlags} />
              <button type="button" onClick={useMatched} className="px-2.5 py-1 rounded bg-indigo-700 text-white font-semibold">
                Use existing record
              </button>
            </span>
          </div>
        )}

        {type === 'temporary' && (
          <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200">
            <div>
              <label className={label}>Valid from</label>
              <input type="date" value={form.validFrom || ''} onChange={(e) => set({ validFrom: e.target.value })} className={`${input} font-mono`} />
            </div>
            <div>
              <label className={label}>Valid to (auto-expires) *</label>
              <input type="date" value={form.validTo || ''} onChange={(e) => set({ validTo: e.target.value })} className={`${input} font-mono`} />
            </div>
            <p className="col-span-2 text-[11px] text-amber-900">Paid per day worked and settled per assignment. Expense anomaly checks apply without exception.</p>
          </div>
        )}

        {type === 'vendor_supplied' && (
          <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-paper border border-line">
            <div>
              <label className={label}>Vendor *</label>
              <select value={form.vendorId || ''} onChange={(e) => set({ vendorId: e.target.value })} className={input}>
                <option value="">— pick vendor —</option>
                {vendors
                  .filter((v) => v.vendorType === 'vehicle')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
              </select>
              {vendors.filter((v) => v.vendorType === 'vehicle').length === 0 && <p className="text-[11px] text-ink-faint mt-1">Add the vendor in the Vendors tab first.</p>}
            </div>
            <div>
              <label className={label}>Vehicle currently driving</label>
              <select value={form.currentVehicleId || ''} onChange={(e) => set({ currentVehicleId: e.target.value })} className={input}>
                <option value="">—</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.displayRegNo} {v.makeModel ? `· ${v.makeModel}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {type !== 'permanent' && (
          <div className="grid grid-cols-2 gap-3">
            {type === 'temporary' && (
              <div>
                <label className={label}>Vehicle driving</label>
                <select value={form.currentVehicleId || ''} onChange={(e) => set({ currentVehicleId: e.target.value })} className={input}>
                  <option value="">—</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.displayRegNo} {v.makeModel ? `· ${v.makeModel}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className={label}>Day rate ₹ (paid per day worked)</label>
              <input type="number" min={0} value={form.dayRate ?? ''} onChange={(e) => set({ dayRate: e.target.value ? Number(e.target.value) : null })} className={`${input} font-mono`} />
            </div>
          </div>
        )}

        {type === 'permanent' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label}>Assigned vehicle</label>
              <select value={form.assignedVehicleId || ''} onChange={(e) => set({ assignedVehicleId: e.target.value })} className={input}>
                <option value="">Unassigned pool</option>
                {vehicles
                  .filter((v) => v.isActive || v.id === form.assignedVehicleId)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.displayRegNo} {v.makeModel ? `· ${v.makeModel}` : ''}
                      {v.engagement === 'on_call' ? ' (on call)' : v.ownership !== 'owned' ? ` (${v.ownership})` : ''}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className={label}>{form.payMode === 'percent' ? 'Minimum monthly salary ₹' : 'Monthly salary ₹'}</label>
              <input type="number" min={0} value={form.monthlySalary ?? ''} onChange={(e) => set({ monthlySalary: e.target.value ? Number(e.target.value) : null })} className={`${input} font-mono`} />
            </div>
          </div>
        )}

        <fieldset className="border border-line rounded-xl p-4 space-y-3">
          <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Trip pay</legend>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div className="md:col-span-2">
              <label className={label}>How this driver is paid</label>
              <select value={form.payMode || 'fixed'} onChange={(e) => set({ payMode: e.target.value as Driver['payMode'] })} className={input}>
                <option value="fixed">{type === 'permanent' ? 'Monthly salary (above)' : 'Day rate (above)'}</option>
                <option value="percent">{type === 'permanent' ? 'Minimum salary or % of customer amount, whichever is higher' : 'Percentage of each trip amount'}</option>
              </select>
            </div>
            {form.payMode === 'percent' && (
              <>
                <div>
                  <label className={label}>Share % (e.g. 20–25)</label>
                  <input type="number" min={1} max={100} step="0.5" value={form.payPercent ?? ''} onChange={(e) => set({ payPercent: e.target.value ? Number(e.target.value) : null })} className={`${input} font-mono`} />
                </div>
                {type === 'permanent' ? (
                  <p className="md:col-span-4 text-[11px] text-ink-faint">
                    Each month the driver gets the minimum salary above, or {form.payPercent || '…'}% of what customers paid for the driver's bookings, whichever is higher. Example: with a ₹{(form.monthlySalary || 15000).toLocaleString('en-IN')} minimum and ₹1,00,000 of bookings, pay is ₹
                    {Math.max(form.monthlySalary || 15000, Math.round((100000 * Number(form.payPercent || 0)) / 100)).toLocaleString('en-IN')}. Incentives, guest activity commission and other work are added on top in Staff &amp; Attendance.
                  </p>
                ) : (
                  <>
                    <div>
                      <label className={label}>Minimum per trip ₹</label>
                      <input type="number" min={0} value={form.payMinAmount ?? ''} onChange={(e) => set({ payMinAmount: e.target.value ? Number(e.target.value) : null })} className={`${input} font-mono`} />
                    </div>
                    <p className="md:col-span-4 text-[11px] text-ink-faint">
                      Example: a ₹4,000 trip pays ₹{(driverTripPay(form, 4000) ?? 0).toLocaleString('en-IN')}; a ₹1,000 trip pays ₹{(driverTripPay(form, 1000) ?? 0).toLocaleString('en-IN')}. Shown on each booking's driver pay line.
                    </p>
                  </>
                )}
              </>
            )}
          </div>
        </fieldset>

        <fieldset className="border border-line rounded-xl p-4 space-y-2">
          <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Incentives &amp; extra pay</legend>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {(
              [
                ['office', 'Office trip ₹'],
                ['transfer', 'Transfer trip ₹'],
                ['night', 'Night trip ₹'],
                ['normal', 'Normal trip ₹'],
              ] as const
            ).map(([k, l]) => (
              <div key={k}>
                <label className={label}>{l}</label>
                <input
                  type="number"
                  min={0}
                  value={form.incentiveRates?.[k] ?? ''}
                  onChange={(e) => set({ incentiveRates: { ...(form.incentiveRates || {}), [k]: e.target.value ? Number(e.target.value) : 0 } })}
                  className={`${input} font-mono`}
                />
              </div>
            ))}
            <div>
              <label className={label}>Other work ₹ (usual rate)</label>
              <input type="number" min={0} value={form.otherWorkRate ?? ''} onChange={(e) => set({ otherWorkRate: e.target.value ? Number(e.target.value) : null })} className={`${input} font-mono`} />
            </div>
          </div>
          <p className="text-[11px] text-ink-faint">Per-trip incentives are counted from Staff &amp; Attendance. Guest activity commission and other work are entered there day by day and added to the month's pay.</p>
        </fieldset>

        <fieldset className="border border-line rounded-xl p-4 space-y-3">
          <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">Documents & verification</legend>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label className={label}>Licence no. *</label>
              <input value={form.licenseNo || ''} onChange={(e) => set({ licenseNo: e.target.value })} className={`${input} font-mono`} />
            </div>
            <div>
              <label className={label}>Licence expiry</label>
              <input type="date" value={form.licenseExpiry || ''} onChange={(e) => set({ licenseExpiry: e.target.value })} className={`${input} font-mono ${licenceExpired ? 'border-red-400' : ''}`} />
            </div>
            <label className="flex items-center gap-2 font-semibold text-ink">
              <input type="checkbox" checked={Boolean(form.licenseVerified)} onChange={(e) => set({ licenseVerified: e.target.checked })} /> Licence checked
            </label>
            <span />
            <div>
              <label className={label}>ID proof</label>
              <select value={form.idProofType || ''} onChange={(e) => set({ idProofType: e.target.value })} className={input}>
                <option>Aadhaar</option>
                <option>Voter ID</option>
                <option>Passport</option>
                <option>PAN</option>
              </select>
            </div>
            <div>
              <label className={label}>ID number *</label>
              <input value={form.idProofNo || ''} onChange={(e) => set({ idProofNo: e.target.value })} className={`${input} font-mono`} />
            </div>
            <label className="flex items-center gap-2 font-semibold text-ink">
              <input type="checkbox" checked={Boolean(form.idProofVerified)} onChange={(e) => set({ idProofVerified: e.target.checked })} /> ID checked
            </label>
            <span />
            <div>
              <label className={label}>Police clearance</label>
              <select value={form.policeClearanceStatus || 'not_provided'} onChange={(e) => set({ policeClearanceStatus: e.target.value as Driver['policeClearanceStatus'] })} className={input}>
                <option value="cleared">Cleared</option>
                <option value="pending_review">Pending — under review</option>
                <option value="not_provided">Not provided</option>
              </select>
            </div>
            <div>
              <label className={label}>Clearance date</label>
              <input type="date" value={form.policeClearanceDate || ''} onChange={(e) => set({ policeClearanceDate: e.target.value })} className={`${input} font-mono`} />
            </div>
            <p className="md:col-span-2 text-[11px] text-ink-faint">
              {type === 'permanent'
                ? 'Permanent drivers need police clearance cleared before going Active.'
                : 'Pending clearance does not block assignment, but every trip they are on is flagged for closer review.'}
            </p>
          </div>
        </fieldset>

        {form.approvalOverrideReason && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
            Approved without cleared documents by {form.approvalOverrideBy || 'admin'}
            {form.approvalOverrideAt ? ` on ${form.approvalOverrideAt.slice(0, 10)}` : ''}: {form.approvalOverrideReason}
          </div>
        )}
        {overrideOpen && (
          <div className="p-3 rounded-lg border border-amber-300 bg-amber-50 space-y-2">
            <label htmlFor="override-reason" className="block font-semibold text-amber-900">
              Reason for approving before the documents are cleared (kept on the driver's record)
            </label>
            <textarea id="override-reason" rows={2} value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className={input} placeholder="e.g. Licence seen in person; Aadhaar copy coming tomorrow. One trip only." />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOverrideOpen(false)} className="px-3 py-1.5 border border-line rounded-lg">Cancel</button>
              <button type="button" onClick={() => handleSave(false, overrideReason)} className="px-3 py-1.5 bg-amber-600 text-white rounded-lg font-semibold">
                Approve anyway
              </button>
            </div>
          </div>
        )}
        {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">{error}</div>}

        <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-line">
          <span className={`font-semibold ${form.verificationStatus === 'active' ? 'text-emerald-700' : 'text-amber-700'}`}>
            Status: {form.verificationStatus === 'active' ? 'Active' : 'Pending verification'} — a driver can't be assigned to a trip until Active.
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={() => handleSave(false)} className="px-4 py-2 border border-line rounded-lg font-semibold">
              Save
            </button>
            {isAdmin && type !== 'permanent' && !docsCleared && form.verificationStatus !== 'active' && (
              <button type="button" onClick={() => setOverrideOpen(true)} className="px-4 py-2 border border-amber-400 text-amber-800 rounded-lg font-semibold">
                Approve anyway…
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={!docsCleared}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 text-white rounded-lg font-semibold disabled:bg-gray-300"
            >
              <ShieldCheck className="w-4 h-4" /> Documents cleared — activate
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
