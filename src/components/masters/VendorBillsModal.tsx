import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Vendor, MastersService, VENDOR_TYPE_LABELS } from '../../services/mastersService';
import { ComplianceService, ServiceLog, SERVICE_LOG_LABELS } from '../../services/complianceService';
import { AccountsService } from '../../services/accountsService';
import { VendorPayable } from '../../engine/accounts/types';
import { vehicleLabel } from '../common/vehicleSearch';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Maintenance bills and payables recorded against one service vendor, with totals. */
export const VendorBillsModal: React.FC<{ vendor: Vendor; onClose: () => void }> = ({ vendor, onClose }) => {
  const [logs, setLogs] = useState<ServiceLog[]>([]);
  const [payables, setPayables] = useState<VendorPayable[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([
      ComplianceService.getServiceLogs().catch(() => [] as ServiceLog[]),
      AccountsService.getVendorPayables().catch(() => [] as VendorPayable[]),
      MastersService.getVehicles().catch(() => [] as any[]),
    ]).then(([l, p, v]) => {
      setLogs(l.filter((x) => x.workshopVendorId === vendor.id));
      setPayables(p.filter((x) => x.vendorId === vendor.id));
      setVehicles(v);
      setLoaded(true);
    });
  }, [vendor.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const vehicleText = (id: string) => {
    const v = vehicles.find((x) => x.id === id);
    return v ? vehicleLabel(v) : '—';
  };
  const spent = logs.reduce((s, l) => s + l.amount, 0);
  const billed = payables.reduce((s, p) => s + p.amount, 0);
  const due = payables.reduce((s, p) => s + Math.max(0, p.amount - p.amountPaid), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={`Bills of ${vendor.name}`} className="bg-white rounded-2xl shadow-xl border border-line max-w-2xl w-full max-h-[90vh] flex flex-col text-xs">
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-line">
          <div>
            <h3 className="text-base font-bold text-ink">{vendor.name}</h3>
            <p className="text-ink-soft">{VENDOR_TYPE_LABELS[vendor.vendorType]} · bills and costs recorded against this vendor</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-ink-faint hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-4 space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-xl border border-line"><div className="text-ink-soft">Maintenance bills</div><div className="text-base font-bold font-mono">{inr(spent)}</div></div>
            <div className="p-3 rounded-xl border border-line"><div className="text-ink-soft">Other bills raised</div><div className="text-base font-bold font-mono">{inr(billed)}</div></div>
            <div className="p-3 rounded-xl border border-line"><div className="text-ink-soft">Still to pay</div><div className="text-base font-bold font-mono text-amber-700">{inr(due)}</div></div>
          </div>
          {!loaded && <p className="text-ink-soft">Loading…</p>}
          {loaded && logs.length === 0 && payables.length === 0 && (
            <p className="text-ink-soft">Nothing recorded yet. Pick this vendor by name when you add a maintenance cost (Fleet &amp; Drivers → Compliance Calendar) or a vendor bill (Accounts).</p>
          )}
          {logs.length > 0 && (
            <table className="w-full">
              <caption className="text-left font-bold text-ink mb-1">Maintenance &amp; repair costs</caption>
              <thead className="text-ink-soft"><tr><th className="text-left py-1">Date</th><th className="text-left">Vehicle</th><th className="text-left">Work</th><th className="text-right">Amount</th></tr></thead>
              <tbody className="divide-y divide-line">
                {logs.map((l) => (
                  <tr key={l.id}><td className="py-1 font-mono">{l.serviceDate}</td><td>{vehicleText(l.vehicleId)}</td><td>{SERVICE_LOG_LABELS[l.serviceType]}{l.notes ? ` · ${l.notes}` : ''}</td><td className="text-right font-mono">{inr(l.amount)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {payables.length > 0 && (
            <table className="w-full">
              <caption className="text-left font-bold text-ink mb-1">Bills (Accounts → Vendor payables)</caption>
              <thead className="text-ink-soft"><tr><th className="text-left py-1">Bill date</th><th className="text-left">Bill no</th><th className="text-left">Status</th><th className="text-right">Amount</th></tr></thead>
              <tbody className="divide-y divide-line">
                {payables.map((p) => (
                  <tr key={p.id}><td className="py-1 font-mono">{p.billDate}</td><td>{p.billNo || '—'}</td><td className="capitalize">{p.status.replace('_', ' ')}</td><td className="text-right font-mono">{inr(p.amount)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
