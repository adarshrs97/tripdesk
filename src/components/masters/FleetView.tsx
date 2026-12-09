import React, { useState, useEffect } from 'react';
import { Vehicle, Driver, Vendor, MastersService, driverAssignability, FUEL_LABELS } from '../../services/mastersService';
import { DriverOnboardingModal } from './DriverOnboardingModal';
import { useAuth } from '../../context/AuthContext';
import { VehicleModal } from './VehicleModal';
import { FlagsService } from '../../services/flagsService';
import { InternalFlag } from '../../engine/flags';
import { EntityFlagBadge } from '../flags/EntityFlagBadge';
import {
  Car,
  User,
  Plus,
  Gauge,
  Phone,
  MapPin,
  Building2,
} from 'lucide-react';

export const FleetView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'vehicles' | 'drivers' | 'vendors'>('vehicles');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const { allUsers } = useAuth();
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [allFlags, setAllFlags] = useState<InternalFlag[]>([]);
  const [driverModal, setDriverModal] = useState<{ open: boolean; driver: Driver | null }>({ open: false, driver: null });
  const [vendorForm, setVendorForm] = useState<Partial<Vendor> | null>(null);
  const [vendorError, setVendorError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const qDigits = q.replace(/[^0-9a-z]/g, '');
  const hit = (...vals: (string | number | null | undefined)[]) =>
    !q || vals.some((v) => {
      const t = String(v ?? '').toLowerCase();
      return t.includes(q) || (qDigits.length >= 3 && t.replace(/[^0-9a-z]/g, '').includes(qDigits));
    });
  const [vehicleModal, setVehicleModal] = useState<{ open: boolean; vehicle: Vehicle | null }>({ open: false, vehicle: null });

  async function loadData() {
    const [vList, dList, venList, fList] = await Promise.all([
      MastersService.getVehicles(),
      MastersService.getDrivers(),
      MastersService.getVendors(),
      FlagsService.getFlags({ isActive: true }),
    ]);
    setVehicles(vList);
    setDrivers(dList);
    setVendors(venList);
    setAllFlags(fList);
  }

  useEffect(() => {
    loadData();
  }, []);

  const handleAdd = () => {
    if (activeTab === 'drivers') setDriverModal({ open: true, driver: null });
    else if (activeTab === 'vendors') setVendorForm({ name: '', vendorType: 'vehicle', isActive: true });
    else setVehicleModal({ open: true, vehicle: null });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-card border border-line p-5 rounded-xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-heading font-bold text-ink flex items-center gap-2">
            <Car className="w-5 h-5 text-brand" />
            Fleet Inventory &amp; Workforce
          </h2>
          <p className="text-xs text-ink-soft mt-1">
            Real fleet data from contracts and ledger sheets. Track vehicle registrations, odometers, and KM continuity jump thresholds.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center p-1 bg-paper border border-line rounded-lg">
            <button
              onClick={() => setActiveTab('vehicles')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                activeTab === 'vehicles' ? 'bg-white text-ink shadow-xs' : 'text-ink-soft hover:text-ink'
              }`}
            >
              Vehicles ({vehicles.length})
            </button>
            <button
              onClick={() => setActiveTab('drivers')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                activeTab === 'drivers' ? 'bg-white text-ink shadow-xs' : 'text-ink-soft hover:text-ink'
              }`}
            >
              Drivers ({drivers.length})
            </button>
            <button
              onClick={() => setActiveTab('vendors')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
                activeTab === 'vendors' ? 'bg-white text-ink shadow-xs' : 'text-ink-soft hover:text-ink'
              }`}
            >
              Vendors ({vendors.length})
            </button>
          </div>

          <button
            onClick={handleAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-brand text-white hover:bg-brand-dark transition-colors shrink-0 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add {activeTab === 'vehicles' ? 'vehicle' : activeTab === 'drivers' ? 'driver' : 'vendor'}</span>
          </button>
        </div>
      </div>

      <div>
        <label htmlFor="fleet-search" className="sr-only">Search {activeTab}</label>
        <input
          id="fleet-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={activeTab === 'vehicles' ? 'Search by number, model, type, feature…' : activeTab === 'drivers' ? 'Search by name, phone, licence, vehicle…' : 'Search by vendor, contact, phone…'}
          className="w-full md:w-96 px-3 py-2 border border-line rounded-lg text-sm bg-white"
        />
      </div>

      {/* VEHICLES TAB */}
      {activeTab === 'vehicles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {vehicles.length === 0 ? (
            <div className="col-span-full bg-white border border-gray-200 rounded-2xl p-12 text-center space-y-3">
              <Car className="w-10 h-10 text-gray-400 mx-auto" />
              <h3 className="text-base font-bold text-gray-900">No Vehicles in Fleet</h3>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Add your owned, hired, or attached vehicles to track odometers, fuel efficiency, and compliance.
              </p>
            </div>
          ) : (
            vehicles.filter((v) => hit(v.displayRegNo, v.regNo, v.makeModel, v.vehicleType, v.fuelType, v.ownership, ...(v.features || []), vendors.find((x) => x.id === v.vendorId)?.name)).map((v) => {
            const vFlags = allFlags.filter(
              (f) => f.entityType === 'vehicle' && (f.entityId === v.id || f.entityId === v.regNo || f.entityId === v.displayRegNo)
            );
            return (
              <div
                key={v.id}
                className="bg-card border border-line rounded-xl p-4 shadow-xs flex flex-col justify-between space-y-4 hover:border-brand/40 transition-all"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-ink block">
                          {v.displayRegNo}
                        </span>
                        <EntityFlagBadge flags={vFlags} compact />
                      </div>
                      <span className="text-xs text-ink-soft">
                        {v.makeModel || 'Model: Not provided'}
                      </span>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-brand-tint text-brand uppercase">
                      {v.vehicleType}
                    </span>
                  </div>

                <div className="mt-4 pt-3 border-t border-line space-y-2 text-xs text-ink-soft">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 text-ink-faint">
                      <Gauge className="w-3.5 h-3.5 text-brand" />
                      Current Odometer:
                    </span>
                    <span className="font-mono font-bold text-ink">
                      {v.currentOdometer.toLocaleString()} KM
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-ink-faint">KM Gap Warning:</span>
                    <span className="font-mono font-semibold text-amber-ink bg-amber-tint px-1.5 py-0.2 rounded">
                      &gt; {v.kmGapThreshold} km jump
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-ink-faint">Seats / Ownership:</span>
                    <span>{v.seats} Seats · <strong className="capitalize">{v.ownership}</strong></span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-ink-faint">Fuel &amp; Efficiency:</span>
                    <span className="font-semibold text-ink">
                      {FUEL_LABELS[v.fuelType || 'diesel']} ({v.fuelType === 'cng' ? 'km/kg' : v.fuelType === 'electric' ? 'km/kWh' : v.fuelType === 'cng_petrol' ? 'km/kg · km/L' : 'km/L'})
                    </span>
                  </div>

                  {(v.features || []).length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {(v.features || []).map((ft) => (
                        <span key={ft} className="text-[10px] px-1.5 py-0.5 rounded bg-paper border border-line text-ink-soft">{ft}</span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="text-ink-faint">Service Interval:</span>
                    <span className="font-mono text-ink font-semibold">
                      {(v.serviceIntervalKm || 10000).toLocaleString()} KM
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-line/40 text-[11px]">
                    <span className="text-ink-faint">Compliance Expiries:</span>
                    <span className="font-mono text-ink-faint italic">
                      {v.pollutionExpiry || 'Not provided'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-line flex items-center justify-between text-xs">
                <span className="text-[11px] text-ink-faint">
                  Normalised: <code className="bg-paper px-1 rounded">{v.regNo}</code>
                </span>
                <button
                  onClick={() => setVehicleModal({ open: true, vehicle: v })}
                  className="text-brand font-semibold hover:underline"
                >
                  Edit &rarr;
                </button>
              </div>
            </div>
          );
        }))}
        </div>
      )}

      {/* DRIVERS TAB */}
      {activeTab === 'drivers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {drivers.length === 0 ? (
            <div className="col-span-full bg-white border border-gray-200 rounded-2xl p-12 text-center space-y-3">
              <User className="w-10 h-10 text-gray-400 mx-auto" />
              <h3 className="text-base font-bold text-gray-900">No Drivers Registered</h3>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Add permanent or temporary drivers to assign duties and track daily bata.
              </p>
            </div>
          ) : (
            drivers.filter((d) => hit(d.name, d.phone, d.altPhone1, d.licenseNo, d.badgeNo, d.driverType, d.locationOfOperation, vehicles.find((x) => x.id === d.assignedVehicleId)?.displayRegNo)).map((d) => {
            const dFlags = allFlags.filter(
              (f) => f.entityType === 'driver' && (f.entityId === d.id || f.entityId.toLowerCase() === d.name.toLowerCase())
            );
            return (
              <div
                key={d.id}
                className="bg-card border border-line rounded-xl p-4 shadow-xs flex flex-col justify-between space-y-4 hover:border-brand/40 transition-all"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-heading font-bold text-sm text-ink">
                          {d.name}
                        </h3>
                        <EntityFlagBadge flags={dFlags} compact />
                      </div>
                      <div className="flex items-center gap-1 text-xs text-ink-soft mt-0.5">
                        <Phone className="w-3 h-3 text-ink-faint" />
                        <span>{d.phone || 'Phone: Not provided'}</span>
                      </div>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-paper border border-line text-ink-soft uppercase">
                      {d.driverType.replace('_', '-')}
                    </span>
                  </div>

                <div className="mt-4 pt-3 border-t border-line space-y-2 text-xs text-ink-soft">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-ink-faint" />
                    <span>{d.locationOfOperation || 'Location of operation: not set'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-faint">Vehicle:</span>
                    <span className="font-mono text-[11px]">
                      {vehicles.find((v) => v.id === (d.assignedVehicleId || d.currentVehicleId))?.displayRegNo || 'None — driver app cannot log duties'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-faint">Pay:</span>
                    <span className="font-mono text-[11px]">
                      {d.payMode === 'percent' && d.payPercent
                        ? `${d.payPercent}% of trip${d.payMinAmount ? ` (min ₹${d.payMinAmount.toLocaleString('en-IN')})` : ''}`
                        : d.driverType === 'permanent'
                        ? d.monthlySalary
                          ? `₹${d.monthlySalary.toLocaleString('en-IN')} / month`
                          : 'Salary not set'
                        : d.dayRate
                        ? `₹${d.dayRate.toLocaleString('en-IN')} / day`
                        : 'Day rate not set'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-faint">Driver app sign-in:</span>
                    <span className="text-[11px]">
                      {allUsers.find((u) => u.driverId === d.id)?.email || 'Not set up (Settings → Users)'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-faint">Licence:</span>
                    <span className="font-mono text-[11px]">
                      {d.licenseNo ? `${d.licenseNo}${d.licenseClass ? ` (${d.licenseClass})` : ''}` : 'Not provided'}
                      {d.licenseExpiry && (
                        <span className={d.licenseExpiry < new Date().toISOString().slice(0, 10) ? 'text-red-700 font-semibold' : ''}>
                          {' '}· exp {d.licenseExpiry}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-faint">Police clearance:</span>
                    <span className="text-[11px]">{(d.policeClearanceStatus || 'not_provided').replace('_', ' ')}</span>
                  </div>
                  {d.approvalOverrideReason && (
                    <div className="text-[11px] bg-amber-tint text-amber-ink rounded px-2 py-1">
                      Approved without full documents by {d.approvalOverrideBy || 'admin'}: {d.approvalOverrideReason}
                    </div>
                  )}
                  {d.driverType === 'temporary' && (
                    <div className="flex items-center justify-between">
                      <span className="text-ink-faint">Valid:</span>
                      <span className="font-mono text-[11px]">
                        {d.validFrom || '—'} → {d.validTo || '—'}
                      </span>
                    </div>
                  )}
                  {d.driverType === 'vendor_supplied' && (
                    <div className="flex items-center justify-between">
                      <span className="text-ink-faint">Vendor:</span>
                      <span className="text-[11px]">{vendors.find((v) => v.id === d.vendorId)?.name || '—'}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-line flex items-center justify-between text-xs">
                {(() => {
                  const check = driverAssignability(d);
                  return (
                    <span className={`text-[11px] font-semibold flex items-center gap-1 ${check.assignable ? 'text-emerald-700' : 'text-amber-700'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${check.assignable ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                      {check.assignable ? (check.needsCloserReview ? 'Active · closer review' : 'Active') : check.reason}
                    </span>
                  );
                })()}
                <button onClick={() => setDriverModal({ open: true, driver: d })} className="text-brand font-semibold hover:underline">
                  Profile &rarr;
                </button>
              </div>
            </div>
          );
        }))}
        </div>
      )}

      {/* VENDORS TAB (4.2b — outsourced vehicles & vendor-supplied drivers) */}
      {activeTab === 'vendors' && (
        <div className="bg-card border border-line rounded-xl overflow-x-auto">
          <table className="min-w-full text-xs divide-y divide-line">
            <thead className="bg-paper text-ink-soft uppercase">
              <tr>
                <th className="px-4 py-2 text-left">Vendor</th>
                <th className="px-4 py-2 text-left">Type</th>
                <th className="px-4 py-2 text-left">Contact</th>
                <th className="px-4 py-2 text-right">Monthly rent</th>
                <th className="px-4 py-2 text-right">Profit %</th>
                <th className="px-4 py-2 text-right">KM limit / addl ₹</th>
                <th className="px-4 py-2 text-left">Maintenance</th>
                <th className="px-4 py-2 text-left">Drivers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {vendors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-ink-soft">
                    No vendors yet. Add the owners of hired vehicles, hotels and activity providers here.
                  </td>
                </tr>
              ) : (
                vendors.filter((v) => hit(v.name, v.vendorType, v.contactPerson, v.phone, v.altContactPerson, v.altPhone, v.email, v.address)).map((v) => (
                  <tr key={v.id} className="hover:bg-paper/50 cursor-pointer" onClick={() => setVendorForm(v)}>
                    <td className="px-4 py-2 font-semibold text-ink">
                      <Building2 className="inline w-3.5 h-3.5 mr-1 text-brand" />
                      {v.name}
                    </td>
                    <td className="px-4 py-2 capitalize">{v.vendorType}</td>
                    <td className="px-4 py-2">
                      {v.contactPerson} {v.phone && <span className="font-mono text-ink-faint">{v.phone}</span>}
                      {(v.altContactPerson || v.altPhone) && (
                        <div className="text-[11px] text-ink-faint">
                          Alt: {v.altContactPerson} {v.altPhone && <span className="font-mono">{v.altPhone}</span>}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">{v.monthlyRent ? `₹${v.monthlyRent.toLocaleString('en-IN')}` : '—'}</td>
                    <td className="px-4 py-2 text-right font-mono">{v.profitPercent != null ? `${v.profitPercent}%` : '—'}</td>
                    <td className="px-4 py-2 text-right font-mono">
                      {v.noKmLimit ? 'No limit' : `${v.kmLimit ?? '—'} / ${v.additionalKmRate ?? '—'}`}
                    </td>
                    <td className="px-4 py-2">{v.maintenanceTerms || '—'}</td>
                    <td className="px-4 py-2">{drivers.filter((d) => d.vendorId === v.id).map((d) => d.name).join(', ') || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {vehicleModal.open && (
        <VehicleModal
          vehicle={vehicleModal.vehicle}
          vendors={vendors}
          onClose={() => setVehicleModal({ open: false, vehicle: null })}
          onSaved={async () => {
            setVehicleModal({ open: false, vehicle: null });
            await loadData();
          }}
        />
      )}

      {driverModal.open && (
        <DriverOnboardingModal
          driver={driverModal.driver}
          vehicles={vehicles}
          vendors={vendors}
          onClose={() => setDriverModal({ open: false, driver: null })}
          onSaved={async () => {
            setDriverModal({ open: false, driver: null });
            await loadData();
          }}
        />
      )}

      {vendorForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-line max-w-lg w-full p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold text-ink">{vendorForm.id ? 'Edit vendor' : 'Add vendor'}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Name *</label>
                <input value={vendorForm.name || ''} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} className="w-full px-3 py-2 border border-line rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Type</label>
                <select value={vendorForm.vendorType || 'vehicle'} onChange={(e) => setVendorForm({ ...vendorForm, vendorType: e.target.value as Vendor['vendorType'] })} className="w-full px-3 py-2 border border-line rounded-lg">
                  <option value="vehicle">Vehicle</option>
                  <option value="hotel">Hotel / stay</option>
                  <option value="activity">Activity</option>
                  <option value="food">Food</option>
                  <option value="guide">Guide</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Contact person</label>
                <input value={vendorForm.contactPerson || ''} onChange={(e) => setVendorForm({ ...vendorForm, contactPerson: e.target.value })} className="w-full px-3 py-2 border border-line rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Phone</label>
                <input value={vendorForm.phone || ''} onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })} className="w-full px-3 py-2 border border-line rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Email</label>
                <input value={vendorForm.email || ''} onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })} className="w-full px-3 py-2 border border-line rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Alternate contact person</label>
                <input value={vendorForm.altContactPerson || ''} onChange={(e) => setVendorForm({ ...vendorForm, altContactPerson: e.target.value })} className="w-full px-3 py-2 border border-line rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Alternate phone</label>
                <input value={vendorForm.altPhone || ''} onChange={(e) => setVendorForm({ ...vendorForm, altPhone: e.target.value })} className="w-full px-3 py-2 border border-line rounded-lg font-mono" />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold mb-1">Address</label>
                <textarea rows={2} value={vendorForm.address || ''} onChange={(e) => setVendorForm({ ...vendorForm, address: e.target.value })} className="w-full px-3 py-2 border border-line rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Profit % (our margin)</label>
                <input type="number" min={0} max={100} step="0.5" value={vendorForm.profitPercent ?? ''} onChange={(e) => setVendorForm({ ...vendorForm, profitPercent: e.target.value ? Number(e.target.value) : null })} className="w-full px-3 py-2 border border-line rounded-lg font-mono" />
              </div>
              {vendorForm.vendorType === 'vehicle' && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Monthly rent ₹</label>
                    <input type="number" min={0} value={vendorForm.monthlyRent ?? ''} onChange={(e) => setVendorForm({ ...vendorForm, monthlyRent: e.target.value ? Number(e.target.value) : null })} className="w-full px-3 py-2 border border-line rounded-lg font-mono" />
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 font-semibold pb-2">
                      <input type="checkbox" checked={Boolean(vendorForm.noKmLimit)} onChange={(e) => setVendorForm({ ...vendorForm, noKmLimit: e.target.checked })} />
                      No km limit
                    </label>
                  </div>
                  {!vendorForm.noKmLimit && (
                    <>
                      <div>
                        <label className="block font-semibold mb-1">KM limit</label>
                        <input type="number" min={0} value={vendorForm.kmLimit ?? ''} onChange={(e) => setVendorForm({ ...vendorForm, kmLimit: e.target.value ? Number(e.target.value) : null })} className="w-full px-3 py-2 border border-line rounded-lg font-mono" />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Additional KM ₹</label>
                        <input type="number" min={0} value={vendorForm.additionalKmRate ?? ''} onChange={(e) => setVendorForm({ ...vendorForm, additionalKmRate: e.target.value ? Number(e.target.value) : null })} className="w-full px-3 py-2 border border-line rounded-lg font-mono" />
                      </div>
                    </>
                  )}
                  <div className="col-span-2">
                    <label className="block font-semibold mb-1">How maintenance / running cost is handled</label>
                    <input value={vendorForm.maintenanceTerms || ''} onChange={(e) => setVendorForm({ ...vendorForm, maintenanceTerms: e.target.value })} className="w-full px-3 py-2 border border-line rounded-lg" />
                  </div>
                </>
              )}
            </div>
            {vendorError && <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded p-2">{vendorError}</p>}
            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <button onClick={() => { setVendorForm(null); setVendorError(null); }} className="px-4 py-2 border border-line rounded-lg">
                Cancel
              </button>
              <button
                disabled={!vendorForm.name?.trim()}
                onClick={async () => {
                  setVendorError(null);
                  const name = vendorForm.name!.trim().toLowerCase();
                  const dup = vendors.find((x) => x.id !== vendorForm.id && x.name.trim().toLowerCase() === name);
                  if (dup && !window.confirm(`A vendor called "${dup.name}" already exists. Save another one anyway?`)) return;
                  try {
                    await MastersService.saveVendor({ ...(vendorForm as Vendor), name: vendorForm.name!.trim() });
                    setVendorForm(null);
                    await loadData();
                  } catch (e: any) {
                    setVendorError(e.message || 'Could not save the vendor.');
                  }
                }}
                className="px-4 py-2 bg-brand text-white rounded-lg font-semibold disabled:opacity-50"
              >
                Save vendor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
