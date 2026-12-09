import {
  RenderedInvoice,
  RenderContext,
  renderInvoiceTemplate,
  format2VTLTemplate,
  format1SchoolTemplate,
  calculateMonthlyFixedInvoice,
  calculateFormat1Invoice,
  MonthlyFixedContractParams,
  PerTripPackageParams,
  monthEndIso,
  fmtContractPeriod,
  fmtLongDate,
  fmtHours,
} from '../engine';
import { SupplierProfile } from '../types';
import { ledgerService } from './ledgerService';
import { MastersService } from './mastersService';
import { TemplateService } from './templateService';
import { SettingsService } from './settingsService';
import { INITIAL_SUPPLIERS, LEGACY_SUPPLIER_IDS } from '../data/initialSuppliers';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface CheckMonthReadinessResult {
  canProceed: boolean;
  totalDaysInMonth: number;
  loggedDaysCount: number;
  runDaysCount: number;
  missingDays: string[];
  anomalies: Array<{
    id: string;
    entryDate: string;
    type: string;
    description: string;
    severity: 'info' | 'warning' | 'critical';
    acknowledged: boolean;
  }>;
  unacknowledgedAnomaliesCount: number;
  contractStatus: string;
  isRenewalPending: boolean;
  requiresAdminOverride: boolean;
  adminOverrideReasonProvided: boolean;
  coordinatorApprovalStatus: {
    status: string;
    approvedBy?: string;
    coordinatorDesignation?: string;
    approvedAt?: string;
  };
  warnings: string[];
  blockers: string[];
}

export interface InvoiceDiffResult {
  hasPreviousPeriod: boolean;
  previousPeriodLabel: string;
  currentPeriodLabel: string;
  previousTotal: number;
  currentTotal: number;
  differenceAmount: number;
  itemizedDifferences: Array<{
    item: string;
    previousValue: string;
    currentValue: string;
    impactDescription: string;
  }>;
}

export interface IssueInvoiceParams {
  supplierId: string;
  /** null for a one-time customer billed through Quick Invoice (details live in the snapshot) */
  customerId: string | null;
  contractId?: string | null;
  periodFrom: string;
  periodTo: string;
  totalAmount: number;
  snapshotJson: RenderedInvoice;
  templateId: string;
  templateVersion: number;
  issuedBy: string;
  adminOverrideReason?: string;
  breakupJson?: any;
  seriesPrefix?: string;
  issueDate?: string; // YYYY-MM-DD printed as the invoice date
  dueDate?: string; // YYYY-MM-DD; defaults to issue date + customer's payment terms
}

export interface IssueInvoiceResult {
  invoiceId: string;
  invoiceNumber: string;
  status: 'locked';
  totalAmount: number;
  lockedTripsCount: number;
  lockedAt: string;
  pdfPath?: string;
  screenshotPath?: string;
}

const inrFmt = (n: number): string =>
  '₹' + (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const addDaysIso = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (days || 0));
  return d.toISOString().slice(0, 10);
};

/**
 * Issuing company for a contract. Uses the profiles edited in Settings (browser storage) when present,
 * otherwise the seeded profiles. Previously the lookup compared database ids with local-only ids and
 * always fell back to the first profile, so VTL invoices were printed on the StarCiti letterhead.
 */
export function resolveSupplierProfile(supplierId?: string | null): SupplierProfile {
  let profiles: SupplierProfile[] = INITIAL_SUPPLIERS;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('starciti_supplier_profiles');
      if (raw) {
        const parsed: SupplierProfile[] = JSON.parse(raw);
        profiles = parsed.map((p) => ({ ...p, id: LEGACY_SUPPLIER_IDS[p.id] || p.id }));
      }
    }
  } catch {
    /* storage unavailable - use seeded profiles */
  }
  return (
    profiles.find((p) => p.id === supplierId) ||
    INITIAL_SUPPLIERS.find((p) => p.id === supplierId) ||
    profiles.find((p) => p.isDefault) ||
    INITIAL_SUPPLIERS[0]
  );
}

