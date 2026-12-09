import { InvoiceTemplate } from '../types';

/**
 * FORMAT B — Usage-Based Itemised Invoice (requirements §4.4b).
 * Source of truth: reference/PHOTO-2026-09-28 (StarCiti Group → Global Public School),
 * with the handwritten change requests applied:
 *   - the ITEM sentence is split into Date, Vehicle type, Vehicle name, Total hours, Total KM
 *   - QUANTITY is dropped and replaced by Rate, Additional hours, Additional KM
 *   - Extras (toll, parking, permit, others) column added; Amount stays last
 *   - the auto-generated sentence ("City usage of sedan with 12:15 hours and minimum KM") is kept as a sub-line
 */
export const format1SchoolTemplate: InvoiceTemplate = {
  id: 'template-inv-format1-school',
  name: 'Format B: Usage-based itemised invoice',
  code: 'STARTER_PER_TRIP_PACKAGE',
  version: 2,
  status: 'published',
  description: 'Format B — one line per vehicle per day, following the StarCiti invoice with the handwritten column changes.',
  pricingModelId: 'per_trip_package',
  layout: 'format_b_itemised',
  pageSetup: {
    orientation: 'portrait',
    paperSize: 'A4',
    marginMm: 12,
  },
  header: {
    showSupplierLogo: true,
    showSupplierAddress: true,
    showRecipientDetails: true,
    titleText: 'INVOICE',
    metaFields: [
      { key: 'invoiceNo', label: 'Invoice #', source: 'invoice.number' },
      { key: 'invoiceDate', label: 'Issued', source: 'invoice.date' },
      { key: 'period', label: 'Period', source: 'invoice.periodText' },
    ],
  },
  lineTable: {
    title: 'Daily vehicle usage',
    columns: [
      { id: 'col-date', label: 'Date', source: 'row.date', format: 'date', align: 'left', width: '10%', show: true },
      { id: 'col-vehicle-type', label: 'Vehicle Type', source: 'row.vehicleType', format: 'text', align: 'left', width: '10%', show: true },
      { id: 'col-vehicle-name', label: 'Vehicle Name', source: 'row.vehicleName', format: 'text', align: 'left', width: '12%', show: true },
      { id: 'col-total-hours', label: 'Total Hours', source: 'row.durationFormatted', format: 'HH:MM', align: 'center', width: '9%', show: true },
      { id: 'col-total-km', label: 'Total KM', source: 'row.usedKm', format: 'km', align: 'right', width: '9%', show: true },
      { id: 'col-rate', label: 'Rate', source: 'row.baseAmount', format: 'money', align: 'right', width: '10%', show: true },
      { id: 'col-addl-hours', label: 'Additional Hours', source: 'row.extraHoursFormatted', format: 'HH:MM', align: 'center', width: '10%', show: true },
      { id: 'col-addl-km', label: 'Additional KM', source: 'row.extraKm', format: 'km', align: 'right', width: '9%', show: true },
      { id: 'col-extras', label: 'Extras', source: 'row.extrasAmount', format: 'money', align: 'right', width: '9%', show: true },
      { id: 'col-amount', label: 'Amount (₹)', source: 'row.lineTotal', format: 'money', align: 'right', width: '12%', show: true },
    ],
    showSummaryRow: true,
  },
  breakupRows: [],
  totals: {
    rounding: 'down',
    showInWords: true,
    gstBlock: false,
  },
  footer: {
    bankDetails: true,
    upiQr: false,
    termsAndConditions: [],
    signatureBlock: {
      title: 'For StarCiti Group',
      subtitle: 'Authorized Signatory',
    },
    promoText: '',
  },
  annexure: {
    attachLedger: false,
    ledgerTemplateId: 'template-ledger-school',
  },
  styleTokens: {
    primaryColor: '#4B5563',
    accentColor: '#6B7280',
    fontFamily: 'Inter, sans-serif',
    tableBorder: 'clean',
    compactDensity: true,
  },
};

export const starterPerTripPackageTemplate = format1SchoolTemplate;
