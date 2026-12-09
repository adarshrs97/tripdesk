// Dynamic Template Renderer - Evaluates JSON Invoice Templates against Billing Outputs
import { InvoiceTemplate, InvoiceColumnDefinition } from './types';
import { evaluateFormula } from './expressionEngine';
import { inrWords, applyRounding } from '../currency';
import { formatMinutesToHM } from '../duration';
import {
  buildFormatAData,
  buildFormatBData,
  renderInvoiceLayoutHtml,
  InvoiceLayoutData,
  IssuingCompany,
  InvoiceRecipient,
  fmtContractPeriod,
  fmtDDMMYYYY,
  fmtLongDate,
  fmtShortMonthDate,
} from '../invoiceFormats';

export interface RenderContext {
  invoice: {
    id?: string;
    number: string;
    date: string;
    periodText?: string;
    status?: string;
    dateIso?: string;          // YYYY-MM-DD
    dueDateIso?: string;       // YYYY-MM-DD
    periodFromIso?: string;
    periodToIso?: string;
    discount?: number;
    paid?: number;
    gstPercent?: number;
    promoText?: string;
  };
  supplier: {
    legalName: string;
    tradeName?: string;
    address: string;
    phone: string;
    email?: string;
    pan?: string;
    gstin?: string;
    bankName?: string;
    bankAccountNo?: string;
    bankIfsc?: string;
    bankBranch?: string;
    upiId?: string;
    logoUrl?: string;
    contactPerson?: string;
    secondaryPhone?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  customer: {
    name: string;
    tradeName?: string;
    billingAddress: string;
    gstin?: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    pan?: string;
    entityType?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  contract: {
    name: string;
    agreementNo?: string;
    vehiclePlate?: string;
    driverName?: string;
    sacCode?: string;
    agreementDateIso?: string;
    validToIso?: string;
    placeOfSupply?: string;
    serviceDescription?: string;
    extraHourRate?: number;
    extraKmRate?: number;
    includedHours?: number;
    includedKm?: number;
  };
  outputs: Record<string, any>;
  rows: Record<string, any>[];
}

export interface RenderedColumnHeader {
  id: string;
  label: string;
  align: 'left' | 'center' | 'right';
  width?: string;
}

export interface RenderedCell {
  columnId: string;
  rawValue: any;
  formattedText: string;
  align: 'left' | 'center' | 'right';
}

export interface RenderedRow {
  index: number;
  cells: RenderedCell[];
}

export interface RenderedBreakupItem {
  id: string;
  label: string;
  rawValue: any;
  formattedText: string;
}

export interface RenderedInvoice {
  templateId: string;
  templateVersion: number;
  title: string;
  supplier: RenderContext['supplier'];
  customer: RenderContext['customer'];
  metaFields: { key: string; label: string; value: string }[];
  columns: RenderedColumnHeader[];
  rows: RenderedRow[];
  breakupRows: RenderedBreakupItem[];
  subtotal: number;
  roundOff: number;
  totalAmount: number;
  amountInWords: string;
  terms: string[];
  signature: {
    title: string;
    subtitle: string;
  };
  bankDetails?: {
    accountName: string;
    bankName: string;
    branch: string;
    accountNo: string;
    ifsc: string;
    upiId?: string;
  };
  styleTokens: InvoiceTemplate['styleTokens'];
  annexure: InvoiceTemplate['annexure'];
  /** Present for the fixed Format A / Format B layouts; the exact HTML used by preview and PDF. */
  layoutData?: InvoiceLayoutData;
  layoutHtml?: string;
}

function issuerFrom(ctx: RenderContext): IssuingCompany {
  const sup = ctx.supplier;
  const cityLine = [sup.city, sup.state, sup.city || sup.state ? 'India' : ''].filter(Boolean).join(', ');
  const line = [sup.address, cityLine].filter(Boolean).join(', ') + (sup.pincode ? ` - ${sup.pincode}` : '');
  return {
    tradeName: sup.tradeName || sup.legalName,
    contactPerson: sup.contactPerson || (sup.legalName && sup.legalName !== sup.tradeName ? sup.legalName : undefined),
    addressLines: line.trim() ? [line] : [],
    phones: [sup.phone, sup.secondaryPhone].filter((p): p is string => Boolean(p && p.trim())),
    email: sup.email || undefined,
    pan: sup.pan || undefined,
    gstin: sup.gstin || undefined,
    logoUrl: sup.logoUrl,
  };
}

function recipientFrom(ctx: RenderContext): InvoiceRecipient {
  const c = ctx.customer;
  const tail = [c.city, c.state].filter(Boolean).join(', ') + (c.pincode ? ` - ${c.pincode}` : '');
  return {
    name: c.name,
    entityType: c.entityType,
    addressLines: [c.billingAddress, tail].filter((l): l is string => Boolean(l && l.trim().length > 0)),
    pan: c.pan || undefined,
    gstin: c.gstin || undefined,
    phone: c.phone || undefined,
    email: c.email || undefined,
    contactPerson: c.contactPerson || undefined,
  };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

/** Builds Format A / Format B layout data from the same context the generic renderer uses. */
export function buildLayoutData(template: InvoiceTemplate, ctx: RenderContext): InvoiceLayoutData | undefined {
  if (!template.layout) return undefined;
  const inv = ctx.invoice;
  const out = ctx.outputs || {};
  const rounding = template.totals.rounding;
  const promoText = inv.promoText ?? template.footer.promoText;

  if (template.layout === 'format_a_monthly') {
    return buildFormatAData({
      issuer: issuerFrom(ctx),
      recipient: recipientFrom(ctx),
      contract: {
        agreementNo: ctx.contract.agreementNo || '',
        agreementDate: ctx.contract.agreementDateIso ? fmtDDMMYYYY(ctx.contract.agreementDateIso) : '',
        validUpTo: ctx.contract.validToIso ? fmtShortMonthDate(ctx.contract.validToIso) : '',
        invoiceNo: inv.number,
        invoiceDate: inv.dateIso ? fmtLongDate(inv.dateIso) : inv.date,
        dueDate: inv.dueDateIso ? fmtLongDate(inv.dueDateIso) : undefined,
        placeOfSupply: ctx.contract.placeOfSupply || '',
        sacCode: ctx.contract.sacCode || '',
      },
      serviceDescription: ctx.contract.serviceDescription || 'Supply and maintenance of vehicle with driver',
      period:
        inv.periodFromIso && inv.periodToIso
          ? fmtContractPeriod(inv.periodFromIso, inv.periodToIso)
          : inv.periodText || '',
      calc: {
        fixedKm: Number(out.fixedKm || 0),
        totalKmUsed: Number(out.totalKmUsed || 0),
        contractWorkingDays: Number(out.contractWorkingDays || 0),
        extraKm: Number(out.extraKm || 0),
        totalExtraMinutes: Number(out.totalExtraMinutes || 0),
        extraDaysCount: Number(out.extraDaysCount || 0),
        extraDaysAmount: Number(out.extraDaysAmount || 0),
        monthlyFixedAmount: Number(out.monthlyFixedAmount ?? out.fixedAmount ?? 0),
        extraHoursAmount: Number(out.extraHoursAmount || 0),
        extraKmAmount: Number(out.extraKmAmount || 0),
        nightBataAmount: Number(out.nightBataAmount || 0),
        outstationBataAmount: Number(out.outstationBataAmount || 0),
        airportTaxAmount: Number(out.airportTaxAmount || 0),
        tollPermitAmount: Number(out.tollPermitAmount || 0),
        subtotal: Number(out.subtotal || 0),
      },
      rates: { extraHourRate: ctx.contract.extraHourRate ?? 0, extraKmRate: ctx.contract.extraKmRate ?? 0 },
      rounding,
      discount: inv.discount,
      gstPercent: inv.gstPercent,
      paid: inv.paid,
      promoText,
    });
  }

  // Format B - one line per vehicle per day
  const rows = (ctx.rows || []) as any[];
  const issued = inv.dateIso ? fmtShortMonthDate(inv.dateIso) : inv.date;
  return buildFormatBData({
    issuer: issuerFrom(ctx),
    recipient: recipientFrom(ctx),
    invoiceNo: inv.number,
    issuedDate: issued,
    dueDate: inv.dueDateIso ? fmtShortMonthDate(inv.dueDateIso) : issued,
    lines: rows.map((r) => ({
      date: ISO_DATE.test(String(r.date)) ? fmtDDMMYYYY(String(r.date)) : String(r.date || ''),
      vehicleType: String(r.vehicleType || ''),
      vehicleName: String(r.vehicleName || r.vehiclePlate || r.vehicleSlot || ''),
      totalMinutes: Number(r.totalMinutes ?? r.durationMinutes ?? 0),
      totalKm: Number(r.totalKm ?? r.usedKm ?? 0),
      rate: Number(r.baseAmount || 0),
      additionalMinutes: Number(r.additionalMinutes ?? r.extraMinutes ?? 0),
      additionalKm: Number(r.additionalKm ?? r.extraKm ?? 0),
      extras: Number(r.extrasAmount || 0),
      extrasLabel: r.extrasLabel || undefined,
      amount: Number(r.lineTotal || 0),
      description: String(r.description || ''),
    })),
    rounding,
    discount: inv.discount,
    gstPercent: inv.gstPercent,
    paid: inv.paid,
    promoText,
  });
}

export function formatValue(val: any, format: InvoiceColumnDefinition['format']): string {
  if (val === null || val === undefined || val === '') return '-';

  switch (format) {
    case 'money': {
      const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^\d.-]/g, ''));
      if (isNaN(num)) return '-';
      return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    case 'km': {
      const num = typeof val === 'number' ? val : parseFloat(String(val));
      if (isNaN(num)) return '-';
      return `${Math.round(num * 100) / 100} KM`;
    }
    case 'HH:MM': {
      if (typeof val === 'number') {
        return formatMinutesToHM(val);
      }
      return String(val);
    }
    case 'number': {
      const num = typeof val === 'number' ? val : parseFloat(String(val));
      if (isNaN(num)) return '-';
      return num.toLocaleString('en-IN');
    }
    case 'date':
    case 'text':
    default:
      return String(val);
  }
}

/**
 * Pure function: renders an InvoiceTemplate with runtime context into RenderedInvoice.
 */
export function renderInvoiceTemplate(
  template: InvoiceTemplate,
  context: RenderContext
): RenderedInvoice {
  // 1. Meta fields
  const metaFields = template.header.metaFields.map((field) => {
    const val = evaluateFormula(field.source, context);
    return {
      key: field.key,
      label: field.label,
      value: val !== null && val !== undefined ? String(val) : '-',
    };
  });

  // 2. Visible table columns
  const visibleColumns = template.lineTable.columns.filter((c) => c.show !== false);
  const columnHeaders: RenderedColumnHeader[] = visibleColumns.map((c) => ({
    id: c.id,
    label: c.label,
    align: c.align,
    width: c.width,
  }));

  // 3. Render line rows
  const renderedRows: RenderedRow[] = context.rows.map((row, index) => {
    const rowContext = { ...context, ...row, row: { ...row, index: index + 1 } };
    const cells: RenderedCell[] = visibleColumns.map((col) => {
      const rawValue = evaluateFormula(col.source, rowContext);
      const formattedText = formatValue(rawValue, col.format);
      return {
        columnId: col.id,
        rawValue,
        formattedText,
        align: col.align,
      };
    });
    return {
      index: index + 1,
      cells,
    };
  });

  // 4. Render breakup rows
  const renderedBreakup: RenderedBreakupItem[] = [];
  for (const item of template.breakupRows) {
    if (item.condition) {
      const conditionMet = evaluateFormula(item.condition, context);
      if (!conditionMet) continue;
    }
    const rawVal = evaluateFormula(item.source, context);
    if (rawVal !== null && rawVal !== undefined) {
      renderedBreakup.push({
        id: item.id,
        label: item.label,
        rawValue: rawVal,
        formattedText: formatValue(rawVal, item.format),
      });
    }
  }

  // 5. Compute subtotal & totals
  const subtotal = Number(context.outputs.subtotal || context.outputs.totalAmount || 0);
  const rounding = applyRounding(subtotal, template.totals.rounding);
  const totalAmount = rounding.rounded;
  const roundOff = rounding.roundOff;
  const amountInWords = inrWords(totalAmount);

  // 6. Bank details
  const bankDetails = template.footer.bankDetails && context.supplier.bankAccountNo
    ? {
        accountName: context.supplier.legalName || context.supplier.tradeName || '',
        bankName: context.supplier.bankName || '',
        branch: context.supplier.bankBranch || '',
        accountNo: context.supplier.bankAccountNo || '',
        ifsc: context.supplier.bankIfsc || '',
        upiId: context.supplier.upiId,
      }
    : undefined;

  const signatureTitle = template.footer.signatureBlock.title
    ? (template.footer.signatureBlock.title.startsWith('For ') && context.supplier.tradeName
        ? `For ${context.supplier.tradeName}`
        : template.footer.signatureBlock.title)
    : 'Authorised Signatory';

  const layoutData = buildLayoutData(template, context);
  const layoutTotals = layoutData
    ? {
        subtotal: layoutData.money.subtotal,
        roundOff: layoutData.money.roundOff,
        totalAmount: layoutData.money.total,
        amountInWords: layoutData.money.amountInWords,
      }
    : { subtotal, roundOff, totalAmount, amountInWords };

  return {
    layoutData,
    layoutHtml: layoutData ? renderInvoiceLayoutHtml(layoutData) : undefined,
    templateId: template.id,
    templateVersion: template.version,
    title: template.header.titleText,
    supplier: context.supplier,
    customer: context.customer,
    metaFields,
    columns: columnHeaders,
    rows: renderedRows,
    breakupRows: renderedBreakup,
    ...layoutTotals,
    terms: template.footer.termsAndConditions,
    signature: {
      title: signatureTitle,
      subtitle: template.footer.signatureBlock.subtitle || 'Authorised Signatory',
    },
    bankDetails,
    styleTokens: template.styleTokens,
    annexure: template.annexure,
  };
}