export class InvoiceService {
  /**
   * Screen 1: Check Month Readiness
   */
  public static checkMonthReadiness(
    contractId: string,
    monthStr: string, // YYYY-MM
    adminOverrideReason?: string,
    existingInvoiceNumber?: string | null
  ): CheckMonthReadinessResult {
    const contract = MastersService.getContractSync(contractId);
    const [year, month] = monthStr.split('-').map(Number);
    const totalDaysInMonth = new Date(year, month, 0).getDate();

    // Get entries
    const entries = ledgerService.getEntries(contractId, monthStr);
    const loggedDates = new Set(entries.map((e) => e.date));

    // Find missing days
    const missingDays: string[] = [];
    for (let day = 1; day <= totalDaysInMonth; day++) {
      const dStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (!loggedDates.has(dStr)) {
        missingDays.push(dStr);
      }
    }

    const runDaysCount = entries.filter((e) => e.dayStatus === 'RUN' || e.dayStatus === 'SUBSTITUTE').length;

    // Detect anomalies
    const anomalies = ledgerService.detectAnomalies(contractId, monthStr).map((a) => ({
      ...a,
      acknowledged: ledgerService.isAnomalyAcknowledged(a.id),
    }));
    const unacknowledged = anomalies.filter((a) => !a.acknowledged);

    // Dynamic contract status from contract record
    const contractStatus = contract?.status || 'active';
    const isRenewalPending = contractStatus === 'renewal_pending';
    const adminReasonTrimmed = adminOverrideReason?.trim() || '';
    const adminOverrideReasonProvided = adminReasonTrimmed.length > 0;

    const coordinatorApproval = ledgerService.getApprovalStatus(contractId, monthStr);

    const warnings: string[] = [];
    const blockers: string[] = [];

    if (isRenewalPending) {
      if (!adminOverrideReasonProvided) {
        blockers.push('Contract agreement status is "Renewal pending". Admin override with a mandatory justification reason is required to proceed.');
      } else {
        warnings.push(`Contract renewal pending override applied: "${adminReasonTrimmed}"`);
      }
    }

    if (unacknowledged.length > 0) {
      warnings.push(`${unacknowledged.length} anomaly/anomalies require review or office acknowledgment.`);
    }

    if (coordinatorApproval.status !== 'approved' && SettingsService.rulesCache.approvalGateMode === 'mandatory') {
      blockers.push('Customer sign-off of the ledger is mandatory (Settings > Rules) and has not been received.');
    } else if (coordinatorApproval.status !== 'approved') {
      warnings.push('Customer coordinator logbook approval is currently pending (soft-gate: office override permitted).');
    }

    // Nothing to bill: previously a month with no ledger rows was issued at the full fixed amount (or ₹0)
    if (runDaysCount === 0) {
      blockers.push(`No working days are logged for ${monthStr}. Enter or import the Daily Trip Ledger before invoicing.`);
    }
    if (missingDays.length > 0 && entries.length > 0) {
      warnings.push(`${missingDays.length} day(s) of ${monthStr} have no ledger row (${missingDays.slice(0, 5).map((d) => d.slice(8)).join(', ')}${missingDays.length > 5 ? ', …' : ''}).`);
    }
    const pricing = InvoiceService.resolvePricing(contractId, monthStr);
    if (pricing.blocker) blockers.push(pricing.blocker);
    if (pricing.warning) warnings.push(pricing.warning);
    if (existingInvoiceNumber) {
      blockers.push(`Invoice ${existingInvoiceNumber} has already been issued for this contract and month. Cancel it in Receivables before issuing a replacement.`);
    }

    const canProceed = blockers.length === 0;

    return {
      canProceed,
      totalDaysInMonth,
      loggedDaysCount: entries.length,
      runDaysCount,
      missingDays,
      anomalies,
      unacknowledgedAnomaliesCount: unacknowledged.length,
      contractStatus,
      isRenewalPending,
      requiresAdminOverride: isRenewalPending && !adminOverrideReasonProvided,
      adminOverrideReasonProvided,
      coordinatorApprovalStatus: {
        status: coordinatorApproval.status,
        approvedBy: coordinatorApproval.approvedBy,
        coordinatorDesignation: coordinatorApproval.coordinatorDesignation,
        approvedAt: coordinatorApproval.approvedAt,
      },
      warnings,
      blockers,
    };
  }

