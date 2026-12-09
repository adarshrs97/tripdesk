import { InvoiceTemplate } from '../types';

/**
 * FORMAT A — Monthly Contract Invoice (requirements §4.4b).
 * Source of truth: reference/Invoice VTL August 2026- Monthly.pdf.
 * The printed page is produced by the fixed 'format_a_monthly' layout
 * (src/engine/invoiceFormats.ts); the columns/breakup below drive the
 * generic preview, exports and the template gallery.
 */
export const format2VTLTemplate: InvoiceTemplate = {
  id: 'template-inv-format2-vtl',
  name: 'Format A: Monthly contract invoice',
  code: 'STARTER_MONTHLY_CONTRACT',
  version: 2,
  status: 'published',
  description: 'Format A — fixed monthly contract invoice, laid out exactly like the VTL August 2026 invoice.',
  pricingModelId: 'monthly_fixed',
  layout: 'format_a_monthly',
  pageSetup: {
    orientation: 'landscape',
    paperSize: 'A4',
    marginMm: 12,
  },
  header: {
    showSupplierLogo: false, // Format A uses a centred text header: "M/S City Tours & Travels"
    showSupplierAddress: true,
    showRecipientDetails: true,
    titleText: 'INVOICE.',
    metaFields: [
      { key: 'agreementNo', label: 'Agreement no', source: 'contract.agreementNo' },
      { key: 'invoiceNo', label: 'Invoice No', source: 'invoice.number' },
      { key: 'invoiceDate', label: 'Invoice Date', source: 'invoice.date' },
      { key: 'period', label: 'Period', source: 'invoice.periodText' },
      { key: 'placeOfSupply', label: 'Place of Supply and State', source: 'contract.placeOfSupply' },
      { key: 'sacCode', label: 'SAC Code', source: 'contract.sacCode' },
    ],
  },
  lineTable: {
    title: 'Description of Service',
    columns: [
      { id: 'col-sl-no', label: 'SL', source: 'row.index', format: 'number', align: 'center', width: '6%', show: true },
      { id: 'col-particulars', label: 'Description of Service', source: 'row.description', format: 'text', align: 'left', width: '22%', show: true },
      { id: 'col-fixed-km', label: 'Fixed KM', source: 'row.fixedKm', format: 'number', align: 'center', width: '8%', show: true },
      { id: 'col-used-km', label: 'Used KM', source: 'row.usedKm', format: 'number', align: 'center', width: '8%', show: true },
      { id: 'col-period', label: 'Period', source: 'row.period', format: 'text', align: 'center', width: '12%', show: true },
      { id: 'col-working-days', label: 'Working days', source: 'row.workingDays', format: 'number', align: 'center', width: '8%', show: true },
      { id: 'col-extra-km', label: 'Extra KM', source: 'row.extraKm', format: 'number', align: 'center', width: '8%', show: true },
      { id: 'col-extra-hours', label: 'Extra Hours', source: 'row.extraMinutes', format: 'HH:MM', align: 'center', width: '8%', show: true },
      { id: 'col-extra-days', label: 'Extra Days', source: 'row.extraDays', format: 'number', align: 'center', width: '8%', show: true },
      { id: 'col-amount', label: 'Fixed Amount @ monthly', source: 'row.amount', format: 'money', align: 'right', width: '12%', show: true },
    ],
    showSummaryRow: false,
  },
  // Same order as the VTL invoice; every row is printed even when zero.
  breakupRows: [
    { id: 'brk-extra-hours', label: 'Extra Hours', source: 'outputs.extraHoursAmount', format: 'money' },
    { id: 'brk-fixed', label: 'Monthly fixed amount', source: 'outputs.fixedAmount', format: 'money' },
    { id: 'brk-night-bata', label: 'Night bata', source: 'outputs.nightBataAmount', format: 'money' },
    { id: 'brk-airport-tax', label: 'Airport tax', source: 'outputs.airportTaxAmount', format: 'money' },
    { id: 'brk-toll-permit', label: 'Toll & Permit', source: 'outputs.tollPermitAmount', format: 'money' },
    { id: 'brk-extra-km', label: 'Extra KM', source: 'outputs.extraKmAmount', format: 'money' },
    { id: 'brk-outstation-bata', label: 'Outstation Bata', source: 'outputs.outstationBataAmount', format: 'money' },
  ],
  totals: {
    rounding: 'down', // sample rounds ₹68,617.50 down to ₹68,617
    showInWords: true,
    gstBlock: false,
  },
  footer: {
    bankDetails: false,
    upiQr: false,
    termsAndConditions: [],
    signatureBlock: {
      title: 'For City Tours & Travels',
      subtitle: 'Authorized Signatory',
    },
    promoText: '',
  },
  annexure: {
    attachLedger: true,
    ledgerTemplateId: 'template-ledger-vtl',
  },
  styleTokens: {
    primaryColor: '#000000',
    accentColor: '#16a34a',
    fontFamily: "Cambria, 'Times New Roman', serif",
    tableBorder: 'grid',
    compactDensity: true,
  },
};

export const starterMonthlyContractTemplate = format2VTLTemplate;
