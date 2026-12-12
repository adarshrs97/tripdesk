import {
  CustomerEnquiry,
  Quote,
  Booking,
  DutySlip,
  QuotePricingInput,
  QuoteExtraItem,
  AgentContact,
  TariffType,
  VehicleCategory,
  CustomerType,
  SalesSource,
  QuoteStatus,
  TripDetails,
  StayRequirement,
  FoodRequirement,
  ActivityLine,
  Traveller,
  CorporateDetails,
  HotelContractDetails,
  LongTermContractDetails,
  inferServiceType,
  ServiceType,
} from '../engine/dispatch/types';
import { calculateQuoteBreakdown, activitiesTotal } from '../engine/dispatch/quoteCalculator';
import { FlagsService } from './flagsService';
import { InternalFlag } from '../engine/flags';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { invalidateMasterLists } from './mastersService';
import type { RewardTerms } from '../engine/referrals';
import { ReferralService } from './referralService';
import { rewardBaseFromBreakdown } from '../engine/referrals';
import { MastersService, driverAssignability } from './mastersService';

export interface ActivityMasterItem {
  id: string;
  name: string;
  defaultRatePerPerson?: number | null;
  isActive: boolean;
}

export interface GuestRecord {
  id: string;
  name: string;
  phone?: string | null;
}

/** One row of the Quote Builder's "prefill from previous history" search. */
export interface HistoryMatch {
  kind: 'quote' | 'booking';
  id: string;
  number: string;
  date: string;
  customerName: string;
  customerPhone?: string;
  customerType: CustomerType;
  agentName?: string;
  status: string;
  summary: string;
  quote?: Quote;
}

export interface CreateQuoteParams {
  enquiryId?: string;
  serviceType?: ServiceType;
  supplierId: string;
  supplierName: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerType: CustomerType;
  salesSource?: SalesSource;
  agentName?: string;
  referrerId?: string;
  referrerName?: string;
  referralTerms?: RewardTerms;
  pickupLocation: string;
  dropLocation: string;
  startDate: string;
  endDate: string;
  tariffType: TariffType;
  vehicleCategory: VehicleCategory;
  pricingInput: QuotePricingInput;
  terms?: string[];
  trip?: TripDetails;
  stay?: StayRequirement;
  food?: FoodRequirement;
  activities?: ActivityLine[];
  travellers?: Traveller[];
  corporate?: CorporateDetails;
  hotelContract?: HotelContractDetails;
  longTerm?: LongTermContractDetails;
  specialRequirement?: string;
  preferredVehicleId?: string;
  preferredDriverId?: string;
  validDays?: number;
  extraItems?: QuoteExtraItem[];
  /** Office-only agent details: never on the customer quote. */
  agentContact?: AgentContact;
  region?: string;
}

const today = () => new Date().toISOString().slice(0, 10);
const nowIso = () => new Date().toISOString();
const uuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

const DEFAULT_TERMS = [
  'Starting and closing KM / hours calculated from/to office garage.',
  'Toll, state border taxes and parking fees payable as per actual receipts.',
  'Driver night bata applies for duties running between 22:00 and 06:00 hrs.',
  'Taxes extra as applicable.',
];

// ---------------------------------------------------------------------------
// Row mapping (enquiries / quotes / bookings tables, migration 20261125090000)
// ---------------------------------------------------------------------------
function quoteToRow(q: Quote): Record<string, any> {
  const {
    id, quoteNumber, enquiryId, supplierId, supplierName, customerType, salesSource, agentName,
    customerName, customerPhone, customerEmail, date, validUntil, status, rejectionReason,
    competitorDetails, winBackNotes, bookingId, breakdown, createdAt, updatedAt, ...payload
  } = q;
  return {
    id,
    quote_number: quoteNumber,
    enquiry_id: enquiryId && /^[0-9a-f-]{36}$/i.test(enquiryId) ? enquiryId : null,
    supplier_id: supplierId,
    supplier_name: supplierName,
    customer_type: customerType,
    sales_source: salesSource || 'direct',
    agent_name: agentName || null,
    customer_name: customerName,
    customer_phone: customerPhone || null,
    customer_email: customerEmail || null,
    quote_date: date,
    valid_until: validUntil || null,
    status,
    rejection_reason: rejectionReason || null,
    competitor_details: competitorDetails || null,
    win_back_notes: winBackNotes || null,
    grand_total: breakdown?.grandTotal || 0,
    booking_id: bookingId && /^[0-9a-f-]{36}$/i.test(bookingId) ? bookingId : null,
    payload: { ...payload, breakdown },
    created_at: createdAt,
    updated_at: updatedAt,
  };
}

function rowToQuote(r: any): Quote {
  const p = r.payload || {};
  return {
    ...p,
    id: r.id,
    quoteNumber: r.quote_number,
    enquiryId: r.enquiry_id || p.enquiryId,
    supplierId: r.supplier_id,
    supplierName: r.supplier_name,
    customerType: r.customer_type,
    salesSource: r.sales_source,
    agentName: r.agent_name || undefined,
    customerName: r.customer_name,
    customerPhone: r.customer_phone || '',
    customerEmail: r.customer_email || undefined,
    date: r.quote_date,
    validUntil: r.valid_until || '',
    status: r.status,
    rejectionReason: r.rejection_reason || undefined,
    competitorDetails: r.competitor_details || undefined,
    winBackNotes: r.win_back_notes || undefined,
    bookingId: r.booking_id || p.bookingId,
    breakdown: p.breakdown || { grandTotal: Number(r.grand_total || 0) },
    termsAndConditions: p.termsAndConditions || DEFAULT_TERMS,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  } as Quote;
}