  /**
   * Which contract terms (monthly) or rate card (per-trip) prices this month, and why it cannot be priced.
   * Previously a month outside every term version silently used empty pricing (₹0 invoices) or the
   * contract's draft pricing_params (billing a month before the contract started).
   */
  public static resolvePricing(
    contractId: string,
    monthStr: string
  ): { blocker?: string; warning?: string } {
    const contract = MastersService.getContractSync(contractId);
    if (!contract) return { blocker: 'Contract not found. Reload the page and pick the contract again.' };
    const periodFrom = `${monthStr}-01`;
    const periodTo = monthEndIso(monthStr);
    const isMonthly = contract.billingStyle ? contract.billingStyle === 'format_a' : contract.pricingModel === 'monthly_fixed';
    if (isMonthly) {
      const terms = MastersService.getTermsSync(contractId);
      const term = InvoiceService.termForPeriod(contractId, periodFrom, periodTo);
      if (term) {
        if (term.effectiveFrom > periodFrom || term.effectiveTo < periodTo) {
          return {
            warning: `Contract terms only cover ${term.effectiveFrom} to ${term.effectiveTo}; the full monthly amount is charged for ${monthStr}.`,
          };
        }
        return {};
      }
      if (terms.length > 0) {
        const ranges = terms.map((t) => `${t.effectiveFrom} to ${t.effectiveTo}`).join('; ');
        return {
          blocker: `No contract terms are in force for ${monthStr} (terms on file: ${ranges}). Renew or revise the contract in Customers & Contracts first.`,
        };
      }
      if (!(Number(contract.pricingParams?.fixed_amount) > 0)) {
        return { blocker: 'This contract has no pricing terms. Add terms in Customers & Contracts → Manage contract.' };
      }
      return { warning: 'No versioned terms on file; pricing comes from the contract defaults.' };
    }
    const rc = MastersService.getRateCardSync(contractId);
    if (!rc && !(Number(contract.pricingParams?.base_amount) > 0)) {
      return { blocker: 'This per-trip contract has no rate card. Add one in Settings → Tariffs before invoicing.' };
    }
    return {};
  }

  /** Term covering the period start, else any version overlapping the month (e.g. a contract that starts mid-month). */
  private static termForPeriod(contractId: string, periodFrom: string, periodTo: string) {
    return (
      MastersService.getTermsForDateSync(contractId, periodFrom) ||
      MastersService.getTermsSync(contractId).find((t) => t.effectiveFrom <= periodTo && t.effectiveTo >= periodFrom)
    );
  }

  /** An invoice already issued (not cancelled) for this contract and month, if any. */
  public static async findExistingInvoice(contractId: string, monthStr: string): Promise<string | null> {
    if (!isSupabaseConfigured) return null;
    const { data, error } = await supabase
      .from('invoices')
      .select('invoice_number,status')
      .eq('contract_id', contractId)
      .lte('period_from', monthEndIso(monthStr))
      .gte('period_to', `${monthStr}-01`)
      .neq('status', 'cancelled');
    if (error || !data || data.length === 0) return null;
    return data.map((d: any) => d.invoice_number).join(', ');
  }

  /**
   * Screen 2: Review Calculation & Template Preview
   */
  /** Invoice date for a period: the month's last day once the month is over (as on the VTL sample), else today. */
  public static defaultInvoiceDate(monthStr: string): string {
    const end = monthEndIso(monthStr);
    const today = new Date().toISOString().slice(0, 10);
    return today > end ? end : today;
  }

