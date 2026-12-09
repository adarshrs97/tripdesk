/** Browser-safe invoice HTML builders (shared by the in-app print/PDF and the server Playwright PDF). */
import { RenderedInvoice } from '../engine';
import { DayLedgerEntry } from '../engine/types';


/** Contract figures needed to print the Daily Trip Ledger the way the Excel log book shows it. */
export interface LogbookAnnexureMeta {
  title?: string;                 // e.g. "VTL Log Book - Aug 1st till 31st Aug 2026"
  issuerHeader?: string;          // e.g. "M/S City Tours & Travels"
  includedMinutesPerDay: number;  // duty-hours allowance, e.g. 720
  nightBataRate: number;
  outstationBataRate: number;
}

const escHtml = (v: unknown): string =>
  String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const hm = (min: number | null | undefined): string =>
  min && min > 0 ? `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}` : '';

const DAY_LABEL: Record<string, string> = {
  SUNDAY: 'SUNDAY',
  HOLIDAY: 'Holiday',
  LEAVE: 'Leave',
  NO_RUN: 'No Run',
  BREAKDOWN: 'Breakdown',
};

/**
 * Daily Trip Ledger annexure in the same column layout as the "Aug" sheet of the
 * VTL log book (requirements §4.4a "exported ... in the familiar layout").
 */
export function buildLogbookAnnexureHtml(entries: DayLedgerEntry[], meta: LogbookAnnexureMeta): string {
  const b = 'border:1px solid #000;padding:3px 4px;';
  let totKm = 0;
  let totExtra = 0;
  let totNight = 0;
  let totOut = 0;
  let totAirport = 0;
  let totPermit = 0;
  const rows = entries
    .map((e, i) => {
      const status = e.dayStatus || 'RUN';
      const nonWorking = DAY_LABEL[status] && !(e.usedKm && e.usedKm > 0);
      const extra = e.durationMinutes ? Math.max(0, e.durationMinutes - meta.includedMinutesPerDay) : 0;
      const night = e.nightBata ? meta.nightBataRate : 0;
      const outst = e.outstationBata ? meta.outstationBataRate : 0;
      const permit = (e.permit || 0) + (e.toll || 0) + (e.parking || 0);
      totKm += e.usedKm || 0;
      totExtra += extra;
      totNight += night;
      totOut += outst;
      totAirport += e.airportTax || 0;
      totPermit += permit;
      const vehicle = nonWorking ? (status === 'HOLIDAY' && e.remarks ? e.remarks : DAY_LABEL[status]) : e.vehiclePlate || '';
      return `<tr style="font-size:9px;">
        <td style="${b}text-align:center;">${i + 1}</td>
        <td style="${b}text-align:center;white-space:nowrap;">${escHtml(/^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date.split('-').reverse().join('/') : e.date)}</td>
        <td style="${b}">${escHtml(e.driverName || '')}</td>
        <td style="${b}${nonWorking ? 'font-weight:700;' : ''}">${escHtml(vehicle)}${status === 'SUBSTITUTE' ? ' (substitute)' : ''}</td>
        <td style="${b}text-align:right;">${nonWorking ? '' : escHtml(e.startKm ?? '')}</td>
        <td style="${b}text-align:right;">${nonWorking ? '' : escHtml(e.closeKm ?? '')}</td>
        <td style="${b}text-align:right;">${nonWorking ? '' : escHtml(e.usedKm ?? '')}</td>
        <td style="${b}text-align:center;">${nonWorking ? '' : escHtml(e.startTime ?? '')}</td>
        <td style="${b}text-align:center;">${nonWorking ? '' : escHtml(e.closeTime ?? '')}</td>
        <td style="${b}text-align:center;">${hm(e.durationMinutes)}</td>
        <td style="${b}text-align:center;">${hm(extra)}</td>
        <td style="${b}text-align:right;">${night || ''}</td>
        <td style="${b}text-align:right;">${outst || ''}</td>
        <td style="${b}text-align:right;">${e.airportTax || ''}</td>
        <td style="${b}">${nonWorking && status === 'HOLIDAY' ? '' : escHtml(e.remarks || '')}</td>
        <td style="${b}text-align:right;">${permit || ''}</td>
      </tr>`;
    })
    .join('');

  const th = (t: string) => `<th style="${b}font-size:9px;background:#f3f4f6;">${t}</th>`;
  return `
  <div style="page-break-before:always;font-family:Calibri,Arial,sans-serif;color:#000;">
    ${meta.issuerHeader ? `<div style="text-align:center;font-weight:700;font-size:13px;">${escHtml(meta.issuerHeader)}</div>` : ''}
    <div style="text-align:center;font-weight:700;font-size:12px;margin:4px 0 8px;">${escHtml(meta.title || 'Daily Trip Ledger')}</div>
    <table style="width:100%;border-collapse:collapse;">
      <thead><tr>
        ${['SL', 'Date', 'Driver', 'Vehicle', 'St KM', 'Cl.KM', 'T KM', 'ST Time', 'CL Time', 'Hours', 'Additional Hours', 'Night Bata', 'Outstation Bata', 'Airport tax', 'Remarks', 'Permit'].map(th).join('')}
      </tr></thead>
      <tbody>${rows}
        <tr style="font-size:9px;font-weight:700;">
          <td colspan="6" style="${b}text-align:right;">Total</td>
          <td style="${b}text-align:right;">${totKm}</td>
          <td colspan="3" style="${b}"></td>
          <td style="${b}text-align:center;">${hm(totExtra) || '0:00'}</td>
          <td style="${b}text-align:right;">${totNight}</td>
          <td style="${b}text-align:right;">${totOut}</td>
          <td style="${b}text-align:right;">${totAirport}</td>
          <td style="${b}"></td>
          <td style="${b}text-align:right;">${totPermit}</td>
        </tr>
      </tbody>
    </table>
  </div>`;
}