function bookingToRow(b: Booking): Record<string, any> {
  const isUuid = (v?: string) => Boolean(v && /^[0-9a-f-]{36}$/i.test(v));
  return {
    id: b.id,
    booking_number: b.bookingNumber,
    quote_id: isUuid(b.quoteId) ? b.quoteId : null,
    supplier_id: b.supplierId,
    supplier_name: b.supplierName,
    customer_type: b.customerType || 'individual',
    sales_source: b.salesSource || 'direct',
    agent_name: b.agentName || null,
    customer_name: b.customerName,
    customer_phone: b.customerPhone || null,
    pickup_datetime: b.pickupDateTime || null,
    return_datetime: b.returnDateTime || null,
    pickup_address: b.pickupAddress || null,
    destination: b.destination || null,
    vehicle_category: b.vehicleCategory,
    allocated_vehicle_id: isUuid(b.allocatedVehicleId) ? b.allocatedVehicleId : null,
    allocated_vehicle_name: b.allocatedVehicleName || null,
    allocated_driver_id: isUuid(b.allocatedDriverId) ? b.allocatedDriverId : null,
    allocated_driver_name: b.allocatedDriverName || null,
    allocated_driver_phone: b.allocatedDriverPhone || null,
    advance_amount: b.advanceAmountReceived || 0,
    advance_payment_mode: b.advancePaymentMode || null,
    advance_payment_ref: b.advancePaymentRef || null,
    agreed_total: b.agreedEstimatedTotal || 0,
    status: b.status,
    special_instructions: b.specialInstructions || null,
    override_reason: b.overrideReason || null,
    invoice_id: isUuid(b.invoiceId) ? b.invoiceId : null,
    travellers: b.travellers || [],
    payload: {
      allocatedVehiclePlate: b.allocatedVehiclePlate,
      allocatedVehicleModel: b.allocatedVehicleModel,
      dutySlipId: b.dutySlipId,
      dutySlip: (b as any).dutySlip,
      invoiceId: b.invoiceId,
      invoiceNumber: (b as any).invoiceNumber,
      serviceType: b.serviceType,
      referrerId: b.referrerId,
      referrerName: b.referrerName,
      referralTerms: b.referralTerms,
    },
    created_at: b.createdAt,
    updated_at: b.updatedAt,
  };
}

function rowToBooking(r: any): Booking {
  const p = r.payload || {};
  return {
    id: r.id,
    bookingNumber: r.booking_number,
    quoteId: r.quote_id || undefined,
    supplierId: r.supplier_id,
    supplierName: r.supplier_name,
    customerName: r.customer_name,
    customerPhone: r.customer_phone || '',
    customerType: r.customer_type,
    salesSource: r.sales_source,
    agentName: r.agent_name || undefined,
    referrerId: p.referrerId,
    referrerName: p.referrerName,
    referralTerms: p.referralTerms,
    pickupDateTime: r.pickup_datetime || '',
    returnDateTime: r.return_datetime || '',
    pickupAddress: r.pickup_address || '',
    destination: r.destination || '',
    vehicleCategory: r.vehicle_category || 'sedan',
    allocatedVehicleId: r.allocated_vehicle_id || undefined,
    allocatedVehiclePlate: p.allocatedVehiclePlate,
    allocatedVehicleModel: p.allocatedVehicleModel,
    allocatedVehicleName: r.allocated_vehicle_name || undefined,
    allocatedDriverId: r.allocated_driver_id || undefined,
    allocatedDriverName: r.allocated_driver_name || undefined,
    allocatedDriverPhone: r.allocated_driver_phone || undefined,
    advanceAmountReceived: Number(r.advance_amount || 0),
    advancePaymentMode: r.advance_payment_mode || undefined,
    advancePaymentRef: r.advance_payment_ref || undefined,
    agreedEstimatedTotal: Number(r.agreed_total || 0),
    status: r.status,
    specialInstructions: r.special_instructions || undefined,
    overrideReason: r.override_reason || undefined,
    invoiceId: r.invoice_id || p.invoiceId,
    ...(p.invoiceNumber ? { invoiceNumber: p.invoiceNumber } : {}),
    ...(p.serviceType ? { serviceType: p.serviceType } : {}),
    dutySlipId: p.dutySlipId,
    ...(p.dutySlip ? { dutySlip: p.dutySlip } : {}),
    travellers: r.travellers || [],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function enquiryToRow(e: CustomerEnquiry): Record<string, any> {
  const { id, enquiryDate, customerType, salesSource, agentName, customerName, customerPhone, customerEmail, requirement, status, quoteId, createdAt, ...details } = e;
  return {
    id,
    enquiry_date: enquiryDate,
    customer_type: customerType,
    sales_source: salesSource || 'direct',
    agent_name: agentName || null,
    customer_name: customerName,
    customer_phone: customerPhone || null,
    customer_email: customerEmail || null,
    requirement: requirement || null,
    details,
    status,
    quote_id: quoteId && /^[0-9a-f-]{36}$/i.test(quoteId) ? quoteId : null,
    created_at: createdAt,
  };
}

function rowToEnquiry(r: any): CustomerEnquiry {
  return {
    ...(r.details || {}),
    id: r.id,
    enquiryDate: r.enquiry_date,
    customerType: r.customer_type,
    salesSource: r.sales_source,
    agentName: r.agent_name || undefined,
    customerName: r.customer_name,
    customerPhone: r.customer_phone || '',
    customerEmail: r.customer_email || undefined,
    requirement: r.requirement || undefined,
    status: r.status,
    quoteId: r.quote_id || undefined,
    createdAt: r.created_at,
  };
}

/** Best-effort write: the in-memory store is the offline fallback, the database is the record. */
async function dbUpsert(table: string, row: Record<string, any>): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    const { error } = await supabase.from(table).upsert(row);
    if (error) console.warn(`[dispatch] ${table} not saved to database:`, error.message);
  } catch (err) {
    console.warn(`[dispatch] ${table} not saved to database (offline):`, err);
  }
}

async function dbSelect<T>(table: string, map: (r: any) => T, order = 'created_at'): Promise<T[] | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data, error } = await supabase.from(table).select('*').order(order, { ascending: false });
    if (error || !data) return null;
    return data.map(map);
  } catch {
    return null;
  }
}