  public static getReviewDetails(
    contractId: string,
    monthStr: string,
    options: {
      legacyMode?: boolean;
      invoiceNumber?: string;
      invoiceDateIso?: string;
      discount?: number;
      paid?: number;
      gstPercent?: number;
    } = {}
  ): {
    rendered: RenderedInvoice;
    calculation: any;
    diff: InvoiceDiffResult;
    whyThisAmountBreakdown: Array<{ label: string; formula: string; amount: string; note: string }>;
    context: RenderContext;
    /** Ledger rows and contract figures printed as the log-book annexure (stored with the issued snapshot). */
    annexure: { entries: any[]; ledgerMeta: { includedMinutesPerDay: number; nightBataRate: number; outstationBataRate: number; title?: string } };
  } {
    const contract = MastersService.getContractSync(contractId);
    const customer = MastersService.getCustomerSync(contract?.customerId || '');
    const supplier = resolveSupplierProfile(contract?.supplierId);

    const periodFrom = `${monthStr}-01`;
    const periodTo = monthEndIso(monthStr); // was hard-coded "-31" (wrong for 30-day months)
    const invoiceDateIso = options.invoiceDateIso || InvoiceService.defaultInvoiceDate(monthStr);

    const pricingModel = contract?.pricingModel || 'monthly_fixed';
    // Billing style is chosen per contract: fixed monthly (Format A) or usage-based itemised (Format B)
    const isMonthly = contract?.billingStyle ? contract.billingStyle === 'format_a' : pricingModel === 'monthly_fixed';
    const templateId = contract?.invoiceFormat || (isMonthly ? 'template-inv-format2-vtl' : 'template-inv-format1-school');
    const baseTemplate =
      TemplateService.getTemplateByIdSync(templateId) || (isMonthly ? format2VTLTemplate : format1SchoolTemplate);
    const rounding = (supplier.roundingMode || baseTemplate.totals.rounding || 'down') as 'down' | 'nearest' | 'none';
    const template = { ...baseTemplate, totals: { ...baseTemplate.totals, rounding } };

    const entries = ledgerService.getEntries(contractId, monthStr);
    let calc: any;
    let rows: any[] = [];
    let whyThisAmountBreakdown: Array<{ label: string; formula: string; amount: string; note: string }> = [];
    let extraHourRate = 0;
    let extraKmRate = 0;
    let ledgerMeta = { includedMinutesPerDay: 0, nightBataRate: 0, outstationBataRate: 0 } as {
      includedMinutesPerDay: number; nightBataRate: number; outstationBataRate: number; title?: string;
    };

    if (isMonthly) {
      // Versioned contract terms valid for this billing period (e.g. Aug 2025 = 2,700 km / 10 h, Aug 2026 = 3,000 km / 12 h)
      const term = InvoiceService.termForPeriod(contractId, periodFrom, periodTo);
      // Contract defaults only apply when the contract has no versioned terms at all
      const pp = MastersService.getTermsSync(contractId).length === 0 ? contract?.pricingParams || {} : {};
      const vtlParams: MonthlyFixedContractParams = {
        fixedAmount: term?.fixedAmount ?? Number(pp.fixed_amount ?? 0),
        includedKm: term?.includedKm ?? Number(pp.included_km ?? 0),
        includedHoursPerDay: term?.includedHoursPerDay ?? Number(pp.included_hours ?? 0),
        extraKmRate: term?.extraKmRate ?? Number(pp.extra_km_rate ?? 0),
        extraHourRate: term?.extraHourRate ?? Number(pp.extra_hour_rate ?? 0),
        nightBataRate: term?.nightBata ?? Number(pp.night_bata ?? 0),
        outstationBataRate: term?.outstationBata ?? Number(pp.outstation_bata ?? 0),
        contractWorkingDays: term?.workingDays ?? Number(pp.working_days ?? 30),
        extraDayRate: term?.extraDayRate ?? 0,
        roundingMode: rounding,
        legacyDecimalHoursBug: options.legacyMode,
      };
      extraHourRate = vtlParams.extraHourRate;
      extraKmRate = vtlParams.extraKmRate;
      ledgerMeta = {
        includedMinutesPerDay: vtlParams.includedHoursPerDay * 60,
        nightBataRate: vtlParams.nightBataRate,
        outstationBataRate: vtlParams.outstationBataRate,
        title: `${customer?.name || 'Customer'} Log Book - ${fmtContractPeriod(periodFrom, periodTo)}`,
      };

      calc = calculateMonthlyFixedInvoice(periodFrom, periodTo, entries, vtlParams);
      const serviceDescription = contract?.serviceDescription || 'Supply and maintenance of vehicle with driver';
      rows = [
        {
          index: 1,
          description: serviceDescription,
          fixedKm: calc.fixedKm,
          usedKm: calc.totalKmUsed,
          period: fmtContractPeriod(periodFrom, periodTo),
          workingDays: calc.contractWorkingDays,
          extraKm: calc.extraKm,
          extraMinutes: calc.totalExtraMinutes,
          extraDays: calc.extraDaysCount,
          amount: calc.monthlyFixedAmount,
        },
      ];

      whyThisAmountBreakdown = [
        {
          label: `Monthly fixed amount (${vtlParams.includedKm} KM / ${vtlParams.contractWorkingDays} days)`,
          formula: `Contract rate card, ${vtlParams.includedHoursPerDay} duty hours per day`,
          amount: inrFmt(calc.monthlyFixedAmount),
          note: term ? `Terms effective ${term.effectiveFrom} to ${term.effectiveTo}` : 'No versioned terms found - check contract',
        },
        {
          label: `Extra hours (${fmtHours(calc.totalExtraMinutes)} = ${calc.totalExtraMinutes} min)`,
          formula: options.legacyMode
            ? `${calc.extraHoursDecimal} × ₹${vtlParams.extraHourRate} (old spreadsheet treats ${fmtHours(calc.totalExtraMinutes)} as a decimal)`
            : `(${calc.totalExtraMinutes} min ÷ 60) × ₹${vtlParams.extraHourRate}/hr`,
          amount: inrFmt(calc.extraHoursAmount),
          note: 'Hours above the daily duty allowance, from ledger clock times',
        },
        {
          label: `Extra KM (${calc.extraKm} km)`,
          formula: `${calc.extraKm} km × ₹${vtlParams.extraKmRate}/km`,
          amount: inrFmt(calc.extraKmAmount),
          note: `Used ${calc.totalKmUsed} km vs ${vtlParams.includedKm} km minimum`,
        },
        {
          label: 'Night bata',
          formula: `${calc.nightBataDays || 0} day(s) × ₹${vtlParams.nightBataRate}`,
          amount: inrFmt(calc.nightBataAmount || 0),
          note: 'Days marked night bata in the ledger',
        },
        {
          label: 'Outstation bata',
          formula: `${calc.outstationBataDays || 0} day(s) × ₹${vtlParams.outstationBataRate}`,
          amount: inrFmt(calc.outstationBataAmount || 0),
          note: 'Days marked outstation in the ledger',
        },
        {
          label: 'Airport tax',
          formula: 'At actuals from ledger',
          amount: inrFmt(calc.airportTaxAmount || 0),
          note: '',
        },
        {
          label: 'Toll & permit',
          formula: 'At actuals from ledger',
          amount: inrFmt(calc.tollPermitAmount || 0),
          note: '',
        },
      ];
    } else {
      const rc = MastersService.getRateCardSync(contractId);
      const pp = contract?.pricingParams || {};
      const packageParams: PerTripPackageParams = {
        baseAmount: rc?.baseAmount ?? Number(pp.base_amount ?? 0),
        includedHours: rc?.includedHours ?? Number(pp.included_hours ?? 0),
        includedKm: rc?.includedKm ?? Number(pp.included_km ?? 0),
        extraHourRate: rc?.extraHourRate ?? Number(pp.extra_hour_rate ?? 0),
        extraKmRate: rc?.extraKmRate ?? Number(pp.extra_km_rate ?? 0),
        roundingMode: rounding,
      };
      extraHourRate = packageParams.extraHourRate;
      extraKmRate = packageParams.extraKmRate;
      ledgerMeta = { includedMinutesPerDay: packageParams.includedHours * 60, nightBataRate: 0, outstationBataRate: 0 };

      // Only real ledger rows are billed. (Previously, an empty month silently printed 8 made-up school lines.)
      calc = calculateFormat1Invoice(entries, packageParams);
      rows = calc.rows;
      whyThisAmountBreakdown = calc.rows.map((item: any, idx: number) => ({
        label: `Line ${idx + 1}: ${item.date} ${item.vehicleName || item.vehicleType}`,
        formula: `Rate ₹${packageParams.baseAmount} + add'l hrs ₹${item.additionalHoursAmount || 0} + add'l km ₹${item.additionalKmAmount || 0}${item.extrasAmount ? ` + extras ₹${item.extrasAmount}` : ''}`,
        amount: inrFmt(item.lineTotal),
        note: item.description || `${item.usedKm} KM, ${item.durationFormatted} hrs`,
      }));
    }

    const dueDays = customer?.paymentTermsDays || 0;
    const dueDateIso = addDaysIso(invoiceDateIso, dueDays);

    const context: RenderContext = {
      invoice: {
        number: options.invoiceNumber || 'DRAFT',
        date: fmtLongDate(invoiceDateIso),
        dateIso: invoiceDateIso,
        dueDateIso,
        periodText: fmtContractPeriod(periodFrom, periodTo),
        periodFromIso: periodFrom,
        periodToIso: periodTo,
        discount: options.discount,
        paid: options.paid,
        gstPercent: options.gstPercent,
        promoText: supplier.promoText,
      },
      supplier: {
        legalName: supplier.legalName,
        tradeName: supplier.tradeName,
        contactPerson: supplier.contactPerson,
        address: supplier.address,
        city: supplier.city,
        state: supplier.state,
        pincode: supplier.pincode,
        phone: supplier.phone,
        secondaryPhone: supplier.secondaryPhone,
        email: supplier.email,
        pan: supplier.pan,
        gstin: supplier.gstin || undefined,
        bankName: supplier.bankName,
        bankAccountNo: supplier.accountNumber,
        bankIfsc: supplier.ifsc,
        upiId: supplier.upiId,
        logoUrl: supplier.logoUrl,
      },
      customer: {
        name: customer?.name || 'Customer',
        entityType: customer?.entityType || undefined,
        billingAddress: customer?.billingAddress || '',
        city: customer?.city || undefined,
        state: customer?.state || undefined,
        pincode: customer?.pincode || undefined,
        gstin: customer?.gstin || undefined,
        pan: customer?.pan || undefined,
        phone: customer?.phone || undefined,
        email: customer?.email || undefined,
        contactPerson: customer?.contactPerson || undefined,
      },
      contract: {
        name: contract?.agreementNo ? `Agreement ${contract.agreementNo}` : 'Vehicle Hire Contract',
        agreementNo: contract?.agreementNo,
        agreementDateIso: contract?.agreementDate,
        validToIso: contract?.validTo,
        placeOfSupply: contract?.placeOfSupply || [supplier.city, supplier.state].filter(Boolean).join(', '),
        serviceDescription: contract?.serviceDescription || undefined,
        sacCode: supplier.sacCode || '996601',
        extraHourRate,
        extraKmRate,
      },
      outputs: calc,
      rows,
    };
    const rendered = renderInvoiceTemplate(template, context);

    const diff: InvoiceDiffResult = {
      hasPreviousPeriod: false,
      previousPeriodLabel: 'No previous month recorded',
      currentPeriodLabel: monthStr,
      previousTotal: 0,
      currentTotal: rendered.totalAmount,
      differenceAmount: 0,
      itemizedDifferences: [],
    };

    return { rendered, calculation: calc, diff, whyThisAmountBreakdown, context, annexure: { entries, ledgerMeta } };
  }

