import { storedInvoiceHtml, generateInvoiceHtml, StoredInvoiceForPrint } from '../services/invoiceHtml';
import { InvoiceService } from '../services/invoiceService';
import { MastersService } from '../services/mastersService';
import { ledgerService } from '../services/ledgerService';
import { supabase, isSupabaseConfigured } from './supabase';

/**
 * Opens the browser's print dialog for an invoice document (choose "Save as PDF" to download it).
 * The document is rendered from the snapshot locked in the database, so the PDF always matches
 * the issued amount. Printing uses a hidden frame, so pop-up blockers do not interfere.
 */
export function printHtmlDocument(html: string, title = 'Invoice'): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.title = title;
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(html);
  doc.close();
  const win = frame.contentWindow!;
  const go = () => {
    const prevTitle = document.title;
    document.title = title; // browsers use this as the default PDF file name
    win.focus();
    win.print();
    document.title = prevTitle;
    setTimeout(() => frame.remove(), 60_000);
  };
  if (doc.readyState === 'complete') setTimeout(go, 150);
  else frame.onload = () => setTimeout(go, 150);
}

export async function fetchStoredInvoice(invoiceId: string): Promise<StoredInvoiceForPrint> {
  if (!isSupabaseConfigured) throw new Error('Database not configured.');
  const { data, error } = await supabase
    .from('invoices')
    .select('invoice_number, issue_date, due_date, total_amount, snapshot_json, contract_id, period_from')
    .eq('id', invoiceId)
    .single();
  if (error || !data) throw new Error(error?.message || 'Invoice not found.');
  return data as StoredInvoiceForPrint;
}

/**
 * Invoices loaded into the database without a snapshot (the original paper invoices) are rebuilt from the
 * contract and ledger, but only when the rebuilt total equals the stored total, so the print can never
 * show a different amount from the books.
 */
async function rebuildWithoutSnapshot(inv: any): Promise<string> {
  if (!inv.contract_id || !inv.period_from) throw new Error(`Invoice ${inv.invoice_number} has no stored copy to print.`);
  const month = String(inv.period_from).slice(0, 7);
  await MastersService.loadBillingData(inv.contract_id);
  await ledgerService.fetchEntriesFromDb(inv.contract_id, month);
  const stored = Number(inv.total_amount);
  for (const legacyMode of [false, true]) {
    const r = InvoiceService.getReviewDetails(inv.contract_id, month, {
      legacyMode,
      invoiceNumber: inv.invoice_number,
      invoiceDateIso: inv.issue_date || undefined,
    });
    if (r.rendered.totalAmount === stored) return generateInvoiceHtml(r.rendered, r.annexure.entries, r.annexure.ledgerMeta);
  }
  throw new Error(
    `Invoice ${inv.invoice_number} has no stored copy, and rebuilding it from today's contract and ledger does not give the stored ₹${stored.toLocaleString('en-IN')}. It cannot be reprinted safely.`
  );
}

export async function storedOrRebuiltInvoiceHtml(inv: any): Promise<string> {
  return inv.snapshot_json ? storedInvoiceHtml(inv) : rebuildWithoutSnapshot(inv);
}

/** Print / save as PDF the invoice exactly as it was issued. */
export async function printStoredInvoice(invoiceId: string): Promise<void> {
  const inv = await fetchStoredInvoice(invoiceId);
  printHtmlDocument(await storedOrRebuiltInvoiceHtml(inv), `Invoice_${inv.invoice_number}`);
}
