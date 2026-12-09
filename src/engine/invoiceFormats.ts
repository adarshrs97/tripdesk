// Standard invoice layouts from TripDesk requirements §4.4b.
//
//   Format A — Monthly Contract Invoice (fixed monthly amount)
//              Source of truth: reference/Invoice VTL August 2026- Monthly.pdf
//   Format B — Usage-Based Itemised Invoice (one line per vehicle per day)
//              Source of truth: reference/PHOTO-2026-09-28 (StarCiti / Global Public School)
//              with the handwritten column changes applied.
//
// Pure module: builds a structured data object and a self-contained HTML string.
// The same HTML is used by the on-screen preview and the PDF generator, so the
// printed invoice can never drift from what staff saw on screen.

import { applyRounding, inrWords, toPaise, toRupees } from './currency';
import { formatMinutesToHM } from './duration';
import type { RoundingMode } from './types';

export type InvoiceLayoutKind = 'format_a_monthly' | 'format_b_itemised';

// ---------------------------------------------------------------------------
// Shared bits (§4.4b "Common to every invoice format")
// ---------------------------------------------------------------------------

export interface IssuingCompany {
  tradeName: string;          // e.g. "City Tours & Travels" / "StarCiti Group"
  contactPerson?: string;     // e.g. "Mr. M. Ratnaraj"
  addressLines: string[];     // printed address lines
  phones: string[];
  email?: string;
  pan?: string;
  gstin?: string;
  logoUrl?: string;
}

export interface InvoiceRecipient {
  name: string;
  entityType?: string;        // e.g. "Public Limited Company"
  addressLines: string[];
  pan?: string;
  gstin?: string;
  phone?: string;
  email?: string;
  contactPerson?: string;
}

export interface InvoiceMoneySummary {
  subtotal: number;           // before discount / GST / rounding
  discount: number;
  gstPercent: number;         // 0 when issued without GST
  gstAmount: number;
  roundOff: number;
  total: number;              // rounded payable
  paid: number;
  balance: number;
  amountInWords: string;
}

export function summariseMoney(
  subtotal: number,
  opts: { discount?: number; gstPercent?: number; paid?: number; rounding?: RoundingMode } = {}
): InvoiceMoneySummary {
  const discount = Math.max(0, opts.discount || 0);
  const gstPercent = Math.max(0, opts.gstPercent || 0);
  const taxablePaise = Math.max(0, toPaise(subtotal) - toPaise(discount));
  const gstPaise = Math.round((taxablePaise * gstPercent) / 100);
  const gross = toRupees(taxablePaise + gstPaise);
  const { rounded, roundOff } = applyRounding(gross, opts.rounding || 'down');
  const paid = Math.max(0, opts.paid || 0);
  return {
    subtotal,
    discount,
    gstPercent,
    gstAmount: toRupees(gstPaise),
    roundOff,
    total: rounded,
    paid,
    balance: toRupees(Math.max(0, toPaise(rounded) - toPaise(paid))),
    amountInWords: inrWords(rounded),
  };
}