  /**
   * Screen 3: Issue Invoice (Client execution calling PostgreSQL or fallback)
   */
  public static async issueInvoice(params: IssueInvoiceParams): Promise<IssueInvoiceResult> {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.rpc('issue_invoice_atomic', {
        p_supplier_id: params.supplierId,
        p_customer_id: params.customerId,
        p_contract_id: params.contractId || null,
        p_period_from: params.periodFrom,
        p_period_to: params.periodTo,
        p_total_amount: params.totalAmount,
        p_snapshot_json: params.snapshotJson,
        p_template_id: params.templateId,
        p_template_version: params.templateVersion,
        p_issued_by: params.issuedBy,
        p_admin_override_reason: params.adminOverrideReason || null,
        p_breakup_json: params.breakupJson || null,
        p_series_prefix: params.seriesPrefix || '',
        p_issue_date: params.issueDate || null,
        ...(params.dueDate ? { p_due_date: params.dueDate } : {}),
      });
      // Never report success for an invoice the database did not save (it used to invent an OFFLINE number)
      if (error) throw new Error(error.message);
      if (!data) throw new Error('The database did not return the issued invoice.');
      return {
        invoiceId: data.invoice_id,
        invoiceNumber: data.invoice_number,
        status: data.status,
        totalAmount: Number(data.total_amount),
        lockedTripsCount: data.locked_trips_count,
        lockedAt: data.locked_at,
      };
    }