export interface BookingInvoiceDraft {
  bookingId: string;
  bookingNumber: string;
  /** Bill this saved customer (e.g. credit daily trips) instead of a one-time customer. */
  customerId?: string;
  customer: { name: string; phone: string; email: string };
  items: Array<{ description: string; quantity: number; unit: string; rate: number }>;
  taxRatePercent: number;
  advanceReceived: number;
  notes: string;
}

export class DispatchService {
  private static enquiries: CustomerEnquiry[] = [];
  private static quotes: Quote[] = [];
  private static bookings: Booking[] = [];
  private static dutySlips: DutySlip[] = [];
  private static activities: ActivityMasterItem[] = [
    'Scuba diving', 'Paragliding', 'Hiking', 'Boating', 'Zip-line', 'Cable car',
  ].map((name) => ({ id: `act-${name.toLowerCase().replace(/[^a-z]/g, '')}`, name, isActive: true }));
  private static guests: GuestRecord[] = [];

  /** Merge database rows into the cache (database wins for the same id). */
  private static merge<T extends { id: string }>(cache: T[], rows: T[] | null): T[] {
    if (!rows) return cache;
    const byId = new Map(cache.map((x) => [x.id, x]));
    for (const r of rows) byId.set(r.id, r);
    const merged = [...byId.values()].sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)));
    cache.splice(0, cache.length, ...merged);
    return cache;
  }

  // --- Enquiries ---
  static async getEnquiries(): Promise<CustomerEnquiry[]> {
    this.merge(this.enquiries, await dbSelect('enquiries', rowToEnquiry));
    return [...this.enquiries];
  }

  static async createEnquiry(input: Omit<CustomerEnquiry, 'id' | 'createdAt'>): Promise<CustomerEnquiry> {
    const newEnquiry: CustomerEnquiry = { ...input, id: uuid(), createdAt: nowIso() };
    this.enquiries.unshift(newEnquiry);
    await dbUpsert('enquiries', enquiryToRow(newEnquiry));
    return newEnquiry;
  }

  static async updateEnquiryStatus(id: string, status: CustomerEnquiry['status']): Promise<void> {
    const item = this.enquiries.find((e) => e.id === id);
    if (item) {
      item.status = status;
      await dbUpsert('enquiries', enquiryToRow(item));
    }
  }

  // --- Activity Master (§4.1a / §4.3) ---
  static async getActivities(): Promise<ActivityMasterItem[]> {
    const rows = await dbSelect(
      'activity_master',
      (r: any): ActivityMasterItem => ({ id: r.id, name: r.name, defaultRatePerPerson: r.default_rate_per_person, isActive: r.is_active !== false }),
      'name'
    );
    if (rows && rows.length > 0) this.activities = rows.sort((a, b) => a.name.localeCompare(b.name));
    return this.activities.filter((a) => a.isActive);
  }

  /** New activities can be added to the master at any time by Admin/Staff. */
  static async addActivity(name: string, defaultRatePerPerson?: number): Promise<ActivityMasterItem> {
    const clean = name.trim();
    const existing = this.activities.find((a) => a.name.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    const item: ActivityMasterItem = { id: uuid(), name: clean, defaultRatePerPerson: defaultRatePerPerson ?? null, isActive: true };
    this.activities.push(item);
    await dbUpsert('activity_master', { id: item.id, name: item.name, default_rate_per_person: item.defaultRatePerPerson, is_active: true });
    return item;
  }

  // --- Guests / travellers (fetch-or-enter, saved for future prefill) ---
  static async searchGuests(term: string): Promise<GuestRecord[]> {
    const t = term.trim().toLowerCase();
    if (t.length < 2) return [];
    const rows = await dbSelect('guests', (r: any): GuestRecord => ({ id: r.id, name: r.name, phone: r.phone }));
    if (rows) this.merge(this.guests as any, rows as any);
    const digits = t.replace(/[^0-9]/g, '');
    return this.guests
      .filter((g) => g.name.toLowerCase().includes(t) || (digits.length >= 3 && (g.phone || '').replace(/[^0-9]/g, '').includes(digits)))
      .slice(0, 10);
  }

  static async saveTravellers(travellers: Traveller[]): Promise<Traveller[]> {
    const saved: Traveller[] = [];
    for (const t of travellers) {
      if (!t.name?.trim()) continue;
      const match = this.guests.find(
        (g) => (t.guestId && g.id === t.guestId) || (t.phone && g.phone && g.phone.replace(/[^0-9]/g, '') === t.phone.replace(/[^0-9]/g, ''))
      );
      const guest: GuestRecord = match ? { ...match, name: t.name, phone: t.phone || match.phone } : { id: uuid(), name: t.name.trim(), phone: t.phone || null };
      if (!match) this.guests.push(guest);
      await dbUpsert('guests', { id: guest.id, name: guest.name, phone: guest.phone || null });
      saved.push({ guestId: guest.id, name: guest.name, phone: guest.phone || undefined });
    }
    return saved;
  }

  // --- Quotes ---
  static async getQuotes(): Promise<Quote[]> {
    this.merge(this.quotes, await dbSelect('quotes', rowToQuote));
    // Quotes past their validity become "expired" unless already decided (§4.1a status tracking)
    const t = today();
    for (const q of this.quotes) {
      if ((q.status === 'sent' || q.status === 'viewed') && q.validUntil && q.validUntil < t) {
        q.status = 'expired';
        void dbUpsert('quotes', quoteToRow(q));
      }
    }
    return [...this.quotes];
  }

  static async getQuoteById(id: string): Promise<Quote | undefined> {
    return this.quotes.find((q) => q.id === id);
  }

  private static nextNumber(prefix: 'Q' | 'BK' | 'DS', existing: string[]): string {
    const year = new Date().getFullYear();
    const re = new RegExp(`^${prefix}-${year}-(\\d+)$`);
    const max = existing.reduce((m, n) => {
      const hit = re.exec(n);
      return hit ? Math.max(m, Number(hit[1])) : m;
    }, 0);
    return `${prefix}-${year}-${String(max + 1).padStart(3, '0')}`;
  }

  static async createQuote(params: CreateQuoteParams): Promise<Quote> {
    const addOns =
      (params.stay?.required ? params.stay.amount || 0 : 0) +
      (params.food?.required ? params.food.amount || 0 : 0) +
      activitiesTotal(params.activities || []) +
      (params.extraItems || []).reduce((sum, x) => sum + Math.max(0, x.total || 0), 0);
    const pricingInput: QuotePricingInput = { ...params.pricingInput, addOnsAmount: addOns };
    const breakdown = calculateQuoteBreakdown(pricingInput);

    // Contract quotes are priced by their rate card, not by a trip estimate
    const isContract = params.customerType === 'long_term' || params.customerType === 'hotel_contract';
    if (isContract) {
      const cycle = params.longTerm?.fixedAmount || 0;
      const hotelRates = (params.hotelContract?.rateCard || []).filter((r) => r.rate > 0);
      if (params.customerType === 'long_term' && cycle <= 0) {
        throw new Error('Enter the contract rate (fixed amount per cycle) before saving the quote.');
      }
      if (params.customerType === 'hotel_contract' && hotelRates.length === 0) {
        throw new Error('Add at least one vehicle rate to the hotel rate card before saving the quote.');
      }
      breakdown.subtotal = params.customerType === 'long_term' ? cycle : 0;
      breakdown.grandTotal = breakdown.subtotal;
      breakdown.taxAmount = 0;
    } else if (!breakdown || breakdown.grandTotal <= 0) {
      throw new Error('A quote with unconfigured rates or ₹0 total cannot be saved or sent. Please configure rates in Settings.');
    }

    await this.getQuotes();
    const quoteNumber = this.nextNumber('Q', this.quotes.map((q) => q.quoteNumber));
    const validDays = params.validDays ?? 14;

    const newQuote: Quote = {
      id: uuid(),
      quoteNumber,
      enquiryId: params.enquiryId,
      serviceType: isContract ? 'contract' : params.serviceType || inferServiceType(params),
      supplierId: params.supplierId,
      supplierName: params.supplierName,
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      customerEmail: params.customerEmail,
      customerType: params.customerType,
      salesSource: params.salesSource || (params.agentName ? 'agent' : 'direct'),
      agentName: params.agentName,
      referrerId: params.referrerId,
      referrerName: params.referrerName,
      referralTerms: params.referralTerms,
      date: today(),
      validUntil: new Date(Date.now() + validDays * 86400000).toISOString().slice(0, 10),
      pickupLocation: params.trip?.pickupPlace || params.pickupLocation,
      dropLocation: params.trip?.dropPlace || params.dropLocation,
      startDate: params.trip?.pickupDate || params.longTerm?.startDate || params.startDate,
      endDate: params.trip?.dropDate || params.longTerm?.endDate || params.endDate,
      tariffType: params.tariffType,
      vehicleCategory: params.vehicleCategory,
      pricingInput,
      breakdown,
      termsAndConditions: params.terms || DEFAULT_TERMS,
      status: 'sent',
      trip: params.trip,
      stay: params.stay,
      food: params.food,
      activities: params.activities,
      travellers: params.travellers,
      corporate: params.corporate,
      hotelContract: params.hotelContract,
      longTerm: params.longTerm,
      specialRequirement: params.specialRequirement,
      preferredVehicleId: params.preferredVehicleId,
      preferredDriverId: params.preferredDriverId,
      extraItems: params.extraItems,
      agentContact: params.agentContact,
      region: params.region,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };

    if (newQuote.travellers && newQuote.travellers.length > 0) {
      newQuote.travellers = await this.saveTravellers(newQuote.travellers);
    }

    this.quotes.unshift(newQuote);
    await dbUpsert('quotes', quoteToRow(newQuote));

    if (params.enquiryId) {
      await this.updateEnquiryStatus(params.enquiryId, 'quoted');
      const enquiry = this.enquiries.find((e) => e.id === params.enquiryId);
      if (enquiry) {
        enquiry.quoteId = newQuote.id;
        await dbUpsert('enquiries', enquiryToRow(enquiry));
      }
    }

    return newQuote;
  }

  /**
   * Moves a quote through sent → viewed → accepted / rejected / expired.
   * A rejection records the competition details for the win-back report, and can
   * mark the customer as "not good" (business flow step 4).
   */
  static async updateQuoteStatus(
    id: string,
    status: QuoteStatus,
    details: { rejectionReason?: string; competitorDetails?: string; winBackNotes?: string; markNotGoodCustomer?: boolean } = {}
  ): Promise<Quote> {
    const quote = this.quotes.find((q) => q.id === id);
    if (!quote) throw new Error(`Quote ${id} not found`);
    if (status === 'rejected' && !details.rejectionReason?.trim()) {
      throw new Error('A rejection reason is required.');
    }
    quote.status = status;
    if (status === 'rejected') {
      quote.rejectionReason = details.rejectionReason;
      quote.competitorDetails = details.competitorDetails;
      quote.winBackNotes = details.winBackNotes;
      if (quote.enquiryId) await this.updateEnquiryStatus(quote.enquiryId, 'lost');
      if (details.markNotGoodCustomer && isSupabaseConfigured) {
        try {
          await supabase.from('customers').update({ is_not_good_customer: true }).ilike('name', quote.customerName);
          invalidateMasterLists();
        } catch {
          /* customer may not exist as a master record yet */
        }
      }
    }
    quote.updatedAt = nowIso();
    await dbUpsert('quotes', quoteToRow(quote));
    return quote;
  }

  /** Lost quotes with reasons and competition, for the "how do we win them back" report. */
  static async getLostQuotesReport(): Promise<Quote[]> {
    const all = await this.getQuotes();
    return all.filter((q) => q.status === 'rejected');
  }

  /**
   * Prefill search over all earlier quotes (accepted or not) and bookings, by guest name,
   * phone number, company name or agent (§4.1a "Prefill from previous history").
   */
  static async searchHistory(term: string): Promise<HistoryMatch[]> {
    const t = term.trim().toLowerCase();
    if (t.length < 2) return [];
    const digits = t.replace(/[^0-9]/g, '');
    const [quotes, bookings] = await Promise.all([this.getQuotes(), this.getBookings()]);
    const matches = (name?: string, phone?: string, agent?: string, company?: string) =>
      (name || '').toLowerCase().includes(t) ||
      (agent || '').toLowerCase().includes(t) ||
      (company || '').toLowerCase().includes(t) ||
      (digits.length >= 4 && (phone || '').replace(/[^0-9]/g, '').includes(digits));

    const out: HistoryMatch[] = [];
    for (const q of quotes) {
      if (matches(q.customerName, q.customerPhone, q.agentName, q.corporate?.companyName || q.hotelContract?.hotelName || q.longTerm?.companyOrPerson)) {
        out.push({
          kind: 'quote',
          id: q.id,
          number: q.quoteNumber,
          date: q.date,
          customerName: q.customerName,
          customerPhone: q.customerPhone,
          customerType: q.customerType,
          agentName: q.agentName,
          status: q.status,
          summary: [q.pickupLocation, q.dropLocation].filter(Boolean).join(' → ') || q.hotelContract?.hotelName || q.longTerm?.vehicleType || '',
          quote: q,
        });
      }
    }
    for (const b of bookings) {
      if (matches(b.customerName, b.customerPhone, b.agentName)) {
        const q = b.quoteId ? quotes.find((x) => x.id === b.quoteId) : undefined;
        out.push({
          kind: 'booking',
          id: b.id,
          number: b.bookingNumber,
          date: b.pickupDateTime?.slice(0, 10) || b.createdAt.slice(0, 10),
          customerName: b.customerName,
          customerPhone: b.customerPhone,
          customerType: b.customerType || 'individual',
          agentName: b.agentName,
          status: b.status,
          summary: `${b.pickupAddress} → ${b.destination}`,
          quote: q,
        });
      }
    }
    return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
  }

  // --- Bookings & Allocations ---
  static async getBookings(): Promise<Booking[]> {
    this.merge(this.bookings, await dbSelect('bookings', rowToBooking));
    return [...this.bookings];
  }

  static async getBookingById(id: string): Promise<Booking | undefined> {
    return this.bookings.find((b) => b.id === id);
  }

  /**
   * Converts an accepted trip quote to a confirmed booking (§3 step 3).
   * Long-term and hotel contract quotes become contracts instead (see acceptContractQuote).
   */
  static async convertQuoteToBooking(
    quoteId: string,
    advanceDetails: {
      advanceAmount: number;
      paymentMode?: 'cash' | 'upi' | 'bank';
      paymentRef?: string;
      specialInstructions?: string;
    }
  ): Promise<Booking> {
    const quote = await this.getQuoteById(quoteId);
    if (!quote) throw new Error(`Quote not found with ID ${quoteId}`);

    await this.getBookings();
    const bookingNumber = this.nextNumber('BK', this.bookings.map((b) => b.bookingNumber));
    const pickupTime = quote.trip?.pickupTime || '08:00';

    const newBooking: Booking = {
      id: uuid(),
      bookingNumber,
      quoteId: quote.id,
      serviceType: inferServiceType(quote),
      supplierId: quote.supplierId,
      supplierName: quote.supplierName,
      customerName: quote.customerName,
      customerPhone: quote.customerPhone,
      customerType: quote.customerType,
      salesSource: quote.salesSource,
      agentName: quote.agentName,
      referrerId: quote.referrerId,
      referrerName: quote.referrerName,
      referralTerms: quote.referralTerms,
      pickupDateTime: `${quote.trip?.pickupDate || quote.startDate}T${pickupTime.length === 5 ? pickupTime : '08:00'}:00`,
      returnDateTime: `${quote.trip?.dropDate || quote.endDate}T20:00:00`,
      pickupAddress: quote.trip?.pickupPlace || quote.pickupLocation,
      destination: quote.trip?.dropPlace || quote.dropLocation,
      vehicleCategory: quote.vehicleCategory,
      advanceAmountReceived: advanceDetails.advanceAmount,
      advancePaymentMode: advanceDetails.paymentMode,
      advancePaymentRef: advanceDetails.paymentRef,
      agreedEstimatedTotal: quote.breakdown.grandTotal,
      status: 'confirmed',
      specialInstructions: advanceDetails.specialInstructions,
      travellers: quote.travellers || [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };

    quote.status = 'converted_to_booking';
    quote.bookingId = newBooking.id;
    quote.updatedAt = nowIso();

    if (quote.enquiryId) await this.updateEnquiryStatus(quote.enquiryId, 'converted');

    this.bookings.unshift(newBooking);
    await dbUpsert('bookings', bookingToRow(newBooking));
    await dbUpsert('quotes', quoteToRow(quote));
    await this.earnReferralReward(newBooking, quote);
    return newBooking;
  }

  /**
   * Accepting a long-term (recurring) or hotel contract quote creates the contract and its rate card,
   * so the Daily Trip Ledger and recurring invoices (§4.4a) run from it automatically.
   */
  static async acceptContractQuote(quoteId: string, customerId?: string): Promise<{ contractId: string }> {
    const quote = await this.getQuoteById(quoteId);
    if (!quote) throw new Error(`Quote ${quoteId} not found`);
    const lt = quote.longTerm;
    const hc = quote.hotelContract;
    if (!lt && !hc) throw new Error('Only long-term or hotel contract quotes can be accepted as contracts.');

    let custId = customerId;
    if (!custId) {
      const customer = await MastersService.createCustomer({
        name: quote.customerName,
        customerType: lt ? 'long_term' : 'hotel',
        billingAddress: '',
        phone: quote.customerPhone || null,
        email: quote.customerEmail || null,
        contactPerson: hc?.contactPerson || null,
        position: hc?.position || null,
        defaultSupplierId: quote.supplierId,
      });
      custId = customer.id;
    }

    const start = lt?.startDate || today();
    const end = lt?.openEnded || !lt?.endDate ? '2099-12-31' : lt.endDate;
    const contract = await MastersService.createContract({
      customerId: custId,
      supplierId: quote.supplierId,
      agreementNo: lt?.agreementNo || quote.quoteNumber,
      agreementDate: lt?.agreementDate || today(),
      validFrom: start,
      validTo: lt?.validUpTo || end,
      contractKind: lt ? (lt.billingStyle === 'format_b' ? 'per_trip_package' : 'monthly_fixed') : 'hotel_contract',
      invoiceFormat: lt?.billingStyle === 'format_b' ? 'template-inv-format1-school' : 'template-inv-format2-vtl',
      pricingModel: lt?.billingStyle === 'format_b' ? 'per_trip_package' : 'monthly_fixed',
      pricingParams: lt
        ? {
            fixed_amount: lt.fixedAmount,
            included_km: lt.minKm,
            included_hours: lt.dutyHoursPerDay,
            extra_km_rate: lt.extraKmRate,
            extra_hour_rate: lt.extraHourRate,
            night_bata: lt.nightBata,
            outstation_bata: lt.outstationBata,
            recurrence: lt.recurrence,
          }
        : { rate_card: hc?.rateCard, payment_schedule: hc?.paymentSchedule },
      status: 'active',
      billingStyle: lt?.billingStyle,
      recurrence: lt?.recurrence || hc?.paymentSchedule,
      openEnded: lt?.openEnded,
      vehicleTypeNeeded: lt?.vehicleType,
      driverFacilities: lt?.driverFacilities,
      paymentTerms: lt?.paymentTerms,
      airportTaxAtActuals: lt?.airportTaxAtActuals,
      tollPermitAtActuals: lt?.tollPermitAtActuals,
    });

    if (lt) {
      await MastersService.createContractTerm({
        contractId: contract.id,
        effectiveFrom: start,
        effectiveTo: end,
        fixedAmount: lt.fixedAmount,
        includedKm: lt.minKm,
        includedHoursPerDay: lt.dutyHoursPerDay,
        extraHourRate: lt.extraHourRate,
        extraKmRate: lt.extraKmRate,
        nightBata: lt.nightBata,
        outstationBata: lt.outstationBata,
        workingDays: 30,
        roundingMode: 'down',
        gstMode: 'disabled',
      });
    }

    quote.status = 'accepted';
    quote.contractId = contract.id;
    quote.updatedAt = nowIso();
    await dbUpsert('quotes', quoteToRow(quote));
    return { contractId: contract.id };
  }

  /**
   * Allocates vehicle and driver to a booking.
   * - Drivers must be verified ("Active"); there is no validity window (§4.2a/b).
   * - Any 'avoid' flag on the vehicle or driver needs an override reason, which is logged (§4.10).
   */
  static async allocateVehicleAndDriver(
    bookingId: string,
    allocation: {
      vehicleId: string;
      vehiclePlate: string;
      vehicleModel: string;
      vehicleName?: string;
      driverId: string;
      driverName: string;
      driverPhone?: string;
      overrideReason?: string;
    }
  ): Promise<{ booking: Booking; flagsResurfaced: InternalFlag[]; needsCloserReview?: boolean }> {
    const booking = await this.getBookingById(bookingId);
    if (!booking) throw new Error(`Booking ${bookingId} not found`);

    const driver = MastersService.getDriversSync().find((d) => d.id === allocation.driverId);
    let needsCloserReview = false;
    if (driver) {
      const check = driverAssignability(driver);
      if (!check.assignable) {
        throw new Error(`${driver.name} cannot be assigned: ${check.reason}.`);
      }
      needsCloserReview = check.needsCloserReview;
    }

    const vehicleFlags = await FlagsService.getFlagsForEntity('vehicle', allocation.vehicleId);
    const driverFlags = await FlagsService.getFlagsForEntity('driver', allocation.driverId);
    const allFlags = [...vehicleFlags, ...driverFlags].filter((f) => f.isActive);

    const avoidFlags = allFlags.filter((f) => f.severity === 'avoid');
    if (avoidFlags.length > 0 && (!allocation.overrideReason || allocation.overrideReason.trim().length === 0)) {
      const titles = avoidFlags.map((f) => `"${f.title}" (${f.entityType})`).join(', ');
      throw new Error(`Allocation blocked by active AVOID flag: ${titles}. An administrative override reason is mandatory to proceed.`);
    }

    booking.allocatedVehicleId = allocation.vehicleId;
    booking.allocatedVehiclePlate = allocation.vehiclePlate;
    booking.allocatedVehicleModel = allocation.vehicleModel;
    booking.allocatedVehicleName =
      allocation.vehicleName || [allocation.vehicleModel, allocation.vehiclePlate].filter(Boolean).join(' ');
    booking.allocatedDriverId = allocation.driverId;
    booking.allocatedDriverName = allocation.driverName;
    booking.allocatedDriverPhone = allocation.driverPhone;
    booking.overrideReason = allocation.overrideReason;
    booking.status = 'dispatched';
    booking.updatedAt = nowIso();
    await dbUpsert('bookings', bookingToRow(booking));

    return { booking, flagsResurfaced: allFlags, needsCloserReview };
  }

  // --- Duty Slips ---
  /** Duty slips are stored with their booking so they survive a refresh. */
  static async getDutySlips(): Promise<DutySlip[]> {
    const bookings = await this.getBookings();
    const fromBookings = bookings.map((b: any) => b.dutySlip as DutySlip | undefined).filter((d): d is DutySlip => Boolean(d));
    const byId = new Map<string, DutySlip>([...this.dutySlips, ...fromBookings].map((d) => [d.id, d]));
    return [...byId.values()].sort((a, b) => b.dutyDate.localeCompare(a.dutyDate));
  }

  static async createDutySlip(
    bookingId: string,
    details: {
      reportingTime: string;
      openingKm: number;
      openingTime: string;
      passengerName: string;
      passengerPhone: string;
    }
  ): Promise<DutySlip> {
    const booking = await this.getBookingById(bookingId);
    if (!booking) throw new Error(`Booking ${bookingId} not found`);
    if (!booking.allocatedVehiclePlate || !booking.allocatedDriverName) {
      throw new Error('Assign a vehicle and driver before issuing a duty slip.');
    }

    const newDutySlip: DutySlip = {
      id: uuid(),
      bookingId: booking.id,
      slipNumber: this.nextNumber('DS', this.dutySlips.map((d) => d.slipNumber)),
      dutyDate: booking.pickupDateTime.slice(0, 10),
      reportingTime: details.reportingTime,
      reportingAddress: booking.pickupAddress,
      passengerName: details.passengerName,
      passengerPhone: details.passengerPhone,
      vehiclePlate: booking.allocatedVehiclePlate,
      vehicleModel: booking.allocatedVehicleModel || '',
      driverName: booking.allocatedDriverName,
      driverPhone: booking.allocatedDriverPhone || '',
      openingKm: details.openingKm,
      openingTime: details.openingTime,
      tollAmount: 0,
      parkingAmount: 0,
      permitAmount: 0,
      driverBata: 0,
      status: 'dispatched',
    };

    booking.dutySlipId = newDutySlip.id;
    (booking as any).dutySlip = newDutySlip;
    this.dutySlips.unshift(newDutySlip);
    await dbUpsert('bookings', bookingToRow(booking));
    return newDutySlip;
  }

  /**
   * A booking from a referred guest earns the referrer a reward (their usual terms, or those set for this guest).
   * The booking is never held up by this: if it fails, the booking stays and the reward can be added by hand.
   */
  private static async earnReferralReward(booking: Booking, quote: Quote): Promise<void> {
    if (!booking.referrerId) return;
    try {
      const referrer = (await ReferralService.listReferrers()).find((r) => r.id === booking.referrerId);
      const terms = booking.referralTerms || (referrer ? { rewardType: referrer.rewardType, rewardValue: referrer.rewardValue } : undefined);
      if (!terms) return;
      await ReferralService.createForBooking(booking, booking.referrerId, terms, rewardBaseFromBreakdown(quote.breakdown));
    } catch (err) {
      console.warn('[dispatch] referral reward not recorded:', err);
    }
  }

  /** The trip is done: marks the booking completed (the driver closing the duty slip does this too). */
  static async markBookingCompleted(id: string): Promise<void> {
    const booking = await this.getBookingById(id);
    if (!booking) throw new Error('Booking not found.');
    if (booking.status === 'cancelled') throw new Error('A cancelled booking cannot be completed.');
    booking.status = 'completed';
    booking.updatedAt = nowIso();
    await dbUpsert('bookings', bookingToRow(booking));
  }

  // --- Invoicing a booking ---
  /**
   * What to bill for a booking: the customer and the quote's line items (before tax), so Quick Invoice
   * can issue a real numbered invoice. The booking's own status (the trip) is not changed by billing.
   */
  static async buildBookingInvoiceDraft(bookingId: string): Promise<BookingInvoiceDraft> {
    const booking = await this.getBookingById(bookingId);
    if (!booking) throw new Error(`Booking ${bookingId} not found`);
    if (booking.invoiceId) throw new Error(`Booking ${booking.bookingNumber} is already invoiced (${(booking as any).invoiceNumber || booking.invoiceId}).`);
    if (!this.quotes.length) await this.getQuotes();
    const quote = booking.quoteId ? await this.getQuoteById(booking.quoteId) : undefined;
    const doc = quote ? this.renderQuoteDocument(quote) : null;
    const tripText = [booking.pickupAddress, booking.destination].filter(Boolean).join(' → ');
    const when = booking.pickupDateTime ? booking.pickupDateTime.slice(0, 10) : '';
    const items =
      doc && doc.lineItems.length > 0
        ? doc.lineItems.map((l, i) => ({
            description: i === 0 ? `${l.description}${tripText ? ` — ${tripText}` : ''}${when ? ` (${when})` : ''}` : l.description,
            quantity: 1,
            unit: 'trip',
            rate: l.amount,
          }))
        : [{ description: `Trip ${booking.bookingNumber}${tripText ? ` — ${tripText}` : ''}${when ? ` (${when})` : ''}`, quantity: 1, unit: 'trip', rate: booking.agreedEstimatedTotal }];
    const slip = (booking as any).dutySlip as DutySlip | undefined;
    const notes = [
      `Booking ${booking.bookingNumber}${quote ? `, quote ${quote.quoteNumber}` : ''}.`,
      slip?.closingKm != null
        ? `Trip: ${slip.openingKm} → ${slip.closingKm} km (${slip.totalKmRun} km), ${slip.openingTime}–${slip.closingTime} (${slip.totalHours} h).`
        : '',
      booking.advanceAmountReceived > 0
        ? `Advance received: ₹${booking.advanceAmountReceived.toLocaleString('en-IN')}${booking.advancePaymentMode ? ` (${booking.advancePaymentMode})` : ''}.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');
    // Toll and parking the driver paid are billed at actuals
    if (slip && (Number(slip.tollAmount) || 0) + (Number(slip.parkingAmount) || 0) > 0) {
      items.push({ description: 'Toll & parking (actuals)', quantity: 1, unit: 'trip', rate: (Number(slip.tollAmount) || 0) + (Number(slip.parkingAmount) || 0) });
    }
    return {
      bookingId: booking.id,
      bookingNumber: booking.bookingNumber,
      customer: { name: booking.customerName, phone: booking.customerPhone || '', email: quote?.customerEmail || '' },
      items,
      // Quote prices may be tax-free (rate 0); only a taxed quote picks a tax profile
      taxRatePercent: doc?.taxSummary.taxRate || 0,
      advanceReceived: booking.advanceAmountReceived || 0,
      notes,
    };
  }

  /** Links the issued invoice to the booking, so it is not billed twice. */
  static async markBookingInvoiced(bookingId: string, invoiceId: string, invoiceNumber: string): Promise<void> {
    const booking = await this.getBookingById(bookingId);
    if (!booking) throw new Error(`Booking ${bookingId} not found`);
    booking.invoiceId = invoiceId;
    (booking as any).invoiceNumber = invoiceNumber;
    booking.updatedAt = nowIso();
    if (isSupabaseConfigured) {
      const { error } = await supabase.from('bookings').upsert(bookingToRow(booking));
      if (error) throw new Error(error.message);
    }
  }

  // --- Zero-Leakage Document Rendering ---
  /**
   * Renders the customer-facing quote document.
   * GUARANTEE: never includes internal flags, staff notes, rejection notes or internal metadata.
   */
  static renderQuoteDocument(quote: Quote): {
    header: { supplierName: string; quoteNumber: string; date: string; validUntil: string };
    customer: { name: string; phone: string; email?: string };
    trip: {
      pickupLocation: string;
      dropLocation: string;
      startDate: string;
      endDate: string;
      category: string;
      pickupTime?: string;
      placesToVisit?: string;
      groupSize?: number;
    };
    lineItems: Array<{ description: string; amount: number }>;
    travellers: Traveller[];
    taxSummary: { subtotal: number; taxRate: number; taxAmount: number; grandTotal: number };
    terms: string[];
  } {
    const b = quote.breakdown;
    const lineItems: Array<{ description: string; amount: number }> = [];

    if (quote.longTerm) {
      const lt = quote.longTerm;
      lineItems.push({
        description: `${lt.vehicleType} with driver — ${lt.recurrence} contract from ${lt.startDate}${lt.openEnded ? ' (open-ended)' : lt.endDate ? ` to ${lt.endDate}` : ''}. Includes ${lt.minKm} KM and ${lt.dutyHoursPerDay} duty hours/day; extra KM ₹${lt.extraKmRate}, extra hour ₹${lt.extraHourRate}; night bata ₹${lt.nightBata}, outstation bata ₹${lt.outstationBata}${lt.airportTaxAtActuals ? '; airport tax at actuals' : ''}${lt.tollPermitAtActuals ? '; toll & permit at actuals' : ''}.`,
        amount: lt.fixedAmount,
      });
    } else if (quote.hotelContract) {
      for (const r of quote.hotelContract.rateCard) {
        lineItems.push({ description: `${r.vehicleType} on call — ${r.unit}`, amount: r.rate });
      }
    } else {
      lineItems.push({
        description: `${quote.corporate?.vehicleType || quote.vehicleCategory.toUpperCase()} — base package (${quote.pricingInput.basePackageKm} KM / ${quote.pricingInput.basePackageHours} Hrs)`,
        amount: b.baseAmount,
      });
      if (b.extraKmAmount > 0) lineItems.push({ description: `Estimated extra KM (${b.extraKm} km @ ₹${quote.pricingInput.extraKmRate}/km)`, amount: b.extraKmAmount });
      if (b.minimumTopUp && b.minimumTopUp > 0) {
        lineItems.push({
          description: `Daily minimum (₹${quote.pricingInput.minDailyAmount}/day × ${Math.max(1, quote.pricingInput.estimatedDays || 1)} day(s))`,
          amount: b.minimumTopUp,
        });
      }
      if (b.extraHoursAmount > 0) lineItems.push({ description: `Estimated extra hours (${b.extraHours} hrs @ ₹${quote.pricingInput.extraHourRate}/hr)`, amount: b.extraHoursAmount });
      if (b.driverBataAmount > 0) lineItems.push({ description: `Driver bata (${quote.pricingInput.estimatedDays} day(s) @ ₹${quote.pricingInput.driverBataPerDay}/day)`, amount: b.driverBataAmount });
      if (b.nightBataAmount > 0) lineItems.push({ description: `Driver night stay allowance (${quote.pricingInput.nightStayCount} night(s))`, amount: b.nightBataAmount });
      if (b.tollParkingAmount > 0) lineItems.push({ description: 'Estimated toll & parking (actuals applicable)', amount: b.tollParkingAmount });
      if (b.permitAmount > 0) lineItems.push({ description: 'Inter-state tourist permit estimate', amount: b.permitAmount });
      if (quote.stay?.required && quote.stay.amount > 0) {
        lineItems.push({
          description: `Stay — ${[quote.stay.propertyType, quote.stay.rooms ? `${quote.stay.rooms} room(s)` : '', quote.stay.roomTypes].filter(Boolean).join(', ') || 'as discussed'}`,
          amount: quote.stay.amount,
        });
      }
      if (quote.food?.required && quote.food.amount > 0) {
        lineItems.push({ description: `Food & beverages — ${[quote.food.mealsIncluded, quote.food.catering, quote.food.preferredRestaurant].filter(Boolean).join(', ') || 'as discussed'}`, amount: quote.food.amount });
      }
      for (const a of quote.activities || []) {
        lineItems.push({ description: `${a.name} — ${a.date}, ${a.people} × ₹${a.ratePerPerson}`, amount: a.people * a.ratePerPerson });
      }
      for (const x of quote.extraItems || []) {
        if (x.total > 0) lineItems.push({ description: `${x.name} — ${x.qty} ${x.unit.replace('per ', '')}(s) × ₹${x.rate}`, amount: x.total });
      }
      // agentContact is office-only and deliberately never added here
    }

    return {
      header: { supplierName: quote.supplierName, quoteNumber: quote.quoteNumber, date: quote.date, validUntil: quote.validUntil },
      customer: { name: quote.customerName, phone: quote.customerPhone, email: quote.customerEmail },
      trip: {
        pickupLocation: quote.trip?.pickupPlace || quote.pickupLocation,
        dropLocation: quote.trip?.dropPlace || quote.dropLocation,
        startDate: quote.trip?.pickupDate || quote.startDate,
        endDate: quote.trip?.dropDate || quote.endDate,
        category: quote.corporate?.vehicleType || quote.vehicleCategory.toUpperCase(),
        pickupTime: quote.trip?.pickupTime,
        placesToVisit: quote.trip?.placesToVisit,
        groupSize: quote.trip?.groupSize,
      },
      lineItems,
      travellers: quote.travellers || [],
      taxSummary: { subtotal: b.subtotal, taxRate: b.taxRatePercent, taxAmount: b.taxAmount, grandTotal: b.grandTotal },
      terms: quote.termsAndConditions,
    };
  }
}
