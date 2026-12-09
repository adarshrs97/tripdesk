/**
 * Regenerates the two reference invoices through the same code path the app uses
 * (InvoiceService → template renderer → Format A / Format B layout → PDF), so the
 * output can be compared side by side with the samples in /reference.
 *
 *   npx tsx scripts/generate_pilot_pdfs.ts
 *
 * No letterhead, bank or tax data is hard-coded here: everything comes from the
 * supplier profiles, customer and contract masters, and the Daily Trip Ledger.
 */
import * as path from 'path';
import * as fs from 'fs';
import { InvoiceService } from '../src/services/invoiceService';
import { ledgerService } from '../src/services/ledgerService';
import { MastersService } from '../src/services/mastersService';
import { generateInvoicePdf } from '../src/services/pdfGenerator';
import { DayLedgerEntry, parseHHMM } from '../src/engine';

const VTL_CONTRACT = 'b0000000-0000-0000-0000-000000000001';
const SCHOOL_CONTRACT = 'b0000000-0000-0000-0000-000000000002';

// The eight lines legible on page 1 of the StarCiti → Global Public School invoice photo.
// Hours are written HH.MM on paper ("12.15" = 12 h 15 min). Vehicle names are not on the photo.
const SCHOOL_AUG_2026_PAGE1: DayLedgerEntry[] = [
  { date: '2026-08-01', dayStatus: 'RUN', vehicleType: 'Sedan', usedKm: 82, durationMinutes: parseHHMM('10.00') },
  { date: '2026-08-03', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 1', usedKm: 80, durationMinutes: parseHHMM('12.15') },
  { date: '2026-08-03', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 2', usedKm: 84, durationMinutes: parseHHMM('11.00') },
  { date: '2026-08-04', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 1', usedKm: 80, durationMinutes: parseHHMM('11.45') },
  { date: '2026-08-04', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 2', usedKm: 90, durationMinutes: parseHHMM('10.15') },
  { date: '2026-08-05', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 1', usedKm: 80, durationMinutes: parseHHMM('10.30') },
  { date: '2026-08-05', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 2', usedKm: 80, durationMinutes: parseHHMM('10.00') },
  { date: '2026-08-05', dayStatus: 'RUN', vehicleType: 'Sedan', vehicleSlot: 'Vehicle 1', usedKm: 80, durationMinutes: parseHHMM('12.30') },
];

async function main() {
  const outDir = path.resolve(process.cwd(), 'out');
  fs.mkdirSync(outDir, { recursive: true });

  // ---- Format A: VTL August 2026 (reference invoice 108190, dated 31 August 2026) ----
  // legacyMode reproduces the paper sheet's "9.45 × 150" so the totals can be compared 1:1.
  for (const legacy of [true, false]) {
    const vtl = InvoiceService.getReviewDetails(VTL_CONTRACT, '2026-08', {
      legacyMode: legacy,
      invoiceNumber: '108190',
      invoiceDateIso: '2026-08-31',
    });
    const term = MastersService.getTermsForDateSync(VTL_CONTRACT, '2026-08-01');
    const file = path.join(outDir, legacy ? 'Invoice_VTL_August_2026_as_paper.pdf' : 'Invoice_VTL_August_2026.pdf');
    await generateInvoicePdf(vtl.rendered, {
      outputPath: file,
      annexureEntries: ledgerService.getEntries(VTL_CONTRACT, '2026-08'),
      ledgerMeta: {
        issuerHeader: 'M/S City Tours & Travels',
        title: 'VTL Log Book - Aug 1st till 31st Aug 2026',
        includedMinutesPerDay: (term?.includedHoursPerDay ?? 12) * 60,
        nightBataRate: term?.nightBata ?? 0,
        outstationBataRate: term?.outstationBata ?? 0,
      },
    });
    console.log(`✓ Format A ${legacy ? '(paper decimal-hours)' : '(minute-accurate)'}: ₹${vtl.rendered.totalAmount} → ${file}`);
  }

  // ---- Format B: StarCiti Group → Global Public School (reference invoice-106562, 3 Sep 2026) ----
  ledgerService.replaceEntries(SCHOOL_CONTRACT, '2026-08', SCHOOL_AUG_2026_PAGE1);
  const school = InvoiceService.getReviewDetails(SCHOOL_CONTRACT, '2026-08', {
    invoiceNumber: 'invoice-106562',
    invoiceDateIso: '2026-09-03',
  });
  const schoolFile = path.join(outDir, 'Invoice_Global_Public_School_August_2026.pdf');
  await generateInvoicePdf(school.rendered, { outputPath: schoolFile });
  console.log(`✓ Format B (page-1 lines): ₹${school.rendered.totalAmount} → ${schoolFile}`);
}

main().catch((err) => {
  console.error('Error generating PDFs:', err);
  process.exit(1);
});
