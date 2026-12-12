import React, { useState, useEffect } from 'react';
import { Vehicle, Driver, Vendor, MastersService, driverAssignability, FUEL_LABELS, areaText, VENDOR_TYPE_LABELS, isServiceVendor } from '../../services/mastersService';
import { OwnerDriverModal } from './OwnerDriverModal';
import { searchVehicles, vehicleModel } from '../common/vehicleSearch';
import { DriverOnboardingModal } from './DriverOnboardingModal';
import { useAuth } from '../../context/AuthContext';
import { VehicleModal } from './VehicleModal';
import { VendorBillsModal } from './VendorBillsModal';
import { VendorModal, vendorTermsSummary } from './VendorModal';
import { allPhones } from '../common/PhoneListInput';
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

/** Soonest document expiry on a vehicle, e.g. "Insurance 2027-01-04". */
function nextExpiry(v: Vehicle): string {
  const docs: [string, string | null | undefined][] = [
    ['RC', v.rcExpiry], ['Insurance', v.insuranceExpiry], ['Pollution', v.pollutionExpiry], ['Permit', v.permitExpiry],
    ['Fitness', v.fitnessExpiry], ['GPS', v.gpsExpiry], ['Speed governor', v.speedGovernorExpiry],
  ];
  const next = docs.filter(([, d]) => d).sort((a, b) => String(a[1]).localeCompare(String(b[1])))[0];
  return next ? `${next[0]} ${next[1]}` : 'Not provided';
}