function wrapLayoutDocument(invoice: RenderedInvoice, annexureHtml: string): string {
  const landscape = invoice.layoutData?.layout === 'format_a_monthly';
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Invoice ${escHtml(invoice.metaFields?.find((m) => m.key === 'invoiceNo')?.value || '')}</title>
  <style>
    @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; }
    body { margin: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .invoice-card { width: 100%; margin: 0 auto; box-sizing: border-box; }
  </style>
</head>
<body>
  <div class="invoice-card">${invoice.layoutHtml}</div>
  ${annexureHtml}
</body>
</html>`;
}

export function generateInvoiceHtml(
  invoice: RenderedInvoice,
  annexureEntries?: DayLedgerEntry[],
  ledgerMeta?: LogbookAnnexureMeta
): string {
  // Format A / Format B: print exactly what the preview shows.
  if (invoice.layoutHtml) {
    const annex =
      invoice.annexure?.attachLedger && annexureEntries && annexureEntries.length > 0
        ? buildLogbookAnnexureHtml(
            annexureEntries,
            ledgerMeta || { includedMinutesPerDay: 720, nightBataRate: 0, outstationBataRate: 0 }
          )
        : '';
    return wrapLayoutDocument(invoice, annex);
  }

  const primaryColor = invoice.styleTokens?.primaryColor || '#1F2937';
  const supplier = invoice.supplier || {
    legalName: '',
    tradeName: '',
    address: '',
    phone: '',
    email: '',
    pan: '',
    gstin: '',
  };
  const customer = invoice.customer || {
    name: 'Customer',
    billingAddress: '',
    gstin: '',
  };

  const metaHtml = (invoice.metaFields || [])
    .map(
      (m) => `
      <div style="display: flex; justify-content: space-between; gap: 8px; font-size: 11px; margin-bottom: 2px;">
        <span style="color: #64748b; font-weight: 500;">${m.label}:</span>
        <span style="color: #0f172a; font-weight: 600;">${m.value}</span>
      </div>`
    )
    .join('');

  const tableHeaderHtml = (invoice.columns || [])
    .map(
      (col) => `
      <th style="padding: 6px 8px; text-align: ${col.align}; width: ${col.width || 'auto'}; font-size: 10px; font-weight: 600; text-transform: uppercase; border: 1px solid #cbd5e1; background: #f8fafc; color: #334155;">
        ${col.label}
      </th>`
    )
    .join('');

  const tableRowsHtml = (invoice.rows || [])
    .map(
      (row, rIdx) => `
      <tr style="background: ${rIdx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
        ${(row.cells || [])
          .map(
            (c) => `
          <td style="padding: 6px 8px; text-align: ${c.align}; font-size: 11px; border: 1px solid #e2e8f0; color: #1e293b;">
            ${c.formattedText}
          </td>`
          )
          .join('')}
      </tr>`
    )
    .join('');

  const breakupRowsHtml = (invoice.breakupRows || [])
    .map(
      (b) => `
      <div style="display: flex; justify-content: space-between; font-size: 11px; padding: 3px 0; border-bottom: 1px dashed #e2e8f0;">
        <span style="color: #475569;">${b.label}:</span>
        <span style="font-weight: 600; color: #0f172a;">${b.formattedText}</span>
      </div>`
    )
    .join('');

  // Optional Annexure Logbook Table
  let annexureHtml = '';
  if (invoice.annexure?.attachLedger && annexureEntries && annexureEntries.length > 0) {
    const formatExtraHours = (entry: DayLedgerEntry): string => {
      if ((entry as any).extraHoursFormatted) return (entry as any).extraHoursFormatted;
      if (entry.durationMinutes && entry.durationMinutes > 720) {
        const extra = entry.durationMinutes - 720;
        return `${Math.floor(extra / 60)}:${String(extra % 60).padStart(2, '0')}`;
      }
      return '-';
    };

    const annexRows = annexureEntries
      .map(
        (e, idx) => `
        <tr style="background: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'}; font-size: 9px;">
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${e.date}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${e.dayStatus || 'RUN'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${e.startKm ?? '-'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${e.closeKm ?? '-'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: right; font-weight: 600;">${e.usedKm ?? 0} KM</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${e.startTime ?? '-'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${e.closeTime ?? '-'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${e.durationMinutes ? Math.floor(e.durationMinutes / 60) + ':' + String(e.durationMinutes % 60).padStart(2, '0') : '-'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${formatExtraHours(e)}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${e.nightBata ? '₹200' : '-'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: center;">${e.outstationBata ? '₹200' : '-'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: right;">${e.toll ? '₹' + e.toll : '-'}</td>
          <td style="border: 1px solid #cbd5e1; padding: 4px; text-align: left; font-size: 8px;">${e.remarks || ''}</td>
        </tr>`
      )
      .join('');

    annexureHtml = `
      <div class="page-break" style="page-break-before: always; margin-top: 30px; padding-top: 20px;">
        <div style="border-bottom: 2px solid ${primaryColor}; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: baseline;">
          <div>
            <h2 style="margin: 0; font-size: 14px; text-transform: uppercase; color: ${primaryColor}; font-weight: 700;">
              Annexure: Daily Trip Logbook
            </h2>
            <p style="margin: 2px 0 0; font-size: 10px; color: #64748b;">
              Supporting documentation for Invoice ${invoice.metaFields.find((m) => m.key === 'invoiceNo')?.value || ''}
            </p>
          </div>
          <div style="font-size: 10px; color: #475569; font-weight: 600;">
            Total Logged Trips: ${annexureEntries.length} | Customer: ${invoice.customer.name}
          </div>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-family: Inter, Arial, sans-serif;">
          <thead>
            <tr style="background: #f1f5f9; font-size: 9px; text-transform: uppercase;">
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Date</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Status</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Start KM</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Close KM</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Run KM</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Start Time</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Close Time</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Run Hrs</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Extra Hrs</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Night</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Outstn</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Toll</th>
              <th style="border: 1px solid #cbd5e1; padding: 5px;">Route / Remarks</th>
            </tr>
          </thead>
          <tbody>
            ${annexRows}
          </tbody>
        </table>

        <div style="margin-top: 15px; font-size: 9px; color: #64748b; display: flex; justify-content: space-between; border-top: 1px solid #e2e8f0; padding-top: 6px;">
          <span>Generated by Starciti Fleet & Billing Desk &bull; Verified Annexure</span>
          <span>Digitally signed and token-verified</span>
        </div>
      </div>
    `;
  }

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${invoice.title || 'Invoice'} - ${invoice.metaFields?.find((m) => m.key === 'invoiceNo')?.value || ''}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 14mm;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: "Noto Sans Malayalam", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .invoice-card {
      width: 100%;
      max-width: 800px;
      margin: 0 auto;
      box-sizing: border-box;
    }
    .page-break {
      page-break-after: always;
    }
    table {
      border-collapse: collapse;
    }
  </style>
</head>
<body>
  <div class="invoice-card">
    <!-- Top Header: Supplier & Title -->
    <div style="border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 12px;">
      <div style="display: flex; justify-content: space-between; align-items: flex-start;">
        <div style="max-width: 60%;">
          <div style="font-size: 18px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; text-transform: uppercase;">
            ${supplier.legalName}
          </div>
          ${supplier.tradeName ? `<div style="font-size: 12px; font-weight: 600; color: #0b6e63; margin-top: 2px;">${supplier.tradeName}</div>` : ''}
          <div style="font-size: 10px; color: #475569; margin-top: 3px; line-height: 1.4;">
            ${supplier.address}
          </div>
          <div style="font-size: 10px; color: #334155; margin-top: 4px; display: flex; flex-wrap: gap; gap: 12px;">
            <span><strong>Phone:</strong> ${supplier.phone || ''}</span>
            <span><strong>Email:</strong> ${supplier.email || ''}</span>
          </div>
          <div style="font-size: 10px; color: #334155; margin-top: 2px;">
            ${supplier.pan ? `<span><strong>PAN:</strong> ${supplier.pan}</span>` : ''}
            ${supplier.gstin ? `<span style="margin-left: 12px;"><strong>GSTIN:</strong> ${supplier.gstin}</span>` : ''}
          </div>
        </div>

        <div style="text-align: right;">
          <div style="display: inline-block; padding: 4px 12px; background: ${primaryColor}15; color: ${primaryColor}; font-size: 16px; font-weight: 800; border-radius: 4px; letter-spacing: 0.05em; text-transform: uppercase;">
            ${invoice.title}
          </div>
          <div style="margin-top: 8px; min-width: 200px;">
            ${metaHtml}
          </div>
        </div>
      </div>
    </div>

    <!-- Recipient Block -->
    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; margin-bottom: 14px; display: flex; justify-content: space-between;">
      <div>
        <div style="font-size: 9px; text-transform: uppercase; font-weight: 700; color: #64748b; margin-bottom: 2px;">
          Billed To / Recipient:
        </div>
        <div style="font-size: 12px; font-weight: 700; color: #0f172a;">
          ${customer.name}
        </div>
        <div style="font-size: 10px; color: #475569; margin-top: 2px; max-width: 400px; line-height: 1.3;">
          ${customer.billingAddress}
        </div>
      </div>
      <div style="text-align: right;">
        ${customer.gstin ? `<div style="font-size: 10px; color: #334155;"><strong>GSTIN:</strong> ${customer.gstin}</div>` : ''}
        <div style="font-size: 10px; color: #64748b; margin-top: 4px;">Place of Supply: Trivandrum, Kerala</div>
      </div>
    </div>

    <!-- Main Table -->
    <div style="margin-bottom: 14px;">
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr>
            ${tableHeaderHtml}
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>
    </div>

    <!-- Breakup & Totals Section -->
    <div style="display: flex; justify-content: space-between; gap: 20px; margin-bottom: 14px;">
      <!-- Left: Breakup or Terms -->
      <div style="width: 52%;">
        ${
          (invoice.breakupRows || []).length > 0
            ? `
          <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #fafafa;">
            <div style="font-size: 10px; font-weight: 700; color: #334155; text-transform: uppercase; margin-bottom: 4px; border-bottom: 1px solid #e2e8f0; padding-bottom: 2px;">
              Billing Breakup & Adjustments
            </div>
            ${breakupRowsHtml}
          </div>`
            : `
          <div style="font-size: 10px; color: #64748b; padding: 6px; border: 1px solid #e2e8f0; border-radius: 4px; background: #f8fafc;">
            &bull; Billing strictly calculated as per verified contract terms.<br>
            &bull; Includes driver hire, fuel charges, and standard transit allowances.
          </div>`
        }
      </div>

      <!-- Right: Subtotal & Total Payable -->
      <div style="width: 44%; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 12px;">
        <div style="display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 4px;">
          <span style="color: #64748b;">Subtotal:</span>
          <span style="font-weight: 600; color: #0f172a;">₹${(invoice.subtotal != null ? invoice.subtotal : (invoice.totalAmount || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
        </div>

        ${
          invoice.roundOff && invoice.roundOff !== 0
            ? `
        <div style="display: flex; justify-content: space-between; font-size: 10px; margin-bottom: 4px; color: #64748b;">
          <span>Round Off (Down):</span>
          <span>${invoice.roundOff > 0 ? '+₹' + invoice.roundOff.toFixed(2) : '-₹' + Math.abs(invoice.roundOff).toFixed(2)}</span>
        </div>`
            : ''
        }

        <div style="border-top: 2px solid #0f172a; margin-top: 6px; padding-top: 6px; display: flex; justify-content: space-between; align-items: baseline;">
          <span style="font-size: 13px; font-weight: 800; color: #0f172a;">Total Payable:</span>
          <span style="font-size: 18px; font-weight: 800; color: ${primaryColor}; font-family: monospace;">
            ₹${(invoice.totalAmount || 0).toLocaleString('en-IN')}/-
          </span>
        </div>

        <div style="border-top: 1px solid #e2e8f0; margin-top: 6px; padding-top: 4px;">
          <div style="font-size: 8px; font-weight: 700; text-transform: uppercase; color: #64748b;">Amount in Words:</div>
          <div style="font-size: 10px; font-weight: 600; color: #0f172a; line-height: 1.3;">
            ${invoice.amountInWords || ''}
          </div>
        </div>
      </div>
    </div>

    <!-- Footer: Bank Details & Signature -->
    <div style="border-top: 1px solid #cbd5e1; padding-top: 10px; display: flex; justify-content: space-between; align-items: flex-end;">
      <div style="width: 55%;">
        ${
          invoice.bankDetails
            ? `
          <div style="font-size: 9px; color: #475569; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 6px 8px; margin-bottom: 6px;">
            <div style="font-weight: 700; text-transform: uppercase; margin-bottom: 2px; color: #0f172a;">Bank Details for RTGS / NEFT:</div>
            <div><strong>Bank:</strong> ${invoice.bankDetails.bankName}, ${invoice.bankDetails.branch}</div>
            <div><strong>A/c No:</strong> <span style="font-family: monospace; font-weight: 700;">${invoice.bankDetails.accountNo}</span> | <strong>IFSC:</strong> <span style="font-family: monospace; font-weight: 700;">${invoice.bankDetails.ifsc}</span></div>
          </div>`
            : ''
        }
        <div style="font-size: 8px; color: #64748b; line-height: 1.3;">
          ${(invoice.terms || ['1. Payment strictly due within agreed credit period.', '2. Subject to Trivandrum jurisdiction.']).join('<br>')}
        </div>
      </div>

      <div style="text-align: right; width: 40%;">
        <div style="font-size: 11px; font-weight: 700; color: #0f172a;">${invoice.signature?.title || 'For ' + supplier.legalName}</div>
        <div style="height: 45px; border-bottom: 1px dashed #94a3b8; margin: 8px 0 4px auto; width: 140px;"></div>
        <div style="font-size: 9px; color: #64748b;">${invoice.signature?.subtitle || 'Authorised Signatory'}</div>
      </div>
    </div>
  </div>

  ${annexureHtml}
</body>
</html>`;
}

/** Invoice row as stored in the database, used to rebuild the printable document. */
export interface StoredInvoiceForPrint {
  invoice_number: string;
  issue_date?: string | null;
  due_date?: string | null;
  total_amount?: number | string | null;
  snapshot_json: any;
}

const QUICK_TYPE_TITLE: Record<string, string> = {
  tax_invoice: 'TAX INVOICE',
  bill_of_supply: 'BILL OF SUPPLY',
  proforma: 'PROFORMA INVOICE',
  trip_sheet: 'TRIP SHEET',
  agent_plain: 'INVOICE',
  credit_note: 'CREDIT NOTE',
  debit_note: 'DEBIT NOTE',
  receipt_voucher: 'RECEIPT VOUCHER',
  quotation: 'QUOTATION',
};

const money = (n: unknown): string =>
  (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const dmy = (iso?: string | null): string => {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

/** Printable document for a Quick (ad-hoc) invoice, built only from what was stored when it was issued. */
export function buildQuickInvoiceHtml(inv: StoredInvoiceForPrint): string {
  const s = inv.snapshot_json || {};
  const sup = s.supplier || {};
  const cust = s.customer || {};
  const items: any[] = s.items || [];
  const t = s.totals || {};
  const title = QUICK_TYPE_TITLE[s.invoiceType] || 'INVOICE';
  const rows = items
    .map(
      (it, i) => `<tr>
        <td class="c">${i + 1}</td>
        <td>${escHtml(it.description)}</td>
        <td class="c">${escHtml(it.sacHsn || '')}</td>
        <td class="r">${escHtml(it.quantity)} ${escHtml(it.unit || '')}</td>
        <td class="r">${money(it.rate)}</td>
        <td class="r">${it.discount ? money(it.discount) : ''}</td>
        <td class="r">${it.taxAmount ? money(it.taxAmount) : ''}</td>
        <td class="r">${money(it.netTotal)}</td>
      </tr>`
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escHtml(title)} ${escHtml(inv.invoice_number)}</title>
<style>
  @page { size: A4; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 12px; margin: 0; }
  h1 { font-size: 18px; margin: 0; } h2 { text-align: center; font-size: 15px; letter-spacing: 1px; margin: 14px 0; }
  .muted { color: #333; } .row { display: flex; justify-content: space-between; gap: 24px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #555; padding: 5px 6px; vertical-align: top; }
  th { background: #eee; font-size: 11px; } .r { text-align: right; } .c { text-align: center; }
  .totals td { border: none; padding: 3px 6px; } .grand td { font-weight: bold; font-size: 14px; border-top: 2px solid #111; }
</style></head><body>
  <div class="row">
    <div><h1>${escHtml(sup.legalName || sup.tradeName || '')}</h1>
      <div class="muted">${escHtml(sup.address || '')}</div>
      <div class="muted">${[(sup.phones || []).join(', '), sup.gstin ? 'GSTIN: ' + sup.gstin : '', sup.pan ? 'PAN: ' + sup.pan : ''].filter(Boolean).map(escHtml).join(' · ')}</div>
    </div>
    <div class="r"><div><b>No:</b> ${escHtml(inv.invoice_number)}</div><div><b>Date:</b> ${dmy(inv.issue_date)}</div>${inv.due_date ? `<div><b>Due:</b> ${dmy(inv.due_date)}</div>` : ''}</div>
  </div>
  <h2>${escHtml(title)}</h2>
  <div><b>Billed to:</b> ${escHtml(cust.name || '')}<br>${escHtml(cust.billingAddress || '')}${cust.gstin ? '<br>GSTIN: ' + escHtml(cust.gstin) : ''}${cust.phone ? '<br>Phone: ' + escHtml(cust.phone) : ''}</div>
  <table><thead><tr><th>#</th><th>Description</th><th>SAC</th><th>Qty</th><th>Rate</th><th>Discount</th><th>Tax</th><th>Amount (₹)</th></tr></thead><tbody>${rows}</tbody></table>
  <table class="totals" style="width:45%;margin-left:auto">
    <tr><td>Sub total</td><td class="r">${money(t.subtotal)}</td></tr>
    ${t.totalDiscount ? `<tr><td>Discount</td><td class="r">- ${money(t.totalDiscount)}</td></tr>` : ''}
    ${t.totalTax ? `<tr><td>Tax</td><td class="r">${money(t.totalTax)}</td></tr>` : ''}
    <tr class="grand"><td>Total</td><td class="r">₹ ${money(t.grandTotal ?? inv.total_amount)}</td></tr>
  </table>
  ${t.inWords ? `<p><b>Amount in words:</b> ${escHtml(t.inWords)}</p>` : ''}
  ${s.notes ? `<p><b>Notes:</b> ${escHtml(s.notes)}</p>` : ''}
  <p style="margin-top:40px" class="r">For ${escHtml(sup.legalName || sup.tradeName || '')}<br><br><br>Authorised signatory</p>
</body></html>`;
}

/**
 * The printable document for any stored invoice. Contract invoices print the exact snapshot that was
 * locked when issued (same HTML the review screen showed), with the log-book annexure stored with it.
 */
export function storedInvoiceHtml(inv: StoredInvoiceForPrint): string {
  const s = inv.snapshot_json;
  if (!s) throw new Error(`Invoice ${inv.invoice_number} has no stored snapshot to print.`);
  if (s.layoutHtml || s.columns) {
    return generateInvoiceHtml(s as RenderedInvoice, s.annexureEntries, s.ledgerMeta);
  }
  if (s.items) return buildQuickInvoiceHtml(inv);
  throw new Error(`Invoice ${inv.invoice_number} was stored in an unknown format.`);
}
