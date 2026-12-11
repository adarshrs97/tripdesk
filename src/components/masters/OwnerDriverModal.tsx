import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { MastersService, Vehicle, findDriverDuplicate, findVehicleDuplicate } from '../../services/mastersService';
import { MoneyInput } from '../common/MoneyInput';

/**
 * Driver-cum-owner: one person who drives their own vehicle. One short form creates the vendor (who we pay),
 * the vehicle and the driver, already linked. They stay three records, so documents, expiry alerts and
 * flags keep working, and a relief driver or second vehicle can be added later.
 */
interface Props {
  onClose: () => void;
  onSaved: () => void;
}

const input = 'w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none bg-white';
const label = 'block font-semibold text-ink mb-1';

export const OwnerDriverModal: React.FC<Props> = ({ onClose, onSaved }) => {
  // Fixed ids: pressing Save again after a half-finished save updates the same records
  const [ids] = useState(() => ({ vendor: crypto.randomUUID(), vehicle: crypto.randomUUID(), driver: crypto.randomUUID() }));
  const [f, setF] = useState({ name: '', phone: '', city: '', state: 'Kerala', regNo: '', makeModel: '', vehicleType: 'sedan' as Vehicle['vehicleType'], seats: 5 });
  const [onCall, setOnCall] = useState(true);
  const [rate, setRate] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = async () => {
    setError(null);
    const name = f.name.trim();
    if (!name || !f.phone.trim() || !f.regNo.trim() || !f.makeModel.trim()) return setError('Name, phone, vehicle number and model are all needed.');
    if (!/^[A-Z]{2}[-\s]?\d{1,2}[-\s]?[A-Z]{0,3}[-\s]?\d{1,4}$/i.test(f.regNo.trim())) return setError('Registration number looks wrong (e.g. KL-01-CP-3284).');
    setBusy(true);
    try {
      const [vehicles, drivers, vendors] = await Promise.all([MastersService.getVehicles(), MastersService.getDrivers(), MastersService.getVendors()]);
      const vehicle = findVehicleDuplicate(vehicles, f.regNo, ids.vehicle);
      if (vehicle) return setError(`${vehicle.displayRegNo} is already in the fleet. Edit that vehicle, its vendor and driver instead.`);
      const driver = findDriverDuplicate(drivers, { id: ids.driver, phone: f.phone });
      if (driver) return setError(`${driver.driver.name} already has this phone number. Edit that driver instead.`);
      if (vendors.some((v) => v.id !== ids.vendor && v.name.trim().toLowerCase() === name.toLowerCase())) {
        return setError(`A vendor called "${name}" already exists. Edit it, or add the family or place name to tell them apart.`);
      }

      await MastersService.saveVendor({
        id: ids.vendor,
        name,
        vendorType: 'vehicle',
        contactPerson: name,
        phone: f.phone.trim(),
        engagement: onCall ? 'on_call' : 'permanent',
        onCallRate: onCall ? rate : null,
        operatingAreas: f.city.trim() ? [{ city: f.city.trim(), state: f.state.trim(), country: 'India' }] : [],
      });
      await MastersService.saveVehicle({
        id: ids.vehicle,
        displayRegNo: f.regNo.trim().toUpperCase(),
        makeModel: f.makeModel.trim(),
        vehicleType: f.vehicleType,
        seats: f.seats,
        ownership: 'attached',
        vendorId: ids.vendor,
        engagement: onCall ? 'on_call' : 'permanent',
      });
      await MastersService.saveDriver({
        id: ids.driver,
        name,
        phone: f.phone.trim(),
        driverType: 'vendor_supplied',
        vendorId: ids.vendor,
        currentVehicleId: ids.vehicle,
        locationOfOperation: f.city.trim() || null,
        ownerDriver: true,
      });
      onSaved();
    } catch (e: any) {
      setError(`${e.message || 'Could not save.'} Fix this and press Save again.`);
    } finally {
      setBusy(false);
    }
  };

  const text = (lbl: string, key: 'name' | 'phone' | 'city' | 'state' | 'regNo' | 'makeModel', placeholder = '') => (
    <div>
      <label className={label}>{lbl}</label>
      <input value={f[key]} onChange={(e) => set({ [key]: e.target.value })} placeholder={placeholder} className={input} />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-label="Add driver-cum-owner" className="bg-white rounded-2xl shadow-xl border border-line max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-ink">Add driver-cum-owner</h3>
          <button onClick={onClose} aria-label="Close" className="text-ink-faint hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-ink-soft">Someone who drives their own vehicle. Enter it once; the vendor, vehicle and driver are created and linked.</p>
        <div className="grid grid-cols-2 gap-3">
          {text('Name *', 'name')}
          {text('Phone *', 'phone')}
          {text('Vehicle model *', 'makeModel', 'e.g. Ertiga')}
          {text('Vehicle number *', 'regNo', 'KL-01-CP-3284')}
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
            <input type="number" min={1} value={f.seats} onChange={(e) => set({ seats: Number(e.target.value) })} className={input} />
          </div>
          {text('City / base', 'city')}
          {text('State', 'state')}
          <div>
            <label className={label}>Arrangement</label>
            <select value={onCall ? 'on_call' : 'permanent'} onChange={(e) => setOnCall(e.target.value === 'on_call')} className={input}>
              <option value="on_call">On call</option>
              <option value="permanent">Permanent</option>
            </select>
          </div>
          {onCall && (
            <div>
              <label className={label}>Usual rate per job ₹ (optional)</label>
              <MoneyInput value={rate} onChange={setRate} className={input} />
            </div>
          )}
        </div>
        <p className="text-ink-faint">The driver starts as “Pending verification”. Open their profile to check the licence and ID.</p>
        {error && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
        <div className="flex justify-end gap-2 pt-2 border-t border-line">
          <button onClick={onClose} className="px-4 py-2 border border-line rounded-lg">
            Cancel
          </button>
          <button onClick={save} disabled={busy} className="px-4 py-2 bg-brand text-white rounded-lg font-semibold disabled:opacity-50">
            Save
          </button>
        </div>
      </div>
    </div>
  );
};
