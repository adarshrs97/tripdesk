import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarCheck,
  Car,
  User,
  AlertTriangle,
  ShieldAlert,
  FileCheck,
  Clock,
  Phone,
} from 'lucide-react';
import { Booking, CUSTOMER_TYPE_LABELS, SERVICE_TYPE_LABELS, ServiceType } from '../../engine/dispatch/types';
import { ServiceBadge } from './ServiceBadge';
import { MastersService, Vehicle, Driver, driverAssignability, driverTripPay } from '../../services/mastersService';
import { VehiclePicker } from '../common/VehiclePicker';
import { QuickInvoiceModal } from '../billing/QuickInvoiceModal';
import type { BookingInvoiceDraft } from '../../services/dispatchService';
import { DispatchService } from '../../services/dispatchService';
import { FlagsService } from '../../services/flagsService';
import { InternalFlag } from '../../engine/flags';

interface BookingsViewProps {
  onNavigateToInvoice?: (invoiceId: string) => void;
  onNavigateToTripPlanning?: () => void;
}

export const BookingsView: React.FC<BookingsViewProps> = ({
  onNavigateToInvoice,
  onNavigateToTripPlanning,
}) => {
  const [bookings, setBookings] = useState<Booking[]>([]);

  // Allocation Modal State
  const [showAllocateModal, setShowAllocateModal] = useState(false);
  const [allocatingBooking, setAllocatingBooking] = useState<Booking | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [resurfacedFlags, setResurfacedFlags] = useState<InternalFlag[]>([]);
  const [allocationError, setAllocationError] = useState<string | null>(null);

  // Duty Slip Modal State
  const [showDutySlipModal, setShowDutySlipModal] = useState(false);
  const [dutyPassengerName, setDutyPassengerName] = useState('');
  const [dutyPassengerPhone, setDutyPassengerPhone] = useState('');
  const [dutyReportingTime, setDutyReportingTime] = useState('08:30');
  const [dutyOpeningKm, setDutyOpeningKm] = useState('');

  // Vehicles & drivers come from the masters (previously a hard-coded list with made-up phone numbers)
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  // vendor id → why blocked: their vehicles and drivers cannot be allocated
  const [blockedVendors, setBlockedVendors] = useState<Map<string, string>>(new Map());
  const blockedWhy = (vendorId?: string | null) => (vendorId && blockedVendors.has(vendorId) ? `vendor blocked: ${blockedVendors.get(vendorId)}` : undefined);

  // Bookings list: Vehicle Name column can be sorted and filtered (requirements 4.1)
  const [vehicleFilter, setVehicleFilter] = useState<'all' | 'assigned' | 'unassigned' | string>('all');
  const [sortKey, setSortKey] = useState<'pickup' | 'vehicle'>('pickup');
  const [sortAsc, setSortAsc] = useState(true);

  const loadData = async () => {
    const list = await DispatchService.getBookings();
    setBookings(list);
  };

  useEffect(() => {
    loadData();
    MastersService.getVehicles().then(setVehicles);
    MastersService.getDrivers().then(setDrivers);
    MastersService.getVendors().then((list) => setBlockedVendors(new Map(list.filter((v) => v.isBlocked).map((v) => [v.id, v.blockReason || '']))));
  }, []);

  const vehicleNameOf = (b: Booking) => b.allocatedVehicleName || b.allocatedVehiclePlate || '';

  const [serviceFilter, setServiceFilter] = useState<'all' | ServiceType>('all');
  const visibleBookings = useMemo(() => {
    let list = serviceFilter === 'all' ? [...bookings] : bookings.filter((b) => (b.serviceType || 'taxi') === serviceFilter);
    if (vehicleFilter === 'assigned') list = list.filter((b) => vehicleNameOf(b));
    else if (vehicleFilter === 'unassigned') list = list.filter((b) => !vehicleNameOf(b));
    else if (vehicleFilter !== 'all') list = list.filter((b) => vehicleNameOf(b) === vehicleFilter);
    list.sort((a, b) => {
      const av = sortKey === 'vehicle' ? vehicleNameOf(a) || '\uffff' : a.pickupDateTime;
      const bv = sortKey === 'vehicle' ? vehicleNameOf(b) || '\uffff' : b.pickupDateTime;
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    });
    return list;
  }, [bookings, vehicleFilter, sortKey, sortAsc, serviceFilter]);

  const vehicleNames = useMemo(() => [...new Set(bookings.map(vehicleNameOf).filter(Boolean))].sort(), [bookings]);

  const toggleSort = (key: 'pickup' | 'vehicle') => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const fmtPickup = (iso: string) => {
    if (!iso) return '—';
    const [d, t] = iso.split('T');
    return `${d.split('-').reverse().join('/')} ${t ? t.slice(0, 5) : ''}`;
  };

  // Check flags whenever vehicle or driver changes in allocation modal
  useEffect(() => {
    const checkFlags = async () => {
      if (!selectedVehicleId || !selectedDriverId) {
        setResurfacedFlags([]);
        return;
      }
      const vFlags = await FlagsService.getFlagsForEntity('vehicle', selectedVehicleId);
      const dFlags = await FlagsService.getFlagsForEntity('driver', selectedDriverId);
      setResurfacedFlags([...vFlags, ...dFlags].filter((f) => f.isActive));
    };
    if (showAllocateModal) {
      checkFlags();
    }
  }, [selectedVehicleId, selectedDriverId, showAllocateModal]);

  const handleOpenAllocate = (b: Booking) => {
    setAllocatingBooking(b);
    setSelectedVehicleId(b.allocatedVehicleId || '');
    setSelectedDriverId(b.allocatedDriverId || '');
    setOverrideReason('');
    setAllocationError(null);
    setShowAllocateModal(true);
  };

  const handleConfirmAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocatingBooking) return;

    const veh = vehicles.find((v) => v.id === selectedVehicleId);
    const drv = drivers.find((d) => d.id === selectedDriverId);
    if (!veh || !drv) {
      setAllocationError('Pick a vehicle and a driver.');
      return;
    }
    const why = blockedWhy(veh.vendorId) || blockedWhy(drv.vendorId);
    if (why) {
      setAllocationError(`Cannot allocate, ${why}`);
      return;
    }

    try {
      await DispatchService.allocateVehicleAndDriver(allocatingBooking.id, {
        vehicleId: veh.id,
        vehiclePlate: veh.displayRegNo,
        vehicleModel: veh.makeModel || veh.vehicleType || '',
        vehicleName: [veh.makeModel, veh.displayRegNo].filter(Boolean).join(' '),
        driverId: drv.id,
        driverName: drv.name,
        driverPhone: drv.phone || undefined,
        overrideReason: overrideReason.trim() || undefined,
      });

      setShowAllocateModal(false);
      await loadData();
    } catch (err: any) {
      setAllocationError(err.message);
    }
  };

  const handleOpenDutySlipModal = (b: Booking) => {
    setAllocatingBooking(b);
    setDutyPassengerName(b.customerName);
    setDutyPassengerPhone(b.customerPhone);
    const v = vehicles.find((x) => x.id === b.allocatedVehicleId);
    setDutyOpeningKm(v ? String(v.currentOdometer) : '');
    setShowDutySlipModal(true);
  };

  const handleCreateDutySlip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocatingBooking) return;

    await DispatchService.createDutySlip(allocatingBooking.id, {
      reportingTime: dutyReportingTime,
      openingKm: parseFloat(dutyOpeningKm) || 0,
      openingTime: dutyReportingTime,
      passengerName: dutyPassengerName,
      passengerPhone: dutyPassengerPhone,
    });

    setShowDutySlipModal(false);
    await loadData();
    if (onNavigateToTripPlanning) {
      onNavigateToTripPlanning();
    }
  };

  // Billing a booking opens Quick Invoice filled in from the booking and its quote (a real numbered invoice)
  const [invoiceDraft, setInvoiceDraft] = useState<BookingInvoiceDraft | null>(null);
  const handleConvertToInvoice = async (b: Booking) => {
    try {
      setInvoiceDraft(await DispatchService.buildBookingInvoiceDraft(b.id));
    } catch (err: any) {
      alert(err.message);
    }
  };

  const hasAvoidFlag = resurfacedFlags.some((f) => f.severity === 'avoid');

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="bg-card border border-line p-5 rounded-xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-heading font-bold text-ink flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-brand" />
            Confirmed Bookings &amp; Vehicle Dispatch
          </h2>
          <p className="text-xs text-ink-soft mt-1">
            Assign vehicles and drivers with strict internal flag checks (caution alerts &amp; avoid blocks). Generate duty slips and convert to final invoices.
          </p>
        </div>

        <div className="text-xs font-semibold text-ink-soft bg-paper border border-line px-3 py-1.5 rounded-lg flex items-center gap-2">
          <span>Active Bookings:</span>
          <span className="font-mono text-ink font-bold">{bookings.length}</span>
        </div>
      </div>

      {/* Bookings list (requirements 4.1) */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label className="flex items-center gap-1.5">
          <span className="font-semibold text-ink-soft">Service</span>
          <select value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value as any)} className="border border-line rounded-lg px-2 py-1" aria-label="Filter by service">
            <option value="all">All services</option>
            {(Object.keys(SERVICE_TYPE_LABELS) as ServiceType[]).map((t) => (
              <option key={t} value={t}>
                {SERVICE_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          <span className="font-semibold text-ink-soft">Vehicle</span>
          <select value={vehicleFilter} onChange={(e) => setVehicleFilter(e.target.value)} className="border border-line rounded-lg px-2 py-1" aria-label="Filter by vehicle name">
            <option value="all">All bookings</option>
            <option value="assigned">On the road (vehicle assigned)</option>
            <option value="unassigned">Unassigned</option>
            {vehicleNames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="bg-card border border-line rounded-xl overflow-x-auto shadow-xs">
        <table className="min-w-full divide-y divide-line text-xs">
          <thead className="bg-paper text-ink-soft font-semibold uppercase">
            <tr>
              <th className="px-4 py-3 text-left">Booking ID</th>
              <th className="px-4 py-3 text-left">Guest / company</th>
              <th className="px-4 py-3 text-left">Customer type</th>
              <th className="px-4 py-3 text-left">
                <button type="button" onClick={() => toggleSort('pickup')} className="uppercase font-semibold">
                  Pickup date &amp; time {sortKey === 'pickup' ? (sortAsc ? '▲' : '▼') : ''}
                </button>
              </th>
              <th className="px-4 py-3 text-left">
                <button type="button" onClick={() => toggleSort('vehicle')} className="uppercase font-semibold">
                  Vehicle name {sortKey === 'vehicle' ? (sortAsc ? '▲' : '▼') : ''}
                </button>
              </th>
              <th className="px-4 py-3 text-left">Driver</th>
              <th className="px-4 py-3 text-right">Total &amp; advance</th>
              <th className="px-4 py-3 text-center">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visibleBookings.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-ink-soft">
                  No bookings match. Bookings are created when a guest accepts a quotation.
                </td>
              </tr>
            ) : (
              visibleBookings.map((b) => (
                <tr key={b.id} className="hover:bg-paper/50">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-mono font-bold text-brand">{b.bookingNumber}</div>
                    <div className="text-[10px] text-ink-faint mt-0.5">{b.supplierName}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-ink flex items-center gap-1.5">
                      {b.customerName}
                      {b.serviceType && b.serviceType !== 'taxi' && <ServiceBadge type={b.serviceType} />}
                    </div>
                    {b.customerPhone && (
                      <div className="text-[11px] text-ink-soft flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-ink-faint" />
                        {b.customerPhone}
                      </div>
                    )}
                    <div className="text-[11px] text-ink-faint truncate max-w-[220px]">
                      {b.pickupAddress} &rarr; {b.destination}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {b.customerType ? CUSTOMER_TYPE_LABELS[b.customerType] : '—'}
                    {b.agentName && <div className="text-[10px] text-ink-faint">via {b.agentName}</div>}
                    {b.referrerName && <div className="text-[10px] text-ink-faint">referred by {b.referrerName}</div>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-ink-faint" />
                      {fmtPickup(b.pickupDateTime)}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {vehicleNameOf(b) ? (
                      <span className="font-semibold text-ink flex items-center gap-1">
                        <Car className="w-3.5 h-3.5 text-brand" />
                        {vehicleNameOf(b)}
                      </span>
                    ) : (
                      <span className="text-ink-faint">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {b.allocatedDriverName ? (
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3 text-ink-faint" />
                        {b.allocatedDriverName}
                      </span>
                    ) : null}
                    {b.allocatedDriverName && (() => {
                      const drv = drivers.find((d) => d.id === b.allocatedDriverId);
                      const pay = drv ? driverTripPay(drv, b.agreedEstimatedTotal) : null;
                      return pay != null ? (
                        <span className="block text-[10px] text-ink-faint">Driver pay ₹{pay.toLocaleString('en-IN')} ({drv!.payPercent}%)</span>
                      ) : null;
                    })()}
                    {!b.allocatedDriverName ? (
                      <span className="text-ink-faint">—</span>
                    ) : null}
                    {b.overrideReason && (
                      <span className="inline-block mt-1 text-[10px] text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">Override logged</span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    <div className="font-mono font-bold text-ink">₹{b.agreedEstimatedTotal.toLocaleString('en-IN')}</div>
                    <div className="text-[11px] text-emerald-700 font-medium">
                      Adv: ₹{b.advanceAmountReceived.toLocaleString('en-IN')}
                      {b.advancePaymentMode ? ` (${b.advancePaymentMode})` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-center">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                        b.status === 'completed' ? 'bg-purple-100 text-purple-800' : b.status === 'dispatched' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {b.status}
                    </span>
                    {(() => {
                      const slip = (b as any).dutySlip;
                      if (!slip?.openingKm) return null;
                      return (
                        <div className="text-[10px] text-ink-soft mt-1 font-mono" title="Readings entered by the driver">
                          {slip.closingKm != null
                            ? `${slip.totalKmRun} km · ${slip.totalHours} h`
                            : `started ${slip.openingTime} · ${slip.openingKm} km`}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right space-x-2">
                    {b.status !== 'completed' && b.status !== 'cancelled' && (
                      <button
                        onClick={async () => {
                          if (!window.confirm(`Mark booking ${b.bookingNumber} as completed? ${b.referrerName ? `${b.referrerName}'s reward becomes payable.` : ''}`)) return;
                          try {
                            await DispatchService.markBookingCompleted(b.id);
                            await loadData();
                          } catch (err: any) {
                            window.alert(err?.message || 'Could not mark the booking completed.');
                          }
                        }}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-paper border border-line text-ink hover:border-brand"
                      >
                        Mark completed
                      </button>
                    )}
                    {b.status !== 'completed' && (
                      <button onClick={() => handleOpenAllocate(b)} className="px-2.5 py-1 text-xs font-semibold rounded bg-paper border border-line text-ink hover:border-brand">
                        {vehicleNameOf(b) ? 'Re-assign' : 'Assign vehicle'}
                      </button>
                    )}
                    {b.allocatedVehiclePlate && !b.dutySlipId && (
                      <button onClick={() => handleOpenDutySlipModal(b)} className="px-2.5 py-1 text-xs font-semibold rounded bg-brand-tint text-brand-dark hover:bg-brand hover:text-white">
                        Duty slip
                      </button>
                    )}
                    {!b.invoiceId ? (
                      b.status !== 'cancelled' && (
                        <button onClick={() => handleConvertToInvoice(b)} className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-700 text-white hover:bg-emerald-800 shadow-xs">
                          Issue invoice
                        </button>
                      )
                    ) : (
                      <span className="text-[11px] text-purple-700 font-semibold font-mono" title="Invoiced — see Receivables">
                        Invoice {(b as any).invoiceNumber || ''}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Fleet Allocation Modal with Flag Resurfacing */}
      {showAllocateModal && allocatingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-line max-w-lg w-full p-6 space-y-4 text-xs">
            <h3 className="text-base font-bold text-ink flex items-center gap-2">
              <Car className="w-5 h-5 text-brand" />
              Allocate Vehicle &amp; Driver for Booking {allocatingBooking.bookingNumber}
            </h3>

            {allocationError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>{allocationError}</div>
              </div>
            )}

            <form onSubmit={handleConfirmAllocation} className="space-y-4">
              <div>
                <label className="block font-semibold text-ink mb-1">Select Fleet Vehicle</label>
                <VehiclePicker
                  vehicles={vehicles}
                  value={selectedVehicleId}
                  onChange={setSelectedVehicleId}
                  emptyLabel="Pick: type model, e.g. Ertiga"
                  note={(v) => (v.ownership === 'hired' ? 'hired' : '')}
                  blocked={(v) => blockedWhy(v.vendorId)}
                  className="w-full px-3 py-2 border border-line rounded-lg font-semibold text-ink focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-ink mb-1">Select Driver</label>
                <select
                  value={selectedDriverId}
                  onChange={(e) => setSelectedDriverId(e.target.value)}
                  className="w-full px-3 py-2 border border-line rounded-lg font-semibold text-ink focus:border-brand focus:outline-none"
                >
                  <option value="">— pick a driver —</option>
                  {drivers.map((d) => {
                    const check = driverAssignability(d);
                    return (
                      <option key={d.id} value={d.id} disabled={!check.assignable || Boolean(blockedWhy(d.vendorId))}>
                        {d.name}
                        {blockedWhy(d.vendorId) ? ' (vendor blocked)' : ''}
                        {d.locationOfOperation ? ` · ${d.locationOfOperation}` : ''}
                        {d.driverType !== 'permanent' ? ` · ${d.driverType.replace('_', '-')}` : ''}
                        {!check.assignable ? ` — ${check.reason}` : check.needsCloserReview ? ' — police clearance under review' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* INTERNAL FLAGS RESURFACING PANEL */}
              {resurfacedFlags.length > 0 && (
                <div className="p-3.5 bg-paper rounded-xl border border-line space-y-2">
                  <div className="font-bold text-ink flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    Internal Staff Notes &amp; Caution Flags Resurfaced:
                  </div>
                  <div className="space-y-2">
                    {resurfacedFlags.map((flag) => (
                      <div
                        key={flag.id}
                        className={`p-2.5 rounded-lg border text-[11px] ${
                          flag.severity === 'avoid'
                            ? 'bg-rose-50 border-rose-200 text-rose-900'
                            : flag.severity === 'caution'
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-blue-50 border-blue-200 text-blue-900'
                        }`}
                      >
                        <div className="font-bold flex items-center justify-between">
                          <span>{flag.title}</span>
                          <span className="uppercase text-[9px] px-1.5 py-0.2 rounded font-mono font-bold bg-white/70">
                            {flag.severity}
                          </span>
                        </div>
                        <div className="text-[10px] mt-0.5 opacity-90">{flag.description}</div>
                      </div>
                    ))}
                  </div>

                  {hasAvoidFlag && (
                    <div className="pt-2">
                      <label className="block font-bold text-rose-800 mb-1">
                        Administrative Override Reason (Mandatory to override AVOID flag):
                      </label>
                      <input
                        type="text"
                        required
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="State operational reason or management authorization..."
                        className="w-full px-2.5 py-1.5 border border-rose-300 rounded bg-white text-xs text-rose-900 focus:outline-none focus:border-rose-500"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => setShowAllocateModal(false)}
                  className="px-4 py-2 border border-line rounded-lg text-ink hover:bg-paper"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={hasAvoidFlag && !overrideReason.trim()}
                  className={`px-4 py-2 rounded-lg font-semibold text-white shadow-xs transition-colors ${
                    hasAvoidFlag && !overrideReason.trim()
                      ? 'bg-gray-400 cursor-not-allowed'
                      : 'bg-brand hover:bg-brand-dark'
                  }`}
                >
                  Confirm Allocation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Duty Slip Creation Modal */}
      {showDutySlipModal && allocatingBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-line max-w-md w-full p-6 space-y-4 text-xs">
            <h3 className="text-base font-bold text-ink flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-brand" />
              Generate Trip Duty Slip
            </h3>

            <form onSubmit={handleCreateDutySlip} className="space-y-3">
              <div>
                <label className="block font-semibold text-ink mb-1">Passenger Name</label>
                <input
                  type="text"
                  required
                  value={dutyPassengerName}
                  onChange={(e) => setDutyPassengerName(e.target.value)}
                  className="w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-ink mb-1">Passenger Phone</label>
                <input
                  type="text"
                  required
                  value={dutyPassengerPhone}
                  onChange={(e) => setDutyPassengerPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-ink mb-1">Reporting Time</label>
                  <input
                    type="time"
                    required
                    value={dutyReportingTime}
                    onChange={(e) => setDutyReportingTime(e.target.value)}
                    className="w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-ink mb-1">Opening Odometer (KM)</label>
                  <input
                    type="number"
                    required
                    value={dutyOpeningKm}
                    onChange={(e) => setDutyOpeningKm(e.target.value)}
                    className="w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => setShowDutySlipModal(false)}
                  className="px-4 py-2 border border-line rounded-lg text-ink hover:bg-paper"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand text-white rounded-lg font-semibold hover:bg-brand-dark shadow-xs"
                >
                  Generate Duty Slip
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {invoiceDraft && (
        <QuickInvoiceModal
          prefill={invoiceDraft}
          onClose={() => {
            setInvoiceDraft(null);
            loadData();
          }}
          onIssued={(invoiceId, invoiceNumber) => {
            DispatchService.markBookingInvoiced(invoiceDraft.bookingId, invoiceId, invoiceNumber)
              .then(loadData)
              .catch((e) => alert(`Invoice ${invoiceNumber} was issued but could not be linked to the booking: ${e.message}`));
          }}
          onInvoiceCreated={(id) => onNavigateToInvoice?.(id)}
        />
      )}
    </div>
  );
};