    // Offline fallback: the real gap-free number can only come from the database series.
    const nextInvNo = `OFFLINE-${Date.now().toString().slice(-6)}`;

    return {
      invoiceId: 'inv-' + Date.now(),
      invoiceNumber: nextInvNo,
      status: 'locked',
      totalAmount: params.totalAmount,
      lockedTripsCount: 0,
      lockedAt: new Date().toISOString(),
    };
  }

  /**
   * Screen 4: WhatsApp Share URL Generator
   */
  public static getWhatsAppShareUrl(invoice: RenderedInvoice, recipientPhone?: string, issuedNumber?: string): string {
    const invoiceNo = issuedNumber || invoice.metaFields.find((m) => m.key === 'invoiceNo')?.value || '';
    const date = invoice.metaFields.find((m) => m.key === 'invoiceDate')?.value || '';
    const period = invoice.metaFields.find((m) => m.key === 'period')?.value || '';
    const total = '₹' + invoice.totalAmount.toLocaleString('en-IN') + '/-';

    const text = [
      `*TAX INVOICE / BILL NOTICE*`,
      `*${invoice.supplier.legalName}*`,
      `-----------------------------------------`,
      `*Invoice No:* ${invoiceNo}`,
      `*Date:* ${date}`,
      `*Billed To:* ${invoice.customer.name}`,
      `*Period:* ${period}`,
      `*Total Amount Payable:* ${total}`,
      `*Amount in Words:* ${invoice.amountInWords}`,
      `-----------------------------------------`,
      `Verified digital invoice and daily trip logbook annexure attached.`,
      `Payment may kindly be processed via RTGS/NEFT to ${invoice.bankDetails?.bankName || 'our bank account'}.`,
      `Thank you for your business!`,
    ].join('\n');

    const cleanPhone = recipientPhone ? recipientPhone.replace(/[^\d]/g, '') : '';
    const baseUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : 'https://wa.me/';
    return `${baseUrl}?text=${encodeURIComponent(text)}`;
  }
}
