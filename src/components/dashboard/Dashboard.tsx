import React, { useEffect, useState } from 'react';
import { ViewId } from '../../types';
import { useSuppliers } from '../../context/SupplierContext';
import { useAuth } from '../../context/AuthContext';
import { QuickInvoiceModal } from '../billing/QuickInvoiceModal';
import { TrendingUp, Receipt, AlertTriangle, Car, Clock, CheckCircle2, FileText, Plus, CalendarCheck } from 'lucide-react';
import { MastersService, Contract, Customer, Vehicle } from '../../services/mastersService';
import { ledgerService } from '../../services/ledgerService';
import { InvoiceService } from '../../services/invoiceService';
import { NotificationService } from '../../services/notificationService';
import { DispatchService } from '../../services/dispatchService';
import { DayLedgerEntry, formatMinutesToHM } from '../../engine';

interface DashboardProps {
  onNavigate: (view: ViewId) => void;
}

interface ContractSnapshot {
  contract: Contract;
  customer?: Customer;
  month: string;
  entries: DayLedgerEntry[];
  expected: number;
  kmUsed: number;
  runDays: number;
  extraMinutes: number;
  kmGaps: string[];
}

interface Attention {
  key: string;
  title: string;
  tag: string;
  tone: 'red' | 'amber' | 'green';
  text: string;
  action: string;
  view: ViewId;
}