const esc = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const money2 = (n: number): string =>
  (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const plain2 = (n: number): string => (Number(n) || 0).toFixed(2);

const inr = (n: number): string => '₹' + money2(n);

// Duration for printing. Always H:MM so "9 h 45 min" can never be misread as 9.45 decimal hours.
export const fmtHours = (minutes: number): string => formatMinutesToHM(Math.max(0, Math.round(minutes || 0)));

// ---------------------------------------------------------------------------
// FORMAT A — Monthly Contract Invoice
// ---------------------------------------------------------------------------

export interface FormatAData {
  layout: 'format_a_monthly';
  issuer: IssuingCompany;
  recipient: InvoiceRecipient;
  contract: {
    agreementNo: string;
    agreementDate: string;    // DD/MM/YYYY
    validUpTo: string;        // e.g. "30 Sept 2026"
    invoiceNo: string;
    invoiceDate: string;      // e.g. "31 August 2026"
    dueDate?: string;
    placeOfSupply: string;    // e.g. "Trivandrum, Kerala."
    sacCode: string;
  };
  service: {
    description: string;      // e.g. "Supply and maintanance of 7 seat AC car with driver"
    fixedKm: number;
    usedKm: number;
    period: string;           // e.g. "From 1st Aug till 31st Aug 2026"
    workingDays: number;
    extraKm: number;
    extraMinutes: number;
    extraDays: number;
    fixedAmount: number;
  };
  charges: {
    extraHourRate: number;
    extraHoursAmount: number;
    monthlyFixedAmount: number;
    nightBata: number;
    airportTax: number;
    tollPermit: number;
    extraKmRate: number;
    extraKmAmount: number;
    outstationBata: number;
    extraDaysAmount: number;
    total: number;            // charges total before discount/GST/rounding
  };
  money: InvoiceMoneySummary;
  promoText?: string;
}

export interface FormatAInput {
  issuer: IssuingCompany;
  recipient: InvoiceRecipient;
  contract: FormatAData['contract'];
  serviceDescription: string;
  period: string;
  calc: {
    fixedKm: number;
    totalKmUsed: number;
    contractWorkingDays: number;
    extraKm: number;
    totalExtraMinutes: number;
    extraDaysCount: number;
    extraDaysAmount?: number;
    monthlyFixedAmount: number;
    extraHoursAmount: number;
    extraKmAmount: number;
    nightBataAmount: number;
    outstationBataAmount: number;
    airportTaxAmount: number;
    tollPermitAmount: number;
    subtotal: number;
  };
  rates: { extraHourRate: number; extraKmRate: number };
  rounding?: RoundingMode;
  discount?: number;
  gstPercent?: number;
  paid?: number;
  promoText?: string;
}

export function buildFormatAData(input: FormatAInput): FormatAData {
  const c = input.calc;
  return {
    layout: 'format_a_monthly',
    issuer: input.issuer,
    recipient: input.recipient,
    contract: input.contract,
    service: {
      description: input.serviceDescription,
      fixedKm: c.fixedKm,
      usedKm: c.totalKmUsed,
      period: input.period,
      workingDays: c.contractWorkingDays,
      extraKm: c.extraKm,
      extraMinutes: c.totalExtraMinutes,
      extraDays: c.extraDaysCount,
      fixedAmount: c.monthlyFixedAmount,
    },
    charges: {
      extraHourRate: input.rates.extraHourRate,
      extraHoursAmount: c.extraHoursAmount,
      monthlyFixedAmount: c.monthlyFixedAmount,
      nightBata: c.nightBataAmount,
      airportTax: c.airportTaxAmount,
      tollPermit: c.tollPermitAmount,
      extraKmRate: input.rates.extraKmRate,
      extraKmAmount: c.extraKmAmount,
      outstationBata: c.outstationBataAmount,
      extraDaysAmount: c.extraDaysAmount || 0,
      total: c.subtotal,
    },
    money: summariseMoney(c.subtotal, {
      discount: input.discount,
      gstPercent: input.gstPercent,
      paid: input.paid,
      rounding: input.rounding,
    }),
    promoText: input.promoText,
  };
}

export function renderFormatAHtml(d: FormatAData): string {
  const B = 'border:1px solid #000;';
  const cell = `${B}padding:4px 6px;vertical-align:top;`;
  const th = `${B}padding:6px 4px;text-align:center;font-weight:700;font-size:11px;background:#fff;`;
  const td = `${B}padding:8px 4px;text-align:center;font-size:11px;`;
  const ch = d.charges;
  const breakup: Array<[string, number]> = [
    [`Extra Hours @ ${ch.extraHourRate} each.`, ch.extraHoursAmount],
    ['Monthly fixed amount', ch.monthlyFixedAmount],
    ['Night bata', ch.nightBata],
    ['Airport tax', ch.airportTax],
    ['Toll &amp; Permit', ch.tollPermit],
    [`Extra KM @ ${ch.extraKmRate}`, ch.extraKmAmount],
    ['Outstation Bata', ch.outstationBata],
  ];
  if (ch.extraDaysAmount > 0) breakup.push(['Extra Days', ch.extraDaysAmount]);

  const m = d.money;
  const adjustRows: Array<[string, string]> = [];
  if (m.discount > 0) adjustRows.push(['Discount', '-' + plain2(m.discount)]);
  if (m.gstPercent > 0) adjustRows.push([`GST @ ${m.gstPercent}%`, plain2(m.gstAmount)]);

  const r = d.recipient;
  const s = d.issuer;
  const k = d.contract;
  const sv = d.service;

  return `
<div class="tripdesk-invoice format-a" style="font-family:Cambria,'Times New Roman',serif;color:#000;background:#fff;font-size:12px;line-height:1.35;">
<table style="width:100%;border-collapse:collapse;${B}">
  <tr><td colspan="10" style="${cell}text-align:center;padding:8px;">
    <div style="font-size:15px;font-weight:700;">M/S <span style="color:#16a34a;">${esc(s.tradeName.replace(/^M\/S\s*/i, ''))}</span></div>
    <div style="font-size:13px;">${s.addressLines.map(esc).join(', ')}</div>
    <div style="font-size:13px;">Contact No- ${s.phones.map(esc).join('/')}.</div>
  </td></tr>
  <tr><td colspan="10" style="${cell}text-align:center;font-size:15px;font-weight:700;">INVOICE.</td></tr>
  <tr>
    <td colspan="5" style="${cell}width:50%;">
      <div style="font-weight:700;text-decoration:underline;">Receipient (Invoiced To):</div>
      <div style="font-weight:700;">${esc(r.name)}</div>
      ${r.entityType ? `<div>${esc(r.entityType)}</div>` : ''}
      ${r.addressLines.map((l) => `<div>${esc(l)}</div>`).join('')}
      ${r.pan ? `<div style="font-weight:700;">PAN No. : ${esc(r.pan)}</div>` : ''}
      ${r.gstin ? `<div style="font-weight:700;">GSTIN. : ${esc(r.gstin)}</div>` : ''}
    </td>
    <td colspan="5" style="${cell}width:50%;">
      <div style="font-weight:700;text-decoration:underline;">Supplier (Invoice Raised By):</div>
      <div style="font-weight:700;">${esc(s.contactPerson || s.tradeName)}${s.email ? `/ Email : ${esc(s.email)}` : ''}</div>
      ${s.addressLines.length ? `<div>${s.addressLines.map(esc).join(', ')}</div>` : ''}
      ${s.pan ? `<div style="font-weight:700;margin-top:18px;">PAN No. &nbsp;&nbsp;&nbsp;&nbsp; ${esc(s.pan)}</div>` : ''}
      ${s.gstin ? `<div style="font-weight:700;">GSTIN. &nbsp;&nbsp;&nbsp;&nbsp; ${esc(s.gstin)}</div>` : ''}
    </td>
  </tr>
  <tr><td colspan="10" style="${cell}padding:0;">
    <table style="width:100%;border-collapse:collapse;font-size:12px;">
      <tr><td style="padding:1px 6px;width:38%;">Agreement no:-${esc(k.agreementNo)}</td><td style="padding:1px 6px;">Agreement Date:- ${esc(k.agreementDate)}</td></tr>
      <tr><td style="padding:1px 6px;">Valid up to:- ${esc(k.validUpTo)}</td><td></td></tr>
      <tr><td style="padding:1px 6px;">Invoice No- ${esc(k.invoiceNo)}</td><td style="padding:1px 6px;">Invoice Date: &nbsp; ${esc(k.invoiceDate)}</td></tr>
      ${k.dueDate ? `<tr><td style="padding:1px 6px;">Due Date</td><td style="padding:1px 6px;">${esc(k.dueDate)}</td></tr>` : ''}
      <tr><td style="padding:1px 6px;">Place of Supply and State</td><td style="padding:1px 6px;">${esc(k.placeOfSupply)}</td></tr>
      <tr><td style="padding:1px 6px;">SAC Code:</td><td style="padding:1px 6px;">${esc(k.sacCode)}</td></tr>
    </table>
  </td></tr>
  <tr><td colspan="10" style="${B}height:14px;"></td></tr>
  <tr>
    <th style="${th}width:6%;">SL</th>
    <th style="${th}width:20%;">Description of Service</th>
    <th style="${th}width:9%;">Fixed KM</th>
    <th style="${th}width:9%;">Used KM</th>
    <th style="${th}width:11%;">Period</th>
    <th style="${th}width:8%;">Working days</th>
    <th style="${th}width:8%;">Extra KM</th>
    <th style="${th}width:8%;">Extra Hours</th>
    <th style="${th}width:8%;">Extra Days</th>
    <th style="${th}width:13%;">Fixed Amount @ monthly</th>
  </tr>
  <tr>
    <td style="${td}">1</td>
    <td style="${td}">${esc(sv.description)}</td>
    <td style="${td}">${esc(sv.fixedKm)}</td>
    <td style="${td}">${esc(sv.usedKm)}</td>
    <td style="${td}">${esc(sv.period)}</td>
    <td style="${td}">${esc(sv.workingDays)}</td>
    <td style="${td}">${esc(sv.extraKm)}</td>
    <td style="${td}">${esc(fmtHours(sv.extraMinutes))}</td>
    <td style="${td}">${esc(sv.extraDays)}</td>
    <td style="${td}">${esc(Math.round(sv.fixedAmount * 100) / 100)}</td>
  </tr>
  ${breakup
    .map(
      ([label, amt], i) => `<tr>
    ${i === 0 ? `<td colspan="2" rowspan="${breakup.length + 1 + adjustRows.length}" style="${B}"></td>` : ''}
    <td colspan="2" style="${B}padding:1px 4px;font-size:11px;">${label}</td>
    <td style="${B}padding:1px 4px;font-size:11px;">${plain2(amt)}</td>
    ${i === 0 ? `<td colspan="5" rowspan="${breakup.length + 1 + adjustRows.length}" style="${B}"></td>` : ''}
  </tr>`
    )
    .join('')}
  <tr>
    <td colspan="2" style="${B}padding:1px 4px;font-size:11px;">Total</td>
    <td style="${B}padding:1px 4px;font-size:11px;">${plain2(ch.total)}</td>
  </tr>
  ${adjustRows
    .map(
      ([label, val]) => `<tr><td colspan="2" style="${B}padding:1px 4px;font-size:11px;">${label}</td><td style="${B}padding:1px 4px;font-size:11px;">${val}</td></tr>`
    )
    .join('')}
  <tr>
    <td colspan="5" style="${cell}font-weight:700;">Total Amount: ${esc(Math.round(m.total))}/-</td>
    <td colspan="5" style="${cell}font-size:11px;">
      ${m.roundOff !== 0 ? `Round off: ${m.roundOff > 0 ? '+' : ''}${plain2(m.roundOff)} &nbsp;|&nbsp; ` : ''}Paid: ${plain2(m.paid)} &nbsp;|&nbsp; <b>Balance: ${plain2(m.balance)}</b>
    </td>
  </tr>
  <tr><td colspan="10" style="${cell}font-style:italic;font-weight:700;">Amount in Words : ${esc(m.amountInWords)}</td></tr>
  <tr><td colspan="10" style="${cell}min-height:28px;height:28px;text-align:center;font-size:11px;color:#16a34a;">${esc(d.promoText || '')}</td></tr>
</table>
</div>`;
}

// ---------------------------------------------------------------------------
// FORMAT B — Usage-Based Itemised Invoice (per day, per vehicle)
// ---------------------------------------------------------------------------

export interface FormatBLine {
  date: string;               // DD/MM/YYYY
  vehicleType: string;        // e.g. "Sedan"
  vehicleName: string;        // e.g. "Dzire KL-21-M-2378" (blank if unknown)
  totalMinutes: number;
  totalKm: number;
  rate: number;               // base package rate
  additionalMinutes: number;
  additionalKm: number;
  extras: number;             // toll + parking + permit + others
  extrasLabel?: string;       // e.g. "Toll 120, Parking 40"
  amount: number;
  description: string;        // auto-generated sentence
}

export interface FormatBData {
  layout: 'format_b_itemised';
  issuer: IssuingCompany;
  recipient: InvoiceRecipient;
  invoiceNo: string;
  issuedDate: string;
  dueDate: string;
  lines: FormatBLine[];
  money: InvoiceMoneySummary;
  promoText?: string;
}

/**
 * Generates the line description the way the paper invoice words it, e.g.
 *   "City usage of sedan with 12:15 hours and minimum KM"
 *   "City usage of sedan with minimum hours and 82 KM"
 */
export function describeUsageLine(opts: {
  usageLabel?: string;
  vehicleType: string;
  totalMinutes: number;
  totalKm: number;
  includedMinutes: number;
  includedKm: number;
}): string {
  const label = opts.usageLabel || 'City usage';
  const hours =
    opts.totalMinutes <= opts.includedMinutes
      ? 'minimum hours'
      : opts.totalMinutes % 60 === 0
      ? `${opts.totalMinutes / 60} hours`
      : `${fmtHours(opts.totalMinutes)} hours`;
  const km = opts.totalKm <= opts.includedKm ? 'minimum KM' : `${opts.totalKm} KM`;
  return `${label} of ${String(opts.vehicleType || 'vehicle').toLowerCase()} with ${hours} and ${km}`;
}

export function buildFormatBData(input: {
  issuer: IssuingCompany;
  recipient: InvoiceRecipient;
  invoiceNo: string;
  issuedDate: string;
  dueDate: string;
  lines: FormatBLine[];
  rounding?: RoundingMode;
  discount?: number;
  gstPercent?: number;
  paid?: number;
  promoText?: string;
}): FormatBData {
  const subtotal = toRupees(input.lines.reduce((s, l) => s + toPaise(l.amount), 0));
  return {
    layout: 'format_b_itemised',
    issuer: input.issuer,
    recipient: input.recipient,
    invoiceNo: input.invoiceNo,
    issuedDate: input.issuedDate,
    dueDate: input.dueDate,
    lines: input.lines,
    money: summariseMoney(subtotal, {
      discount: input.discount,
      gstPercent: input.gstPercent,
      paid: input.paid,
      rounding: input.rounding,
    }),
    promoText: input.promoText,
  };
}

export function renderFormatBHtml(d: FormatBData): string {
  const s = d.issuer;
  const r = d.recipient;
  const m = d.money;
  const th = 'padding:7px 6px;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:#fff;background:#6b7280;';
  const td = 'padding:7px 6px;font-size:11px;border-bottom:1px solid #e5e7eb;vertical-align:top;';
  const totalRow = (label: string, val: string, bold = false) =>
    `<tr><td style="padding:3px 8px;font-size:12px;${bold ? 'font-weight:700;' : 'color:#374151;'}">${label}</td><td style="padding:3px 8px;font-size:12px;text-align:right;${bold ? 'font-weight:700;' : ''}">${val}</td></tr>`;

  return `
<div class="tripdesk-invoice format-b" style="font-family:Inter,Arial,sans-serif;color:#111827;background:#fff;font-size:12px;">
  <div style="height:3px;background:#6b7280;margin-bottom:18px;"></div>
  <table style="width:100%;border-collapse:collapse;"><tr>
    <td style="vertical-align:top;">
      <div style="font-size:28px;font-weight:700;letter-spacing:.02em;">INVOICE</div>
      <div style="font-size:17px;font-weight:600;margin-top:14px;">${esc(s.tradeName)}</div>
      <div style="font-size:11px;color:#374151;margin-top:4px;line-height:1.5;">
        ${s.addressLines.map((l) => `${esc(l)}<br/>`).join('')}
        ${s.phones.length ? `${s.phones.map(esc).join(' / ')}<br/>` : ''}
        ${s.email ? `${esc(s.email)}<br/>` : ''}
        ${s.gstin ? `GSTIN: ${esc(s.gstin)}<br/>` : ''}
        ${s.pan ? `PAN: ${esc(s.pan)}` : ''}
      </div>
    </td>
    <td style="vertical-align:top;text-align:right;width:220px;">
      ${s.logoUrl ? `<img src="${esc(s.logoUrl)}" alt="" style="max-width:210px;max-height:130px;object-fit:contain;"/>` : ''}
    </td>
  </tr></table>

  <table style="width:100%;border-collapse:collapse;margin-top:18px;background:#f3f4f6;border-radius:8px;"><tr>
    <td style="padding:12px 14px;vertical-align:top;">
      <div style="font-size:10px;color:#4b5563;">Customer name:</div>
      <div style="font-size:15px;font-weight:600;margin-top:2px;">${esc(r.name)}</div>
      <div style="font-size:11px;color:#374151;line-height:1.5;margin-top:2px;">
        ${r.addressLines.map((l) => `${esc(l)}<br/>`).join('')}
        ${r.contactPerson ? `Contact: ${esc(r.contactPerson)}<br/>` : ''}
        ${r.phone ? `Phone: ${esc(r.phone)}<br/>` : ''}
        ${r.email ? `Email: ${esc(r.email)}<br/>` : ''}
        ${r.gstin ? `GSTIN: ${esc(r.gstin)}` : ''}
      </div>
    </td>
    <td style="padding:12px 14px;vertical-align:top;width:260px;">
      <table style="width:100%;font-size:11px;">
        <tr><td style="color:#4b5563;font-weight:600;padding:3px 0;">INVOICE #</td><td style="text-align:right;">${esc(d.invoiceNo)}</td></tr>
        <tr><td style="color:#4b5563;font-weight:600;padding:3px 0;">ISSUED</td><td style="text-align:right;">${esc(d.issuedDate)}</td></tr>
        <tr><td style="color:#4b5563;font-weight:600;padding:3px 0;">DUE</td><td style="text-align:right;">${esc(d.dueDate)}</td></tr>
      </table>
    </td>
  </tr></table>

  <table style="width:100%;border-collapse:collapse;margin-top:18px;">
    <thead><tr>
      <th style="${th}text-align:left;">Date</th>
      <th style="${th}text-align:left;">Vehicle type</th>
      <th style="${th}text-align:left;">Vehicle name</th>
      <th style="${th}text-align:center;">Total hours</th>
      <th style="${th}text-align:right;">Total KM</th>
      <th style="${th}text-align:right;">Rate</th>
      <th style="${th}text-align:center;">Addl. hours</th>
      <th style="${th}text-align:right;">Addl. KM</th>
      <th style="${th}text-align:right;">Extras</th>
      <th style="${th}text-align:right;">Amount</th>
    </tr></thead>
    <tbody>
      ${d.lines
        .map(
          (l) => `<tr>
        <td style="${td}white-space:nowrap;">${esc(l.date)}</td>
        <td style="${td}">${esc(l.vehicleType)}</td>
        <td style="${td}">${esc(l.vehicleName || '-')}</td>
        <td style="${td}text-align:center;">${esc(fmtHours(l.totalMinutes))}</td>
        <td style="${td}text-align:right;">${esc(l.totalKm)}</td>
        <td style="${td}text-align:right;">${inr(l.rate)}</td>
        <td style="${td}text-align:center;">${esc(fmtHours(l.additionalMinutes))}</td>
        <td style="${td}text-align:right;">${esc(l.additionalKm)}</td>
        <td style="${td}text-align:right;" title="${esc(l.extrasLabel || '')}">${l.extras ? inr(l.extras) : '-'}</td>
        <td style="${td}text-align:right;font-weight:600;">${inr(l.amount)}</td>
      </tr>
      <tr><td colspan="10" style="padding:0 6px 7px;font-size:10px;color:#6b7280;border-bottom:1px solid #d1d5db;">${esc(l.description)}${l.extrasLabel ? ` &middot; ${esc(l.extrasLabel)}` : ''}</td></tr>`
        )
        .join('')}
    </tbody>
  </table>

  <table style="width:100%;border-collapse:collapse;margin-top:14px;"><tr>
    <td style="vertical-align:top;padding-right:16px;">
      <div style="font-size:10px;color:#6b7280;text-transform:uppercase;font-weight:600;">Amount in words</div>
      <div style="font-size:12px;font-weight:600;margin-top:2px;">${esc(m.amountInWords)}</div>
      <div style="margin-top:16px;min-height:40px;border:1px dashed #d1d5db;border-radius:6px;padding:8px;font-size:11px;color:#047857;text-align:center;">${esc(d.promoText || '')}</div>
    </td>
    <td style="vertical-align:top;width:280px;">
      <table style="width:100%;border-collapse:collapse;">
        ${totalRow('Subtotal', inr(m.subtotal))}
        ${m.discount > 0 ? totalRow('Discount', '-' + inr(m.discount)) : ''}
        ${m.gstPercent > 0 ? totalRow(`GST @ ${m.gstPercent}%`, inr(m.gstAmount)) : ''}
        ${m.roundOff !== 0 ? totalRow('Round off', (m.roundOff > 0 ? '+' : '-') + inr(Math.abs(m.roundOff))) : ''}
        <tr><td colspan="2" style="border-top:2px solid #111827;"></td></tr>
        ${totalRow('Total', inr(m.total), true)}
        ${totalRow('Paid', inr(m.paid))}
        ${totalRow('Balance', inr(m.balance), true)}
      </table>
    </td>
  </tr></table>
</div>`;
}

export type InvoiceLayoutData = FormatAData | FormatBData;

export function renderInvoiceLayoutHtml(d: InvoiceLayoutData): string {
  return d.layout === 'format_a_monthly' ? renderFormatAHtml(d) : renderFormatBHtml(d);
}

// ---------------------------------------------------------------------------
// Date helpers matching the samples
// ---------------------------------------------------------------------------

const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];