export const FleetView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'vehicles' | 'drivers' | 'vendors'>('vehicles');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const { allUsers } = useAuth();
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [allFlags, setAllFlags] = useState<InternalFlag[]>([]);
  const [driverModal, setDriverModal] = useState<{ open: boolean; driver: Driver | null }>({ open: false, driver: null });
  const [vendorForm, setVendorForm] = useState<Partial<Vendor> | null>(null);
  const [billsVendor, setBillsVendor] = useState<Vendor | null>(null);
  const [search, setSearch] = useState('');
  const [vendorCat, setVendorCat] = useState<'all' | 'permanent' | 'on_call'>('all');
  const [vehicleCat, setVehicleCat] = useState<'all' | 'permanent' | 'on_call'>('all');
  const q = search.trim().toLowerCase();
  const qDigits = q.replace(/[^0-9a-z]/g, '');
  const hit = (...vals: (string | number | null | undefined)[]) =>
    !q || vals.some((v) => {
      const t = String(v ?? '').toLowerCase();
      return t.includes(q) || (qDigits.length >= 3 && t.replace(/[^0-9a-z]/g, '').includes(qDigits));
    });
  const [ownerDriverOpen, setOwnerDriverOpen] = useState(false);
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
    else if (activeTab === 'vendors') setVendorForm({ name: '', vendorType: 'vehicle', engagement: 'permanent', isActive: true });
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

        <div className="flex flex-wrap items-center gap-2">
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
            onClick={() => setOwnerDriverOpen(true)}
            className="px-3 py-2 text-xs font-semibold rounded-lg border border-line bg-white text-ink hover:border-brand shrink-0"
          >
            Add driver-cum-owner
          </button>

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
          placeholder={activeTab === 'vehicles' ? 'Search by model (e.g. Ertiga), number, feature…' : activeTab === 'drivers' ? 'Search by name, phone, licence, vehicle…' : 'Search by vendor, city, contact, phone…'}
          className="w-full md:w-96 px-3 py-2 border border-line rounded-lg text-sm bg-white"
        />
        {activeTab !== 'drivers' && (
          <div role="radiogroup" aria-label="Show category" className="inline-flex ml-0 md:ml-3 mt-2 md:mt-0 bg-paper border border-line rounded-lg p-0.5 text-xs align-middle">
            {(
              [
                ['all', 'All'],
                ['permanent', 'Permanent'],
                ['on_call', 'On call'],
              ] as const
            ).map(([val, lbl]) => {
              const cur = activeTab === 'vehicles' ? vehicleCat : vendorCat;
              return (
                <button
                  key={val}
                  role="radio"
                  aria-checked={cur === val}
                  onClick={() => (activeTab === 'vehicles' ? setVehicleCat(val) : setVendorCat(val))}
                  className={`px-3 py-1.5 rounded-md font-semibold ${cur === val ? 'bg-white text-ink shadow-xs' : 'text-ink-soft'}`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        )}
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
            searchVehicles(vehicles, '').filter((v) => (vehicleCat === 'all' || (v.engagement || 'permanent') === vehicleCat) && hit(v.displayRegNo, v.regNo, v.makeModel, v.vehicleType, v.fuelType, v.ownership, v.engagement === 'on_call' ? 'on call' : 'permanent', ...(v.features || []), vendors.find((x) => x.id === v.vendorId)?.name)).map((v) => {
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
                        <span className="font-heading font-bold text-sm text-ink block">
                          {vehicleModel(v)}
                        </span>
                        <EntityFlagBadge flags={vFlags} compact />
                      </div>
                      <span className="font-mono text-xs text-ink-soft">
                        {v.displayRegNo}
                      </span>
                    </div>
                    <span className="flex flex-col items-end gap-1">
                      <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-brand-tint text-brand uppercase">
                        {v.vehicleType}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${v.engagement === 'on_call' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {v.engagement === 'on_call' ? 'On call' : 'Permanent'}
                      </span>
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
                    <span className="text-ink-faint">Next document expiry:</span>
                    <span className="font-mono text-ink-faint italic">{nextExpiry(v)}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-line flex items-center justify-between text-xs">
                <span className="text-[11px] text-ink-faint">
                  {v.ownership !== 'owned' ? `Vendor: ${vendors.find((x) => x.id === v.vendorId)?.name || '—'}` : 'Own vehicle'}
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
            drivers.filter((d) => hit(d.name, d.phone, d.altPhone1, d.altPhone2, ...(d.extraPhones || []), d.emergencyContactName, d.emergencyContactPhone, d.emergencyContactPhone2, d.ownerDriver ? 'driver cum owner' : '', d.licenseNo, d.badgeNo, d.driverType, d.locationOfOperation, vehicles.find((x) => x.id === d.assignedVehicleId)?.displayRegNo)).map((d) => {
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
                        <span className="font-mono">{allPhones(d.phone, [d.altPhone1, d.altPhone2, ...(d.extraPhones || [])].filter(Boolean) as string[]).join(' · ') || 'Phone: Not provided'}</span>
                      </div>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-paper border border-line text-ink-soft uppercase">
                      {d.ownerDriver ? 'driver-cum-owner' : d.driverType.replace('_', '-')}
                    </span>
                  </div>

                <div className="mt-4 pt-3 border-t border-line space-y-2 text-xs text-ink-soft">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-ink-faint" />
                    <span>{d.locationOfOperation || 'Location of operation: not set'}</span>
                  </div>
                  {(d.emergencyContactName || d.emergencyContactPhone || d.emergencyContactPhone2) && (
                    <div className="flex items-center justify-between">
                      <span className="text-ink-faint">Emergency:</span>
                      <span className="text-[11px]">
                        {d.emergencyContactName}
                        {d.emergencyContactRelation ? ` (${d.emergencyContactRelation})` : ''}
                        <span className="font-mono"> {[d.emergencyContactPhone, d.emergencyContactPhone2].filter(Boolean).join(' · ')}</span>
                      </span>
                    </div>
                  )}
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
                <th className="px-4 py-2 text-left">Category</th>
                <th className="px-4 py-2 text-left">Type</th>
                <th className="px-4 py-2 text-left">Contact</th>
                <th className="px-4 py-2 text-left">Area</th>
                <th className="px-4 py-2 text-left">Agreed terms (on call)</th>
                <th className="px-4 py-2 text-left">Vehicles</th>
                <th className="px-4 py-2 text-left">Drivers</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {vendors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-ink-soft">
                    No vendors yet. Add the owners of hired vehicles, hotels, activity providers, workshops, tyre shops and insurers here.
                  </td>
                </tr>
              ) : (
                vendors
                  .filter((v) => (vendorCat === 'all' || (v.engagement || 'permanent') === vendorCat) && hit(v.name, v.vendorType, VENDOR_TYPE_LABELS[v.vendorType], v.contactPerson, v.altContactPerson, v.email, v.address, ...allPhones(v.phone, v.extraPhones), v.altPhone, v.engagement === 'on_call' ? 'on call' : 'permanent', ...(v.operatingAreas || []).map(areaText), v.notes, v.blockReason, v.isBlocked ? 'blocked' : ''))
                  .map((v) => (
                  <tr key={v.id} className="hover:bg-paper/50 cursor-pointer" onClick={() => setVendorForm(v)}>
                    <td className="px-4 py-2 font-semibold text-ink">
                      <Building2 className="inline w-3.5 h-3.5 mr-1 text-brand" />
                      {v.name}
                      {!v.isActive && <span className="ml-1 text-[10px] text-ink-faint">(inactive)</span>}
                      {drivers.some((d) => d.ownerDriver && d.vendorId === v.id) && <span className="ml-1 px-1.5 py-0.5 rounded bg-brand-tint text-brand text-[10px]">Driver-cum-owner</span>}
                      {v.isBlocked && <div className="text-[11px] font-semibold text-red-700">Blocked: {v.blockReason}</div>}
                      {v.notes && <div className="text-[11px] font-normal text-ink-soft max-w-xs whitespace-pre-line">{v.notes}</div>}
                    </td>
                    <td className="px-4 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${v.engagement === 'on_call' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                        {v.engagement === 'on_call' ? 'On call' : 'Permanent'}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      {VENDOR_TYPE_LABELS[v.vendorType] || v.vendorType}
                      {isServiceVendor(v.vendorType) && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); setBillsVendor(v); }} className="ml-2 text-[11px] font-semibold text-brand hover:underline">
                          Bills
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {v.contactPerson} {allPhones(v.phone, v.extraPhones).map((p) => <span key={p} className="font-mono text-ink-faint mr-1">{p}</span>)}
                      {(v.altContactPerson || v.altPhone) && (
                        <div className="text-[11px] text-ink-faint">
                          Alt: {v.altContactPerson} {v.altPhone && <span className="font-mono">{v.altPhone}</span>}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2">{(v.operatingAreas || []).map((a, i) => <div key={i}>{areaText(a)}</div>)}</td>
                    <td className="px-4 py-2">{vendorTermsSummary(v)}</td>
                    <td className="px-4 py-2 font-mono">{vehicles.filter((x) => x.vendorId === v.id).map((x) => x.displayRegNo).join(', ') || '—'}</td>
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

      {ownerDriverOpen && (
        <OwnerDriverModal
          onClose={() => {
            setOwnerDriverOpen(false);
            loadData();
          }}
          onSaved={async () => {
            setOwnerDriverOpen(false);
            await loadData();
          }}
        />
      )}

      {billsVendor && <VendorBillsModal vendor={billsVendor} onClose={() => setBillsVendor(null)} />}
      {vendorForm && (
        <VendorModal
          vendor={vendorForm}
          vendors={vendors}
          onClose={() => setVendorForm(null)}
          onSaved={async () => {
            setVendorForm(null);
            await loadData();
          }}
        />
      )}
    </div>
  );
};