const inr = (n: number) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Most recent month (this month back 12) that has ledger rows for the contract. */
async function latestLedgerMonth(contractId: string): Promise<{ month: string; entries: DayLedgerEntry[] } | null> {
  const d = new Date();
  for (let i = 0; i < 18; i++) {
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const entries = await ledgerService.fetchEntriesFromDb(contractId, ym);
    if (entries.length > 0) return { month: ym, entries };
    d.setMonth(d.getMonth() - 1);
  }
  return null;
}

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { activeSupplier } = useSuppliers();
  const { currentUser } = useAuth();
  const [isQuickInvoiceOpen, setIsQuickInvoiceOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [snapshots, setSnapshots] = useState<ContractSnapshot[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [attention, setAttention] = useState<Attention[]>([]);
  const [openQuotes, setOpenQuotes] = useState(0);
  const [onRoad, setOnRoad] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [contracts, customers, vehicleList, quotes, bookings] = await Promise.all([
        MastersService.getContracts(),
        MastersService.getCustomers(),
        MastersService.getVehicles(),
        DispatchService.getQuotes(),
        DispatchService.getBookings(),
      ]);
      await Promise.all(contracts.map((c) => MastersService.getContractTerms(c.id)));

      const snaps: ContractSnapshot[] = [];
      for (const contract of contracts.filter((c) => c.status !== 'terminated')) {
        const latest = await latestLedgerMonth(contract.id);
        if (!latest) {
          snaps.push({ contract, customer: customers.find((c) => c.id === contract.customerId), month: '', entries: [], expected: 0, kmUsed: 0, runDays: 0, extraMinutes: 0, kmGaps: [] });
          continue;
        }
        const review = InvoiceService.getReviewDetails(contract.id, latest.month);
        const calc = review.calculation || {};
        const gaps = ledgerService
          .detectAnomalies(contract.id, latest.month)
          .filter((a) => /gap|continuity/i.test(`${a.type} ${a.description}`))
          .map((a) => `${a.entryDate.slice(8)}/${a.entryDate.slice(5, 7)}`);
        snaps.push({
          contract,
          customer: customers.find((c) => c.id === contract.customerId),
          month: latest.month,
          entries: latest.entries,
          expected: review.rendered.totalAmount,
          kmUsed: Number(calc.totalKmUsed ?? latest.entries.reduce((s, e) => s + (e.usedKm || 0), 0)),
          runDays: latest.entries.filter((e) => e.dayStatus === 'RUN' || e.dayStatus === 'SUBSTITUTE').length,
          extraMinutes: Number(calc.totalExtraMinutes ?? 0),
          kmGaps: gaps,
        });
      }

      // Same live checks as the header bell, so both always agree
      const notes = await NotificationService.getNotifications();
      const items: Attention[] = notes
        .filter((n) => n.dashboard)
        .map((n) => ({ key: n.id, title: n.title, tag: n.tag, tone: n.tone === 'blue' ? 'amber' : n.tone, text: n.text, action: n.action, view: n.view }));
      const waiting = quotes.filter((q) => q.status === 'sent' || q.status === 'viewed');

      if (cancelled) return;
      setSnapshots(snaps);
      setVehicles(vehicleList);
      setAttention(items);
      setOpenQuotes(waiting.length);
      setOnRoad(bookings.filter((b) => b.status === 'dispatched' || b.status === 'running').length);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const billed = snapshots.filter((s) => s.month);
  const totalExpected = billed.reduce((s, x) => s + x.expected, 0);
  const primary = billed.find((s) => s.contract.billingStyle !== 'format_b') || billed[0];
  const perTrip = billed.find((s) => s.contract.billingStyle === 'format_b');
  const toneCls = { red: 'bg-red-tint text-red', amber: 'bg-amber-tint text-amber-ink', green: 'bg-emerald-100 text-emerald-800' };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="bg-card border border-line p-5 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs px-2 py-0.5 rounded-full bg-brand-tint text-brand font-semibold">Live operations</span>
          </div>
          <h2 className="text-xl font-heading font-bold text-ink mt-1">Welcome back, {currentUser?.name || 'User'}</h2>
          <p className="text-xs text-ink-soft mt-0.5">
            Active billing entity: <strong className="text-brand font-semibold">{activeSupplier.tradeName}</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsQuickInvoiceOpen(true)}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-brand text-white hover:bg-brand-dark transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" /> New invoice
          </button>
          <button onClick={() => onNavigate('quotes')} className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-paper border border-line text-ink hover:border-brand flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5" /> New quote
          </button>
          <button onClick={() => onNavigate('ledger')} className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-paper border border-line text-ink hover:border-brand flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Daily ledger
          </button>
          <button onClick={() => onNavigate('invoices')} className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-paper border border-line text-ink hover:border-brand flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5" /> Month close
          </button>
        </div>
      </div>

      {isQuickInvoiceOpen && <QuickInvoiceModal onClose={() => setIsQuickInvoiceOpen(false)} onInvoiceCreated={() => onNavigate('receivables')} />}

      <div className="bg-amber-tint/40 border border-amber/30 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-amber-ink font-heading font-bold text-sm">
          <AlertTriangle className="w-4 h-4 text-amber" /> Needs your attention
        </div>
        {loading ? (
          <p className="text-xs text-ink-soft">Checking receivables, contracts, ledger and fleet…</p>
        ) : attention.length === 0 ? (
          <p className="text-xs text-ink-soft">Nothing needs attention right now.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-xs">
            {attention.map((a) => (
              <div key={a.key} className="bg-white p-3 rounded-lg border border-amber/20 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 font-semibold text-ink">
                    <span>{a.title}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold whitespace-nowrap ${toneCls[a.tone]}`}>{a.tag}</span>
                  </div>
                  <p className="text-ink-soft mt-1">{a.text}</p>
                </div>
                <button onClick={() => onNavigate(a.view)} className="mt-2 text-brand font-semibold hover:underline text-[11px] text-left">
                  {a.action} &rarr;
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-card border border-line rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-ink-soft">
            <span>Expected billing (latest ledgers)</span>
            <TrendingUp className="w-4 h-4 text-brand" />
          </div>
          <div className="text-2xl font-heading font-bold text-ink mt-2">{loading ? '…' : inr(totalExpected)}</div>
          <div className="text-[11px] text-ink-soft mt-1">
            {billed.map((s) => `${(s.customer?.name || s.contract.agreementNo).split(' ').slice(0, 2).join(' ')} ${inr(s.expected)}`).join(' · ') || '—'}
          </div>
        </div>
        <div className="bg-card border border-line rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-ink-soft">
            <span>{primary ? `${(primary.customer?.name || '').split(' ').slice(0, 2).join(' ')} — ${monthLabel(primary.month)}` : 'Monthly contract ledger'}</span>
            <Car className="w-4 h-4 text-brand" />
          </div>
          <div className="text-2xl font-heading font-bold text-ink mt-2">{primary ? `${primary.kmUsed.toLocaleString('en-IN')} KM` : '—'}</div>
          <div className="text-[11px] text-ink-soft mt-1">
            {primary ? `${primary.runDays} working days · ${formatMinutesToHM(primary.extraMinutes)} extra hours` : 'No ledger rows yet'}
          </div>
        </div>
        <div className="bg-card border border-line rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-ink-soft">
            <span>Usage-based (Format B) duties</span>
            <Receipt className="w-4 h-4 text-brand" />
          </div>
          <div className="text-2xl font-heading font-bold text-ink mt-2">{perTrip ? `${perTrip.runDays} vehicle-days` : '—'}</div>
          <div className="text-[11px] text-ink-soft mt-1">{perTrip ? `${perTrip.customer?.name} · ${inr(perTrip.expected)}` : 'No itemised ledger rows yet'}</div>
        </div>
        <div className="bg-card border border-line rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-ink-soft">
            <span>Fleet & sales</span>
            <CalendarCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-heading font-bold text-ink mt-2">
            {onRoad} / {vehicles.filter((v) => v.isActive).length} on the road
          </div>
          <div className="text-[11px] text-ink-soft mt-1">{openQuotes} quote(s) awaiting the customer</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card border border-line rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-bold text-sm text-ink flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand" /> Contracts &amp; rate cards
            </h3>
            <button onClick={() => onNavigate('customers')} className="text-xs text-brand hover:underline font-semibold">
              View all &rarr;
            </button>
          </div>
          <div className="space-y-3">
            {snapshots.length === 0 && <p className="text-xs text-ink-soft">{loading ? 'Loading…' : 'No contracts yet.'}</p>}
            {snapshots.map((s) => {
              const term = MastersService.getTermsForDateSync(s.contract.id, s.month ? `${s.month}-01` : today());
              const rc = MastersService.getRateCardSync(s.contract.id);
              const isA = s.contract.billingStyle ? s.contract.billingStyle === 'format_a' : s.contract.pricingModel === 'monthly_fixed';
              return (
                <div key={s.contract.id} className="p-3.5 bg-paper rounded-xl border border-line flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-ink">{s.customer?.name || s.contract.agreementNo}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${isA ? 'bg-brand-tint text-brand' : 'bg-amber-tint text-amber-ink'}`}>
                        {isA ? 'Format A · monthly' : 'Format B · itemised'}
                      </span>
                    </div>
                    <p className="text-xs text-ink-soft mt-1">
                      {s.contract.serviceDescription || s.contract.vehicleTypeNeeded || s.contract.contractKind.replace(/_/g, ' ')} · Agr {s.contract.agreementNo}
                    </p>
                    <div className="text-[11px] text-ink-faint mt-1.5 flex flex-wrap gap-x-3">
                      {isA && term ? (
                        <>
                          <span>
                            Fixed <strong>{inr(term.fixedAmount)}</strong> ({term.includedKm} KM / {term.includedHoursPerDay}h day)
                          </span>
                          <span>Extra KM <strong>₹{term.extraKmRate}</strong></span>
                          <span>Extra hr <strong>₹{term.extraHourRate}</strong></span>
                        </>
                      ) : rc ? (
                        <>
                          <span>
                            Base <strong>{inr(rc.baseAmount)}</strong> ({rc.includedKm} KM / {rc.includedHours}h)
                          </span>
                          <span>Extra KM <strong>₹{rc.extraKmRate}</strong></span>
                          <span>Extra hr <strong>₹{rc.extraHourRate}</strong></span>
                        </>
                      ) : (
                        <span className="text-amber-700">No rate card in force</span>
                      )}
                    </div>
                  </div>
                  <button onClick={() => onNavigate('invoices')} className="px-2.5 py-1.5 text-xs font-semibold rounded bg-white border border-line text-brand hover:border-brand shrink-0">
                    Bill month
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-card border border-line rounded-xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-bold text-sm text-ink flex items-center gap-2">
              <Clock className="w-4 h-4 text-brand" /> {primary ? `${monthLabel(primary.month)} ledger — latest days` : 'Daily ledger'}
            </h3>
            <button onClick={() => onNavigate('ledger')} className="text-xs text-brand hover:underline font-semibold">
              Full grid &rarr;
            </button>
          </div>
          {primary ? (
            <div className="overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-line text-ink-faint font-semibold text-[11px]">
                    <th className="py-2 px-2">Date</th>
                    <th className="py-2 px-2">Vehicle</th>
                    <th className="py-2 px-2">Driver</th>
                    <th className="py-2 px-2 text-right">KM</th>
                    <th className="py-2 px-2 text-right">Hours</th>
                    <th className="py-2 px-2">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {primary.entries.slice(-7).map((e, i) => {
                    const run = e.dayStatus === 'RUN' || e.dayStatus === 'SUBSTITUTE';
                    return (
                      <tr key={`${e.date}-${i}`} className={run ? '' : 'text-ink-faint bg-paper/40'}>
                        <td className="py-2 px-2 font-mono">{e.date.split('-').reverse().join('/')}</td>
                        {run ? (
                          <>
                            <td className="py-2 px-2 font-mono">{e.vehiclePlate || '—'}</td>
                            <td className="py-2 px-2">{e.driverName || '—'}</td>
                            <td className="py-2 px-2 text-right font-mono">{e.usedKm ?? 0}</td>
                            <td className="py-2 px-2 text-right font-mono">{e.durationMinutes ? formatMinutesToHM(e.durationMinutes) : '—'}</td>
                            <td className="py-2 px-2 truncate max-w-[140px]">{e.remarks || ''}</td>
                          </>
                        ) : (
                          <td className="py-2 px-2" colSpan={5}>
                            {e.dayStatus === 'SUNDAY' ? 'Sunday' : e.dayStatus === 'HOLIDAY' ? `Holiday${e.remarks && !/^holiday$/i.test(e.remarks) ? ` (${e.remarks})` : ''}` : e.dayStatus.replace('_', ' ').toLowerCase()}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="pt-2 border-t border-line text-xs text-ink-soft">
                Month total: <strong>{primary.kmUsed.toLocaleString('en-IN')} KM</strong> · <strong>{formatMinutesToHM(primary.extraMinutes)}</strong> extra hours ·{' '}
                {primary.entries.length} of {Number(new Date(Number(primary.month.slice(0, 4)), Number(primary.month.slice(5)), 0).getDate())} days logged
              </div>
            </div>
          ) : (
            <p className="text-xs text-ink-soft flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> {loading ? 'Loading…' : 'No ledger rows logged yet.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