const parseIso = (iso: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
};

const ordinal = (n: number): string => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** "2026-08-31" -> "31 August 2026" */
export const fmtLongDate = (iso: string): string => {
  const d = parseIso(iso);
  return d ? `${d.getUTCDate()} ${MONTHS_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}` : iso || '';
};

/** "2026-09-30" -> "30 Sept 2026" */
export const fmtShortMonthDate = (iso: string): string => {
  const d = parseIso(iso);
  return d ? `${d.getUTCDate()} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}` : iso || '';
};

/** "2025-11-01" -> "01/11/2025" */
export const fmtDDMMYYYY = (iso: string): string => {
  const d = parseIso(iso);
  if (!d) return iso || '';
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
};

/** ("2026-08-01","2026-08-31") -> "From 1st Aug till 31st Aug 2026" */
export const fmtContractPeriod = (fromIso: string, toIso: string): string => {
  const a = parseIso(fromIso);
  const b = parseIso(toIso);
  if (!a || !b) return `${fromIso} to ${toIso}`;
  return `From ${ordinal(a.getUTCDate())} ${MONTHS_SHORT[a.getUTCMonth()]} till ${ordinal(b.getUTCDate())} ${MONTHS_SHORT[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
};

/** Last calendar day for "YYYY-MM" -> "YYYY-MM-DD" (fixes the hard-coded "-31" for 30-day months). */
export const monthEndIso = (yyyyMm: string): string => {
  const [y, mo] = yyyyMm.split('-').map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return `${yyyyMm}-${String(last).padStart(2, '0')}`;
};
