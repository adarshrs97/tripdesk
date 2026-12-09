// Live notifications for the header bell and the Dashboard "Needs your attention" feed.
// Everything is computed from real records; nothing is seeded.
import { ViewId } from '../types';
import { MastersService, driverAssignability } from './mastersService';
import { DispatchService } from './dispatchService';
import { ComplianceService } from './complianceService';
import { ledgerService } from './ledgerService';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export type NotificationTone = 'red' | 'amber' | 'green' | 'blue';

export interface AppNotification {
  /** Stable id: the same situation keeps the same id, so "read" survives a refresh. */
  id: string;
  title: string;
  tag: string;
  tone: NotificationTone;
  text: string;
  action: string;
  view: ViewId;
  /** Shown on the Dashboard feed too (the bell shows everything). */
  dashboard: boolean;
}

const inr = (n: number) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const todayIso = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000);

async function latestLedgerMonth(contractId: string): Promise<string | null> {
  const d = new Date();
  for (let i = 0; i < 6; i++) {
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const rows = await ledgerService.fetchEntriesFromDb(contractId, ym);
    if (rows.length > 0) return ym;
    d.setMonth(d.getMonth() - 1);
  }
  return null;
}

export const NotificationService = {
  async getNotifications(): Promise<AppNotification[]> {
    const items: AppNotification[] = [];
    const today = todayIso();
    const [contracts, customers, drivers, quotes, bookings] = await Promise.all([
      MastersService.getContracts(),
      MastersService.getCustomers(),
      MastersService.getDrivers(),
      DispatchService.getQuotes(),
      DispatchService.getBookings(),
    ]);
    const custName = (id?: string) => customers.find((c) => c.id === id)?.name || 'Customer';

    // 1. Overdue invoices (Receivables)
    if (isSupabaseConfigured) {
      try {
        const [{ data: invs }, { data: pays }] = await Promise.all([
          supabase.from('invoices').select('id, invoice_number, customer_id, total_amount, due_date, status, bill_to:snapshot_json->customer'),
          supabase.from('payments').select('invoice_id, amount_received, tds_deducted'),
        ]);
        const paid = new Map<string, number>();
        for (const p of pays || []) paid.set(p.invoice_id, (paid.get(p.invoice_id) || 0) + Number(p.amount_received || 0) + Number(p.tds_deducted || 0));
        for (const i of invs || []) {
          if (i.status === 'cancelled') continue;
          const bal = Number(i.total_amount || 0) - (paid.get(i.id) || 0);
          if (bal > 0.5 && i.due_date && i.due_date < today) {
            items.push({
              id: `overdue-${i.id}`,
              title: 'Payment overdue',
              tag: `${daysBetween(today, i.due_date)} DAYS`,
              tone: 'red',
              text: `${i.customer_id ? custName(i.customer_id) : (i as any).bill_to?.name || 'One-time customer'} — invoice ${i.invoice_number}, ${inr(bal)} outstanding since ${i.due_date}.`,
              action: 'Collect / send reminder',
              view: 'receivables',
              dashboard: true,
            });
          }
        }
      } catch {
        /* offline */
      }
    }

    // 2. Contract expiry / renewal (alerts ahead of the end date)
    for (const c of contracts) {
      if (c.status === 'terminated' || c.validTo >= '2099-01-01') continue;
      const left = daysBetween(c.validTo, today);
      const window = 30;
      if (c.status === 'renewal_pending' || left <= window) {
        items.push({
          id: `contract-${c.id}-${c.validTo}`,
          title: left < 0 ? 'Contract expired' : 'Contract renewal due',
          tag: left < 0 ? 'EXPIRED' : `${left} DAYS LEFT`,
          tone: left < 0 ? 'red' : 'amber',
          text: `${custName(c.customerId)} — agreement ${c.agreementNo} ${left < 0 ? 'ended' : 'ends'} on ${c.validTo}. Renew, revise or close it.`,
          action: 'Manage contract',
          view: 'customers',
          dashboard: true,
        });
      }
    }

    // 3. Odometer gaps on each contract's latest ledger month
    for (const c of contracts.filter((x) => x.status !== 'terminated')) {
      const ym = await latestLedgerMonth(c.id);
      if (!ym) continue;
      const gaps = ledgerService.detectAnomalies(c.id, ym).filter((a) => a.type === 'KM_GAP' && !ledgerService.isAnomalyAcknowledged(a.id));
      if (gaps.length > 0) {
        items.push({
          id: `gaps-${c.id}-${ym}-${gaps.length}`,
          title: 'Odometer gaps to review',
          tag: `${gaps.length} FLAGGED`,
          tone: 'amber',
          text: `${custName(c.customerId)} ledger (${ym}) — gaps on ${gaps.map((g) => g.entryDate.slice(8)).join(', ')}.`,
          action: 'Inspect ledger',
          view: 'ledger',
          dashboard: true,
        });
      }
    }

    // 4. Fleet documents
    try {
      const o = await ComplianceService.getFleetComplianceOverview();
      const { criticalAlerts: crit, warningAlerts: warn, missingDocsCount: missing } = o.metrics;
      if (crit + warn + missing > 0) {
        items.push({
          id: `compliance-${crit}-${warn}-${missing}`,
          title: 'Fleet documents',
          tag: crit > 0 ? `${crit} EXPIRED` : warn > 0 ? `${warn} DUE SOON` : `${missing} MISSING`,
          tone: crit > 0 ? 'red' : 'amber',
          text: `${crit} expired, ${warn} expiring soon, ${missing} expiry dates not entered (RC, insurance, pollution, permit, fitness, licences).`,
          action: 'Open compliance',
          view: 'compliance',
          dashboard: true,
        });
      }
    } catch {
      /* ignore */
    }

    // 5. Drivers: pending verification, temporary validity ending
    const pending = drivers.filter((d) => d.isActive && d.verificationStatus === 'pending_verification');
    if (pending.length > 0) {
      items.push({
        id: `drivers-pending-${pending.map((d) => d.id).join('.')}`,
        title: 'Drivers awaiting verification',
        tag: `${pending.length} PENDING`,
        tone: 'amber',
        text: `${pending.map((d) => d.name).join(', ')} can't be assigned until documents are cleared.`,
        action: 'Verify documents',
        view: 'fleet',
        dashboard: false,
      });
    }
    for (const d of drivers.filter((x) => x.driverType === 'temporary' && x.validTo)) {
      const left = daysBetween(d.validTo!, today);
      if (left >= 0 && left <= 3) {
        items.push({
          id: `temp-${d.id}-${d.validTo}`,
          title: 'Temporary driver expiring',
          tag: left === 0 ? 'TODAY' : `${left} DAYS`,
          tone: 'amber',
          text: `${d.name}'s validity ends on ${d.validTo}. Renew to keep assigning.`,
          action: 'Open driver',
          view: 'fleet',
          dashboard: false,
        });
      } else if (left < 0 && driverAssignability(d).assignable === false && d.verificationStatus === 'active') {
        // already expired: covered by the fleet screen, no repeat alert
      }
    }

    // 6. Sales: quotes about to expire, bookings without a vehicle
    for (const q of quotes.filter((x) => (x.status === 'sent' || x.status === 'viewed') && x.validUntil)) {
      const left = daysBetween(q.validUntil, today);
      if (left >= 0 && left <= 2) {
        items.push({
          id: `quote-${q.id}`,
          title: 'Quote expiring',
          tag: left === 0 ? 'TODAY' : `${left} DAYS`,
          tone: 'blue',
          text: `${q.quoteNumber} for ${q.customerName} expires on ${q.validUntil}. Follow up.`,
          action: 'Open quote',
          view: 'quotes',
          dashboard: false,
        });
      }
    }
    const unassigned = bookings.filter((b) => b.status === 'confirmed' && !b.allocatedVehicleId && b.pickupDateTime);
    for (const b of unassigned) {
      const left = daysBetween(b.pickupDateTime.slice(0, 10), today);
      if (left <= 2) {
        items.push({
          id: `booking-${b.id}`,
          title: 'Booking without a vehicle',
          tag: left <= 0 ? 'TODAY' : `IN ${left} DAYS`,
          tone: left <= 0 ? 'red' : 'amber',
          text: `${b.bookingNumber} — ${b.customerName}, pickup ${b.pickupDateTime.replace('T', ' ').slice(0, 16)}.`,
          action: 'Assign vehicle',
          view: 'bookings',
          dashboard: true,
        });
      }
    }

    // 7. Driver fuel entries held for review (4.9)
    if (isSupabaseConfigured) {
      try {
        const { data } = await supabase.from('fuel_expenses').select('id, status').in('status', ['submitted', 'held_from_settlement']);
        const n = (data || []).length;
        if (n > 0) {
          items.push({
            id: `fuel-${n}`,
            title: 'Fuel entries to review',
            tag: `${n} PENDING`,
            tone: 'amber',
            text: `${n} driver fuel entr${n === 1 ? 'y is' : 'ies are'} waiting for review before settlement.`,
            action: 'Review expenses',
            view: 'expenses',
            dashboard: true,
          });
        }
      } catch {
        /* ignore */
      }
    }

    const rank: Record<NotificationTone, number> = { red: 0, amber: 1, blue: 2, green: 3 };
    return items.sort((a, b) => rank[a.tone] - rank[b.tone]);
  },

  // Read state is a per-viewer convenience, kept in this browser only.
  readIds(userKey: string): Set<string> {
    try {
      return new Set(JSON.parse(localStorage.getItem(`starciti_read_notifications_${userKey}`) || '[]'));
    } catch {
      return new Set();
    }
  },

  saveReadIds(userKey: string, ids: Set<string>) {
    try {
      localStorage.setItem(`starciti_read_notifications_${userKey}`, JSON.stringify([...ids].slice(-500)));
    } catch {
      /* storage unavailable */
    }
  },
};
