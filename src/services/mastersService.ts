import { supabase, isSupabaseConfigured } from '../lib/supabase';

export interface Customer {
  id: string;
  name: string;
  customerType: 'individual' | 'agent' | 'corporate' | 'school' | 'hotel' | 'long_term' | 'group';
  billingAddress: string;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  pan?: string | null;
  gstin?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  paymentTermsDays: number;
  defaultSupplierId?: string | null;
  defaultInvoiceFormat: string;
  approvalToken?: string | null;
  isActive: boolean;
  /** Printed under the recipient name on Format A, e.g. "Public Limited Company". */
  entityType?: string | null;
  /** Contact person's position (hotel contracts). */
  position?: string | null;
  /** Set when a quote is lost to competition and the customer is marked as not good (business flow step 4). */
  isNotGoodCustomer?: boolean;
  /** More phone numbers besides the main one. */
  extraPhones?: string[];
  country?: string | null;
  /** Optional tag: mostly sightseeing / pilgrimage tours, or plain taxi transfers. */
  travelSegment?: 'tourist' | 'transfer' | null;
  tourInterest?: 'temples' | 'sightseeing' | 'both' | null;
}

export const TRAVEL_SEGMENT_LABELS = { tourist: 'Tourist', transfer: 'Transfer (taxi)' } as const;
export const TOUR_INTEREST_LABELS = { temples: 'Temples', sightseeing: 'Sightseeing', both: 'Temples & sightseeing' } as const;

/** A place a vendor works in. */
export interface OperatingArea {
  city?: string;
  state?: string;
  country?: string;
}
export const areaText = (a: OperatingArea) => [a.city, a.state, a.country].filter(Boolean).join(', ');

export interface Vehicle {
  id: string;
  regNo: string;
  displayRegNo: string;
  makeModel?: string | null;
  vehicleType: 'sedan' | 'ertiga' | 'innova' | 'tempo_traveller' | 'luxury';
  fuelType?: 'petrol' | 'diesel' | 'cng' | 'cng_petrol' | 'electric' | 'other';
  /** Sub-category / features, e.g. AC, Push-back seats (shown on quotes and the fleet list). */
  features?: string[];
  seats: number;
  ownership: 'owned' | 'hired' | 'attached';
  vendorId?: string | null;
  currentOdometer: number;
  kmGapThreshold: number;
  serviceIntervalKm?: number;
  rcExpiry?: string | null;
  insuranceExpiry?: string | null;
  pollutionExpiry?: string | null;
  permitExpiry?: string | null;
  fitnessExpiry?: string | null;
  monthlyEmiAmount?: number | null;
  emiDueDay?: number | null;
  /** Permanent (our fleet / long-term attached) or On call (hired for a job when needed). */
  engagement?: VehicleEngagement;
  gpsExpiry?: string | null;
  speedGovernorExpiry?: string | null;
  isActive: boolean;
}

export interface VehiclePhoto {
  id: string;
  vehicleId: string;
  image: string;
  caption?: string | null;
  createdAt?: string;
}

export type VehicleEngagement ='permanent' | 'on_call';
export const ENGAGEMENT_LABELS: Record<VehicleEngagement, string> = { permanent: 'Permanent', on_call: 'On call' };

export type DriverVerificationStatus = 'pending_verification' | 'active' | 'inactive';
export type PoliceClearanceStatus = 'cleared' | 'pending_review' | 'not_provided';

export interface Driver {
  id: string;
  name: string;
  phone?: string | null;
  driverType: 'permanent' | 'temporary' | 'vendor_supplied';
  licenseNo?: string | null;
  licenseExpiry?: string | null;
  badgeNo?: string | null;
  policeClearanceDate?: string | null;
  languages?: string[] | null;
  dailyBataRate?: number | null;
  isActive: boolean;
  // Onboarding (requirements 4.2a / 4.2b / 4.6)
  residentialAddress?: string | null;
  locationOfOperation?: string | null;
  altPhone1?: string | null;
  altPhone2?: string | null;
  licenseClass?: 'LMV' | 'HEAVY' | null;
  idProofType?: string | null;
  idProofNo?: string | null;
  idProofVerified?: boolean;
  licenseVerified?: boolean;
  policeClearanceStatus?: PoliceClearanceStatus;
  verificationStatus?: DriverVerificationStatus;
  validFrom?: string | null;
  validTo?: string | null;
  vendorId?: string | null;
  currentVehicleId?: string | null;
  assignedVehicleId?: string | null;
  monthlySalary?: number | null;
  /** Temporary / vendor-supplied drivers are paid per day worked. */
  dayRate?: number | null;
  /** Trip-type incentives: office, transfer, night, normal (₹ per trip). */
  incentiveRates?: { office?: number; transfer?: number; night?: number; normal?: number; guest?: number };
  /** Paid for other work (washing, office errands, standby…), ₹ per job. */
  otherWorkRate?: number | null;
  /** Person to call in an emergency. */
  emergencyContactName?: string | null;
  emergencyContactRelation?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactPhone2?: string | null;
  /** Drives their own vehicle: this driver, that vehicle and the vendor are one person. */
  ownerDriver?: boolean;
  /** More phone numbers besides the main one. */
  extraPhones?: string[];
  /** 'fixed' = salary / day rate; 'percent' = a share of each trip's amount with a minimum per trip. */
  payMode?: 'fixed' | 'percent';
  payPercent?: number | null;
  payMinAmount?: number | null;
  /** Admin let a temporary driver work before documents were cleared ("Approve anyway"). */
  approvalOverrideReason?: string | null;
  approvalOverrideBy?: string | null;
  approvalOverrideAt?: string | null;
}

/** What a vendor supplies. Workshops, tyre shops, insurers and spares suppliers are service vendors (no vehicles or drivers). */
export type VendorType = 'vehicle' | 'hotel' | 'activity' | 'food' | 'guide' | 'workshop' | 'tyres' | 'insurance' | 'spares' | 'other';

export const VENDOR_TYPE_LABELS: Record<VendorType, string> = {
  vehicle: 'Vehicle',
  hotel: 'Hotel / stay',
  activity: 'Activity',
  food: 'Food',
  guide: 'Guide',
  workshop: 'Workshop / garage',
  tyres: 'Tyre shop',
  insurance: 'Insurance',
  spares: 'Spare parts',
  other: 'Other',
};

/** Vendors we pay for vehicle upkeep and cover rather than for a hired vehicle or a trip service. */
export const SERVICE_VENDOR_TYPES: VendorType[] = ['workshop', 'tyres', 'insurance', 'spares'];
export const isServiceVendor = (t?: string | null): boolean => SERVICE_VENDOR_TYPES.includes(t as VendorType);

export interface Vendor {
  id: string;
  name: string;
  vendorType: VendorType;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  monthlyRent?: number | null;
  kmLimit?: number | null;
  additionalKmRate?: number | null;
  maintenanceTerms?: string | null;
  altContactPerson?: string | null;
  altPhone?: string | null;
  /** Our margin on this vendor's vehicles, in % (used as the default mark-up when quoting). */
  profitPercent?: number | null;
  /** Unlimited km in the rent: no extra-km charge. */
  noKmLimit?: boolean;
  /** Permanent vendor (monthly arrangement) or On call (terms agreed per job). */
  engagement?: VehicleEngagement;
  /** On call: one rate for the whole job, or a rate plus extras (extra km, toll, parking). */
  onCallRateMode?: 'lump_sum' | 'rate_plus_extras' | null;
  onCallRate?: number | null;
  tollExtra?: boolean;
  parkingExtra?: boolean;
  otherExtras?: string | null;
  /** More phone numbers besides the main one. */
  extraPhones?: string[];
  operatingAreas?: OperatingArea[];
  notes?: string | null;
  /** Not to be used; a reason is required. */
  isBlocked?: boolean;
  blockReason?: string | null;
  blockedBy?: string | null;
  blockedAt?: string | null;
  isActive: boolean;
}

/** Labels for vehicle fuel types. */
export const FUEL_LABELS: Record<NonNullable<Vehicle['fuelType']>, string> = {
  petrol: 'Petrol',
  diesel: 'Diesel',
  cng: 'CNG',
  cng_petrol: 'CNG + Petrol',
  electric: 'Electric',
  other: 'Other',
};

/** Common vehicle features offered when adding a vehicle (any other text can be typed). */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const VEHICLE_FEATURE_OPTIONS = ['AC', 'Non-AC', 'Push-back seats', 'Fixed glass', 'Sliding windows', 'Music system', 'Carrier / roof rack', 'LED TV', 'Charging points', 'First-aid kit', 'Mic', 'Bluetooth', 'Extra seats'];

/** Clean list of extra phone numbers: trimmed, no blanks, no repeats of the main number. */
export function cleanPhones(list: (string | null | undefined)[] | undefined, main?: string | null): string[] {
  const seen = new Set<string>([normalisePhoneKey(main)]);
  const out: string[] = [];
  for (const raw of list || []) {
    const v = (raw || '').trim();
    const key = normalisePhoneKey(v);
    if (!v || seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}
function normalisePhoneKey(p?: string | null) {
  return (p || '').replace(/[^0-9]/g, '').slice(-10);
}

/**
 * Driver pay for one trip when the driver is paid a percentage (e.g. 20-25%) of the trip amount,
 * never less than the minimum. Returns null for drivers on fixed pay.
 */
export function driverTripPay(d: Pick<Driver, 'payMode' | 'payPercent' | 'payMinAmount'>, tripAmount: number): number | null {
  if (d.payMode !== 'percent' || !d.payPercent) return null;
  const share = Math.round((Math.max(0, tripAmount) * d.payPercent) / 100);
  return Math.max(share, Number(d.payMinAmount || 0));
}

const normText = (v?: string | null) => (v || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Existing customers that look like the same customer (same phone, GSTIN, email or name). */
export function findCustomerDuplicates(
  list: Customer[],
  c: { id?: string; name?: string; phone?: string | null; gstin?: string | null; email?: string | null }
): { customer: Customer; matchedOn: string }[] {
  const out: { customer: Customer; matchedOn: string }[] = [];
  const phone = normalisePhone(c.phone);
  for (const x of list) {
    if (c.id && x.id === c.id) continue;
    let on = '';
    if (phone && normalisePhone(x.phone) === phone) on = 'phone';
    else if (c.gstin && normText(x.gstin) === normText(c.gstin)) on = 'GSTIN';
    else if (c.email && (x.email || '').trim().toLowerCase() === c.email.trim().toLowerCase()) on = 'email';
    else if (c.name && normText(x.name) === normText(c.name)) on = 'name';
    if (on) out.push({ customer: x, matchedOn: on });
  }
  return out;
}

/** Another vehicle with the same registration number (spaces and dashes ignored). */
export function findVehicleDuplicate(list: Vehicle[], regNo: string, id?: string): Vehicle | undefined {
  const key = normText(regNo);
  if (!key) return undefined;
  return list.find((v) => v.id !== id && (normText(v.regNo) === key || normText(v.displayRegNo) === key));
}

/** Another driver with the same phone or licence number. */
export function findDriverDuplicate(
  list: Driver[],
  d: { id?: string; phone?: string | null; licenseNo?: string | null }
): { driver: Driver; matchedOn: string } | undefined {
  const phone = normalisePhone(d.phone);
  const lic = normText(d.licenseNo);
  for (const x of list) {
    if (d.id && x.id === d.id) continue;
    if (phone && (normalisePhone(x.phone) === phone || normalisePhone(x.altPhone1) === phone)) return { driver: x, matchedOn: 'phone' };
    if (lic && normText(x.licenseNo) === lic) return { driver: x, matchedOn: 'licence number' };
  }
  return undefined;
}

/** Digits-only phone, used to match a returning vendor-supplied driver (4.2b). */
export const normalisePhone = (phone?: string | null): string => (phone || '').replace(/[^0-9]/g, '').slice(-10);

/**
 * Whether a driver may be assigned to a trip today (4.2a / 4.2b):
 * the driver must be active with documents cleared ("Active"). There is no validity window.
 */
export function driverAssignability(d: Driver): {
  assignable: boolean;
  reason?: string;
  needsCloserReview: boolean;
} {
  const needsCloserReview = d.policeClearanceStatus === 'pending_review';
  if (!d.isActive || d.verificationStatus === 'inactive') {
    return { assignable: false, reason: 'Driver is inactive', needsCloserReview };
  }
  if (d.verificationStatus === 'pending_verification') {
    return { assignable: false, reason: 'Pending verification - documents not yet cleared', needsCloserReview };
  }
  return { assignable: true, needsCloserReview };
}

export interface Contract {
  id: string;
  customerId: string;
  supplierId: string;
  agreementNo: string;
  agreementDate: string;
  validFrom: string;
  validTo: string;
  contractKind: 'monthly_fixed' | 'per_trip_package' | 'on_call_pool' | 'hotel_contract';
  invoiceFormat: string;
  pricingModel: string;
  pricingParams: Record<string, any>;
  status: 'active' | 'renewal_pending' | 'expired' | 'renewed' | 'terminated';
  // Long-term contract details (requirements 4.1a / 4.4a / 4.4b)
  billingStyle?: 'format_a' | 'format_b';
  recurrence?: 'daily' | 'weekly' | 'monthly';
  openEnded?: boolean;
  vehicleTypeNeeded?: string | null;
  driverFacilities?: string | null;
  paymentTerms?: string | null;
  serviceDescription?: string | null;
  placeOfSupply?: string | null;
  airportTaxAtActuals?: boolean;
  tollPermitAtActuals?: boolean;
}

export interface ContractTerm {
  id: string;
  contractId: string;
  effectiveFrom: string;
  effectiveTo: string;
  fixedAmount: number;
  includedKm: number;
  includedHoursPerDay: number;
  extraHourRate: number;
  extraKmRate: number;
  nightBata: number;
  outstationBata: number;
  workingDays: number;
  extraDayRate: number;
  roundingMode: 'down' | 'nearest' | 'none';
  gstMode: 'disabled' | 'cgst_sgst' | 'igst';
  legacyDecimalHoursBug?: boolean;
}

export interface RateCard {
  id: string;
  contractId?: string | null;
  customerId?: string | null;
  vehicleType: string;
  baseAmount: number;
  includedHours: number;
  includedKm: number;
  extraHourRate: number;
  extraKmRate: number;
  minCharge: number;
}

// REAL DATA ONLY - NO INVENTED LICENSES, EXPIRIES, OR BATAS
const REAL_SEED_CUSTOMERS: Customer[] = [
  {
    id: 'c0000000-0000-0000-0000-000000000001',
    name: 'M/s Vindhya Telelinks Limited',
    entityType: 'Public Limited Company',
    customerType: 'long_term',
    billingAddress: 'CC No. 40/1072A, PRG-59, North Janatha Road, Palarivattom, Cochin',
    city: 'Ernakulam',
    state: 'Kerala',
    pincode: '682025',
    pan: 'AAACV7757J',
    gstin: '32AAACV7757J2Z0',
    contactPerson: null,
    phone: null,
    email: null,
    paymentTermsDays: 30,
    defaultSupplierId: 'a0000000-0000-0000-0000-000000000002',
    defaultInvoiceFormat: 'F2',
    approvalToken: 'token-vtl-approval-2026',
    isActive: true,
  },
  {
    id: 'c0000000-0000-0000-0000-000000000002',
    name: 'Global Public School',
    customerType: 'school',
    billingAddress: 'Technopark phase 3 campus, Kulathoor',
    city: 'Trivandrum',
    state: 'Kerala',
    pincode: '695583',
    pan: null,
    gstin: null,
    contactPerson: null,
    phone: null,
    email: null,
    paymentTermsDays: 0,
    defaultSupplierId: 'a0000000-0000-0000-0000-000000000001',
    defaultInvoiceFormat: 'F1',
    approvalToken: 'token-gps-approval-2026',
    isActive: true,
  },
];

const REAL_SEED_VEHICLES: Vehicle[] = [
  {
    id: '10000000-0000-0000-0000-000000000001',
    regNo: 'KL01CP3284',
    displayRegNo: 'KL-01-CP-3284',
    makeModel: '7-Seat AC Car', // Exact wording from VTL invoice, NOT invented Ertiga
    vehicleType: 'ertiga',
    fuelType: 'diesel',
    seats: 7,
    ownership: 'owned',
    currentOdometer: 157748,
    kmGapThreshold: 15,
    serviceIntervalKm: 10000,
    rcExpiry: null,
    insuranceExpiry: null,
    pollutionExpiry: null,
    permitExpiry: null,
    fitnessExpiry: null,
    monthlyEmiAmount: null,
    emiDueDay: null,
    isActive: true,
  },
  {
    id: '10000000-0000-0000-0000-000000000002',
    regNo: 'KL824889',
    displayRegNo: 'KL-82-4889',
    makeModel: 'Ertiga', // From sheet ALL: 'ERTIGA KL 82 4889'
    vehicleType: 'ertiga',
    fuelType: 'diesel',
    seats: 7,
    ownership: 'owned',
    currentOdometer: 129163,
    kmGapThreshold: 15,
    serviceIntervalKm: 10000,
    rcExpiry: null,
    insuranceExpiry: null,
    pollutionExpiry: null,
    permitExpiry: null,
    fitnessExpiry: null,
    monthlyEmiAmount: null,
    emiDueDay: null,
    isActive: true,
  },
  {
    id: '10000000-0000-0000-0000-000000000003',
    regNo: 'KL74E3694',
    displayRegNo: 'KL-74-E-3694',
    makeModel: null, // Substitute on 20 Aug
    vehicleType: 'sedan',
    fuelType: 'diesel',
    seats: 5,
    ownership: 'attached',
    currentOdometer: 41884,
    kmGapThreshold: 15,
    serviceIntervalKm: 10000,
    rcExpiry: null,
    insuranceExpiry: null,
    pollutionExpiry: null,
    permitExpiry: null,
    fitnessExpiry: null,
    monthlyEmiAmount: null,
    emiDueDay: null,
    isActive: true,
  },
  {
    id: '10000000-0000-0000-0000-000000000004',
    regNo: 'KL21M2378',
    displayRegNo: 'KL-21-M-2378',
    makeModel: 'Dzire', // From sheet ALL: 'DZIRE KL 21 M 2378'
    vehicleType: 'sedan',
    fuelType: 'diesel',
    seats: 5,
    ownership: 'owned',
    currentOdometer: 218609,
    kmGapThreshold: 15,
    serviceIntervalKm: 10000,
    rcExpiry: null,
    insuranceExpiry: null,
    pollutionExpiry: null,
    permitExpiry: null,
    fitnessExpiry: null,
    monthlyEmiAmount: null,
    emiDueDay: null,
    isActive: true,
  },
];

const REAL_SEED_DRIVERS: Driver[] = [
  {
    id: 'd0000000-0000-0000-0000-000000000001',
    name: 'Hemanth Kumar',
    phone: null,
    driverType: 'permanent',
    licenseNo: null,
    licenseExpiry: null,
    badgeNo: null,
    policeClearanceDate: null,
    languages: null,
    dailyBataRate: null,
    isActive: true,
    verificationStatus: 'active',
    policeClearanceStatus: 'not_provided',
  },
  {
    id: 'd0000000-0000-0000-0000-000000000002',
    name: 'Muhammad Fayaz.s',
    phone: null,
    driverType: 'permanent',
    licenseNo: null,
    licenseExpiry: null,
    badgeNo: null,
    policeClearanceDate: null,
    languages: null,
    dailyBataRate: null,
    isActive: true,
    verificationStatus: 'active',
    policeClearanceStatus: 'not_provided',
  },
  {
    id: 'd0000000-0000-0000-0000-000000000003',
    name: 'Asheerkhan',
    phone: null,
    driverType: 'permanent',
    licenseNo: null,
    licenseExpiry: null,
    badgeNo: null,
    policeClearanceDate: null,
    languages: null,
    dailyBataRate: null,
    isActive: true,
    verificationStatus: 'active',
    policeClearanceStatus: 'not_provided',
  },
  {
    id: 'd0000000-0000-0000-0000-000000000004',
    name: 'Afzal',
    phone: null,
    driverType: 'temporary',
    licenseNo: null,
    licenseExpiry: null,
    badgeNo: null,
    policeClearanceDate: null,
    languages: null,
    dailyBataRate: null,
    isActive: true,
    verificationStatus: 'active',
    policeClearanceStatus: 'not_provided',
  },
];

const REAL_SEED_CONTRACTS: Contract[] = [
  {
    id: 'b0000000-0000-0000-0000-000000000001',
    customerId: 'c0000000-0000-0000-0000-000000000001',
    supplierId: 'a0000000-0000-0000-0000-000000000002',
    agreementNo: '202526000005308395',
    agreementDate: '2025-11-01',
    validFrom: '2025-11-01',
    validTo: '2026-09-30',
    contractKind: 'monthly_fixed',
    invoiceFormat: 'F2',
    pricingModel: 'monthly_fixed',
    pricingParams: { fixed_amount: 65000, included_km: 3000, included_hours: 12 },
    status: 'renewal_pending', // VTL status renewal_pending
    billingStyle: 'format_a',
    recurrence: 'monthly',
    vehicleTypeNeeded: '7 seat AC car',
    serviceDescription: 'Supply and maintanance of 7 seat AC car with driver', // wording as printed on invoice 108190
    placeOfSupply: 'Trivandrum, Kerala.',
    airportTaxAtActuals: true,
    tollPermitAtActuals: true,
  },
  {
    id: 'b0000000-0000-0000-0000-000000000002',
    customerId: 'c0000000-0000-0000-0000-000000000002',
    supplierId: 'a0000000-0000-0000-0000-000000000001',
    agreementNo: 'GPS-TRV-2026-08',
    agreementDate: '2026-06-01',
    validFrom: '2026-06-01',
    validTo: '2027-05-31',
    contractKind: 'per_trip_package',
    invoiceFormat: 'F1',
    pricingModel: 'per_trip_package',
    pricingParams: { base_amount: 2415, included_km: 80, included_hours: 10 },
    status: 'active',
    billingStyle: 'format_b',
    recurrence: 'monthly',
  },
];

const REAL_SEED_TERMS: ContractTerm[] = [
  {
    id: 't-vtl-2025',
    contractId: 'b0000000-0000-0000-0000-000000000001',
    effectiveFrom: '2025-08-01',
    effectiveTo: '2025-10-31',
    fixedAmount: 65000,
    includedKm: 2700,
    includedHoursPerDay: 10,
    extraHourRate: 150,
    extraKmRate: 18,
    nightBata: 250,
    outstationBata: 250,
    workingDays: 30,
    extraDayRate: 0,
    roundingMode: 'down',
    gstMode: 'disabled',
  },
  {
    id: 't-vtl-2026',
    contractId: 'b0000000-0000-0000-0000-000000000001',
    effectiveFrom: '2025-11-01',
    effectiveTo: '2026-09-30',
    fixedAmount: 65000,
    includedKm: 3000,
    includedHoursPerDay: 12,
    extraHourRate: 150,
    extraKmRate: 18,
    nightBata: 200,
    outstationBata: 200,
    workingDays: 30,
    extraDayRate: 0,
    roundingMode: 'down',
    gstMode: 'disabled',
  },
];

// SEDAN ONLY SEEDED (Per decision 5: Ertiga, Innova, Tempo Traveller blank and configurable)
const REAL_SEED_RATE_CARDS: RateCard[] = [
  {
    id: 'rc-sedan-gps',
    contractId: 'b0000000-0000-0000-0000-000000000002',
    customerId: 'c0000000-0000-0000-0000-000000000002',
    vehicleType: 'sedan',
    baseAmount: 2415,
    includedHours: 10,
    includedKm: 80,
    extraHourRate: 200,
    extraKmRate: 15,
    minCharge: 2415,
  },
];

const REAL_SEED_VENDORS: Vendor[] = [];

// ---------------------------------------------------------------------------
// Row mappers: PostgREST returns snake_case columns. Previously the raw rows were
// returned typed as camelCase objects, so fields like billingAddress were undefined
// whenever the database was reachable.
// ---------------------------------------------------------------------------
const num = (v: any): number | null => (v === null || v === undefined || v === '' ? null : Number(v));

export function mapCustomerRow(d: any): Customer {
  return {
    id: d.id,
    name: d.name,
    customerType: d.customer_type,
    billingAddress: d.billing_address || '',
    city: d.city,
    state: d.state,
    pincode: d.pincode,
    pan: d.pan,
    gstin: d.gstin,
    contactPerson: d.contact_person,
    phone: d.phone,
    email: d.email,
    paymentTermsDays: Number(d.payment_terms_days || 0),
    defaultSupplierId: d.default_supplier_id,
    defaultInvoiceFormat: d.default_invoice_format || 'F2',
    approvalToken: d.approval_token,
    isActive: d.is_active !== false,
    entityType: d.entity_type ?? null,
    position: d.position ?? null,
    isNotGoodCustomer: Boolean(d.is_not_good_customer),
    extraPhones: Array.isArray(d.extra_phones) ? d.extra_phones : [],
    country: d.country ?? 'India',
    travelSegment: d.travel_segment ?? null,
    tourInterest: d.tour_interest ?? null,
  };
}

export function mapVehicleRow(d: any): Vehicle {
  return {
    id: d.id,
    regNo: d.reg_no,
    displayRegNo: d.display_reg_no || d.reg_no,
    makeModel: d.make_model,
    vehicleType: d.vehicle_type,
    fuelType: d.fuel_type,
    features: Array.isArray(d.features) ? d.features : [],
    seats: Number(d.seats || 0),
    ownership: d.ownership,
    vendorId: d.vendor_id,
    currentOdometer: Number(d.current_odometer || 0),
    kmGapThreshold: Number(d.km_gap_threshold || 15),
    serviceIntervalKm: num(d.service_interval_km) ?? undefined,
    rcExpiry: d.rc_expiry,
    insuranceExpiry: d.insurance_expiry,
    pollutionExpiry: d.pollution_expiry,
    permitExpiry: d.permit_expiry,
    fitnessExpiry: d.fitness_expiry,
    monthlyEmiAmount: num(d.monthly_emi_amount),
    emiDueDay: num(d.emi_due_day),
    engagement: d.engagement === 'on_call' ? 'on_call' : d.engagement === 'permanent' ? 'permanent' : d.ownership === 'hired' ? 'on_call' : 'permanent',
    gpsExpiry: d.gps_expiry ?? null,
    speedGovernorExpiry: d.speed_governor_expiry ?? null,
    isActive: d.is_active !== false,
  };
}

export function mapDriverRow(d: any): Driver {
  return {
    id: d.id,
    name: d.name,
    phone: d.phone,
    driverType: d.driver_type,
    licenseNo: d.license_no,
    licenseExpiry: d.license_expiry,
    badgeNo: d.badge_no,
    policeClearanceDate: d.police_clearance_date,
    languages: d.languages,
    dailyBataRate: num(d.daily_bata_rate),
    isActive: d.is_active !== false,
    residentialAddress: d.residential_address ?? null,
    locationOfOperation: d.location_of_operation ?? null,
    altPhone1: d.alt_phone_1 ?? null,
    altPhone2: d.alt_phone_2 ?? null,
    licenseClass: d.license_class ?? null,
    idProofType: d.id_proof_type ?? null,
    idProofNo: d.id_proof_no ?? null,
    idProofVerified: Boolean(d.id_proof_verified),
    licenseVerified: Boolean(d.license_verified),
    policeClearanceStatus: d.police_clearance_status || 'not_provided',
    verificationStatus: d.verification_status || 'pending_verification',
    validFrom: d.valid_from ?? null,
    validTo: d.valid_to ?? null,
    vendorId: d.vendor_id ?? null,
    currentVehicleId: d.current_vehicle_id ?? null,
    assignedVehicleId: d.assigned_vehicle_id ?? null,
    monthlySalary: num(d.monthly_salary),
    dayRate: num(d.day_rate),
    incentiveRates: d.incentive_rates || {},
    payMode: d.pay_mode === 'percent' ? 'percent' : 'fixed',
    payPercent: num(d.pay_percent),
    payMinAmount: num(d.pay_min_amount),
    approvalOverrideReason: d.approval_override_reason ?? null,
    approvalOverrideBy: d.approval_override_by ?? null,
    approvalOverrideAt: d.approval_override_at ?? null,
    otherWorkRate: num(d.other_work_rate),
    emergencyContactName: d.emergency_contact_name ?? null,
    emergencyContactRelation: d.emergency_contact_relation ?? null,
    emergencyContactPhone: d.emergency_contact_phone ?? null,
    emergencyContactPhone2: d.emergency_contact_phone_2 ?? null,
    ownerDriver: Boolean(d.owner_driver),
    extraPhones: Array.isArray(d.extra_phones) ? d.extra_phones : [],
  };
}

function driverToRow(d: Driver): Record<string, any> {
  return {
    id: d.id,
    name: d.name,
    phone: d.phone || null,
    driver_type: d.driverType,
    license_no: d.licenseNo || null,
    license_expiry: d.licenseExpiry || null,
    badge_no: d.badgeNo || null,
    police_clearance_date: d.policeClearanceDate || null,
    languages: d.languages || null,
    daily_bata_rate: d.dailyBataRate ?? null,
    is_active: d.isActive,
    residential_address: d.residentialAddress || null,
    location_of_operation: d.locationOfOperation || null,
    alt_phone_1: d.altPhone1 || null,
    alt_phone_2: d.altPhone2 || null,
    license_class: d.licenseClass || null,
    id_proof_type: d.idProofType || null,
    id_proof_no: d.idProofNo || null,
    id_proof_verified: Boolean(d.idProofVerified),
    license_verified: Boolean(d.licenseVerified),
    police_clearance_status: d.policeClearanceStatus || 'not_provided',
    verification_status: d.verificationStatus || 'pending_verification',
    valid_from: d.validFrom || null,
    valid_to: d.validTo || null,
    vendor_id: d.vendorId || null,
    current_vehicle_id: d.currentVehicleId || null,
    assigned_vehicle_id: d.assignedVehicleId || null,
    monthly_salary: d.monthlySalary ?? null,
    day_rate: d.dayRate ?? null,
    incentive_rates: d.incentiveRates || {},
    pay_mode: d.payMode === 'percent' ? 'percent' : 'fixed',
    pay_percent: d.payMode === 'percent' ? d.payPercent ?? null : null,
    pay_min_amount: d.payMode === 'percent' ? d.payMinAmount ?? null : null,
    approval_override_reason: d.approvalOverrideReason || null,
    approval_override_by: d.approvalOverrideBy || null,
    approval_override_at: d.approvalOverrideAt || null,
    other_work_rate: d.otherWorkRate ?? null,
    emergency_contact_name: d.emergencyContactName || null,
    emergency_contact_relation: d.emergencyContactRelation || null,
    emergency_contact_phone: d.emergencyContactPhone || null,
    emergency_contact_phone_2: d.emergencyContactPhone2 || null,
    owner_driver: Boolean(d.ownerDriver),
    extra_phones: cleanPhones(d.extraPhones, d.phone),
  };
}

export function mapContractRow(d: any): Contract {
  return {
    id: d.id,
    customerId: d.customer_id,
    supplierId: d.supplier_id,
    agreementNo: d.agreement_no,
    agreementDate: d.agreement_date,
    validFrom: d.valid_from,
    validTo: d.valid_to,
    contractKind: d.contract_kind,
    invoiceFormat: d.invoice_format,
    pricingModel: d.pricing_model,
    pricingParams: d.pricing_params || {},
    status: d.status,
    billingStyle: d.billing_style ?? undefined,
    recurrence: d.recurrence ?? undefined,
    openEnded: Boolean(d.open_ended),
    vehicleTypeNeeded: d.vehicle_type_needed ?? null,
    driverFacilities: d.driver_facilities ?? null,
    paymentTerms: d.payment_terms ?? null,
    serviceDescription: d.service_description ?? null,
    placeOfSupply: d.place_of_supply ?? null,
    airportTaxAtActuals: d.airport_tax_at_actuals ?? true,
    tollPermitAtActuals: d.toll_permit_at_actuals ?? true,
  };
}

export function mapTermRow(d: any): ContractTerm {
  return {
    id: d.id,
    contractId: d.contract_id,
    effectiveFrom: d.effective_from,
    effectiveTo: d.effective_to,
    fixedAmount: Number(d.fixed_amount || 0),
    includedKm: Number(d.included_km || 0),
    includedHoursPerDay: Number(d.included_hours_per_day || 0),
    extraHourRate: Number(d.extra_hour_rate || 0),
    extraKmRate: Number(d.extra_km_rate || 0),
    nightBata: Number(d.night_bata || 0),
    outstationBata: Number(d.outstation_bata || 0),
    workingDays: Number(d.working_days || 30),
    extraDayRate: Number(d.extra_day_rate || 0),
    roundingMode: d.rounding_mode || 'down',
    gstMode: d.gst_mode || 'disabled',
  };
}

export function mapRateCardRow(d: any): RateCard {
  return {
    id: d.id,
    contractId: d.contract_id,
    customerId: d.customer_id,
    vehicleType: d.vehicle_type,
    baseAmount: Number(d.base_amount || 0),
    includedHours: Number(d.included_hours || 0),
    includedKm: Number(d.included_km || 0),
    extraHourRate: Number(d.extra_hour_rate || 0),
    extraKmRate: Number(d.extra_km_rate || 0),
    minCharge: Number(d.min_charge || 0),
  };
}

export function mapVendorRow(d: any): Vendor {
  return {
    id: d.id,
    name: d.name,
    vendorType: d.vendor_type || 'vehicle',
    contactPerson: d.contact_person,
    phone: d.phone,
    email: d.email,
    address: d.address,
    monthlyRent: num(d.monthly_rent),
    kmLimit: num(d.km_limit),
    additionalKmRate: num(d.additional_km_rate),
    maintenanceTerms: d.maintenance_terms,
    altContactPerson: d.alt_contact_person ?? null,
    altPhone: d.alt_phone ?? null,
    profitPercent: num(d.profit_percent),
    noKmLimit: Boolean(d.no_km_limit),
    engagement: d.engagement === 'on_call' ? 'on_call' : 'permanent',
    onCallRateMode: d.on_call_rate_mode ?? null,
    onCallRate: num(d.on_call_rate),
    tollExtra: Boolean(d.toll_extra),
    parkingExtra: Boolean(d.parking_extra),
    otherExtras: d.other_extras ?? null,
    extraPhones: Array.isArray(d.extra_phones) ? d.extra_phones : [],
    operatingAreas: Array.isArray(d.operating_areas) ? d.operating_areas : [],
    notes: d.notes ?? null,
    isBlocked: Boolean(d.is_blocked),
    blockReason: d.block_reason ?? null,
    blockedBy: d.blocked_by ?? null,
    blockedAt: d.blocked_at ?? null,
    isActive: d.is_active !== false,
  };
}

/** Plain-language versions of the database checks users can trip over when saving a customer. */
export function friendlyDbError(msg: string): string {
  if (/customers_gstin_check/.test(msg)) return 'GSTIN is not valid. It must be 15 characters, e.g. 32AAACV7757J2Z0.';
  if (/customers_pan_check/.test(msg)) return 'PAN is not valid. It must be 10 characters, e.g. AAACV7757J.';
  if (/customer_type_check/.test(msg)) return 'Customer type is not one of the allowed types.';
  if (/vendors_vendor_type_check/.test(msg)) return 'This vendor type needs the latest database update. Ask for the update to be applied, then try again.';
  if (/duplicate key/.test(msg)) return 'A record with these details already exists.';
  return msg;
}

/** Replace the contents of an in-memory cache so the *Sync getters see database rows. */
function refreshCache<T>(cache: T[], rows: T[]): T[] {
  cache.splice(0, cache.length, ...rows);
  return [...rows];
}

// Unified API Service
// Several screens ask for the same lists at once (header, bell, page, popups). Share one request per list
// for a few seconds instead of fetching it again each time; any save clears the shared copy.
const LIST_TTL_MS = 10_000;
const listCache = new Map<string, { at: number; promise: Promise<any> }>();
function sharedList<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = listCache.get(key);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.promise.then((v) => (Array.isArray(v) ? ([...v] as T) : v));
  const promise = load().catch((e) => {
    listCache.delete(key);
    throw e;
  });
  listCache.set(key, { at: Date.now(), promise });
  // Each caller gets its own copy of the list, so sorting or filtering in one screen can't affect another
  return promise.then((v) => (Array.isArray(v) ? ([...v] as T) : v));
}
/** Call after changing customers, vehicles, drivers, contracts or vendors so the next read is fresh. */
export function invalidateMasterLists(): void {
  listCache.clear();
}

export const MastersService = {
  getCustomers(): Promise<Customer[]> {
    return sharedList('getCustomers', async () => {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('customers').select('*');
      if (!error && data && data.length > 0) return refreshCache(REAL_SEED_CUSTOMERS, data.map(mapCustomerRow));
    }
    return [...REAL_SEED_CUSTOMERS];
    });
  },

  getVehicles(): Promise<Vehicle[]> {
    return sharedList('getVehicles', async () => {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('vehicles').select('*');
      if (!error && data && data.length > 0) return refreshCache(REAL_SEED_VEHICLES, data.map(mapVehicleRow));
    }
    return [...REAL_SEED_VEHICLES];
    });
  },

  getDrivers(): Promise<Driver[]> {
    return sharedList('getDrivers', async () => {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('drivers').select('*');
      if (!error && data && data.length > 0) return refreshCache(REAL_SEED_DRIVERS, data.map(mapDriverRow));
    }
    return [...REAL_SEED_DRIVERS];
    });
  },

  getContracts(): Promise<Contract[]> {
    return sharedList('getContracts', async () => {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('contracts').select('*');
      if (!error && data && data.length > 0) return refreshCache(REAL_SEED_CONTRACTS, data.map(mapContractRow));
    }
    return [...REAL_SEED_CONTRACTS];
    });
  },

  async getTermsForDate(contractId: string, date: string): Promise<ContractTerm | undefined> {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('contract_terms')
        .select('*')
        .eq('contract_id', contractId)
        .lte('effective_from', date)
        .gte('effective_to', date)
        .maybeSingle();
      if (!error && data) return mapTermRow(data);
    }
    return REAL_SEED_TERMS.find(t =>
      t.contractId === contractId &&
      date >= t.effectiveFrom &&
      date <= t.effectiveTo
    );
  },

  async getRateCard(contractId: string | undefined, vehicleType: string): Promise<RateCard | undefined> {
    if (isSupabaseConfigured) {
      let query = supabase.from('rate_cards').select('*').eq('vehicle_type', vehicleType);
      if (contractId) {
        query = query.eq('contract_id', contractId);
      }
      const { data, error } = await query.maybeSingle();
      if (!error && data) return mapRateCardRow(data);
    }
    return REAL_SEED_RATE_CARDS.find(rc =>
      (contractId ? rc.contractId === contractId : true) &&
      rc.vehicleType.toLowerCase() === vehicleType.toLowerCase()
    );
  },

  async createCustomer(customer: Partial<Customer>): Promise<Customer> {
    invalidateMasterLists();
    const newCustomer: Customer = {
      id: customer.id || crypto.randomUUID(),
      name: customer.name || 'Walk-in Customer',
      customerType: customer.customerType || 'individual',
      billingAddress: customer.billingAddress || 'Trivandrum, Kerala',
      city: customer.city || 'Trivandrum',
      state: customer.state || 'Kerala',
      pincode: customer.pincode || '',
      pan: customer.pan || null,
      gstin: customer.gstin || null,
      contactPerson: customer.contactPerson || null,
      phone: customer.phone || null,
      email: customer.email || null,
      paymentTermsDays: customer.paymentTermsDays || 0,
      defaultSupplierId: customer.defaultSupplierId || null,
      defaultInvoiceFormat: customer.defaultInvoiceFormat || 'F2',
      isActive: true,
      entityType: customer.entityType || null,
      position: customer.position || null,
      extraPhones: cleanPhones(customer.extraPhones, customer.phone),
      country: customer.country || 'India',
      travelSegment: customer.travelSegment || null,
      tourInterest: customer.travelSegment === 'tourist' ? customer.tourInterest || null : null,
    };
    // Supplier ids made in the browser (e.g. "supplier-123") are not database ids; leave them out.
    if (newCustomer.defaultSupplierId && !UUID_RE.test(newCustomer.defaultSupplierId)) newCustomer.defaultSupplierId = null;

    if (isSupabaseConfigured) {
        const { data, error } = await supabase
          .from('customers')
          .insert({
            id: newCustomer.id.startsWith('c-') ? undefined : newCustomer.id,
            name: newCustomer.name,
            customer_type: newCustomer.customerType,
            billing_address: newCustomer.billingAddress,
            city: newCustomer.city,
            state: newCustomer.state,
            pincode: newCustomer.pincode,
            pan: newCustomer.pan,
            gstin: newCustomer.gstin,
            contact_person: newCustomer.contactPerson,
            phone: newCustomer.phone,
            email: newCustomer.email,
            payment_terms_days: newCustomer.paymentTermsDays,
            default_supplier_id: newCustomer.defaultSupplierId,
            default_invoice_format: newCustomer.defaultInvoiceFormat,
            is_active: true,
            entity_type: newCustomer.entityType,
            position: newCustomer.position,
            extra_phones: newCustomer.extraPhones || [],
            country: newCustomer.country,
            travel_segment: newCustomer.travelSegment,
            tour_interest: newCustomer.tourInterest,
          })
          .select()
          .single();
      // A refused save is an error. It used to fall back to a browser-only customer whose id does not
      // exist in the database, so every invoice, contract or payment for it then failed.
      if (error) throw new Error(friendlyDbError(error.message));
      const saved = mapCustomerRow(data);
      REAL_SEED_CUSTOMERS.push(saved);
      return saved;
    }

    REAL_SEED_CUSTOMERS.push(newCustomer);
    return newCustomer;
  },

  /** Edit an existing customer (name, contact, phones, tax details, terms). */
  async updateCustomer(id: string, patch: Partial<Customer>): Promise<Customer> {
    invalidateMasterLists();
    const row: Record<string, any> = {};
    const map: [keyof Customer, string][] = [
      ['name', 'name'], ['customerType', 'customer_type'], ['billingAddress', 'billing_address'], ['city', 'city'],
      ['state', 'state'], ['pincode', 'pincode'], ['pan', 'pan'], ['gstin', 'gstin'], ['contactPerson', 'contact_person'],
      ['phone', 'phone'], ['email', 'email'], ['paymentTermsDays', 'payment_terms_days'], ['defaultSupplierId', 'default_supplier_id'],
      ['entityType', 'entity_type'], ['position', 'position'],
      ['country', 'country'], ['travelSegment', 'travel_segment'], ['tourInterest', 'tour_interest'],
    ];
    for (const [k, col] of map) if (k in patch) row[col] = (patch as any)[k] === '' ? null : (patch as any)[k];
    if (row.default_supplier_id && !UUID_RE.test(row.default_supplier_id)) row.default_supplier_id = null;
    if ('extraPhones' in patch) row.extra_phones = cleanPhones(patch.extraPhones, patch.phone);
    let saved: Customer | undefined;
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('customers').update(row).eq('id', id).select().single();
      if (error) throw new Error(friendlyDbError(error.message));
      saved = mapCustomerRow(data);
    }
    const idx = REAL_SEED_CUSTOMERS.findIndex((c) => c.id === id);
    if (!saved) saved = { ...(REAL_SEED_CUSTOMERS[idx] as Customer), ...patch };
    if (idx >= 0) REAL_SEED_CUSTOMERS[idx] = saved;
    return saved;
  },

  /** Vehicle photos for sales use (stored compressed, loaded only when asked for). */
  async getVehiclePhotos(vehicleId: string): Promise<VehiclePhoto[]> {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase
      .from('vehicle_photos')
      .select('id, vehicle_id, image, caption, sort_order, created_at')
      .eq('vehicle_id', vehicleId)
      .order('sort_order')
      .order('created_at');
    if (error) throw new Error(friendlyDbError(error.message));
    return (data || []).map((r: any) => ({ id: r.id, vehicleId: r.vehicle_id, image: r.image, caption: r.caption, createdAt: r.created_at }));
  },

  async addVehiclePhoto(vehicleId: string, image: string, caption?: string, by?: string): Promise<VehiclePhoto> {
    if (!isSupabaseConfigured) throw new Error('Photos need the database connection.');
    const { data, error } = await supabase
      .from('vehicle_photos')
      .insert({ vehicle_id: vehicleId, image, caption: caption || null, created_by: by || null })
      .select('id, vehicle_id, image, caption, created_at')
      .single();
    if (error) throw new Error(/vehicle_photos_image_check/.test(error.message) ? 'That photo is too large. Try a smaller one.' : friendlyDbError(error.message));
    return { id: data.id, vehicleId: data.vehicle_id, image: data.image, caption: data.caption, createdAt: data.created_at };
  },

  async deleteVehiclePhoto(id: string): Promise<void> {
    if (!isSupabaseConfigured) return;
    const { error } = await supabase.from('vehicle_photos').delete().eq('id', id);
    if (error) throw new Error(friendlyDbError(error.message));
  },

  getContractSync(contractId: string): Contract | undefined {
    return REAL_SEED_CONTRACTS.find((c) => c.id === contractId || contractId.includes(c.id) || (contractId === 'vtl' && c.id === 'b0000000-0000-0000-0000-000000000001') || (contractId === 'school' && c.id === 'b0000000-0000-0000-0000-000000000002'));
  },

  /** Contract terms in force on a date (versioned), from the in-memory cache. */
  /** All versioned terms cached for a contract (load with loadBillingData / getContractTerms first). */
  getTermsSync(contractId: string): ContractTerm[] {
    return REAL_SEED_TERMS.filter((t) => t.contractId === contractId);
  },

  getTermsForDateSync(contractId: string, date: string): ContractTerm | undefined {
    return REAL_SEED_TERMS.find((t) => t.contractId === contractId && date >= t.effectiveFrom && date <= t.effectiveTo);
  },

  getRateCardSync(contractId: string | undefined, vehicleType?: string): RateCard | undefined {
    return REAL_SEED_RATE_CARDS.find(
      (rc) =>
        (contractId ? rc.contractId === contractId : true) &&
        (!vehicleType || rc.vehicleType.toLowerCase() === vehicleType.toLowerCase())
    );
  },

  getVehiclesSync(): Vehicle[] {
    return [...REAL_SEED_VEHICLES];
  },

  getDriversSync(): Driver[] {
    return [...REAL_SEED_DRIVERS];
  },

  /** Finds an existing driver by phone so a returning vendor-supplied driver keeps documents and flags (4.2b). */
  async findDriverByPhone(phone: string): Promise<Driver | undefined> {
    const key = normalisePhone(phone);
    if (!key) return undefined;
    const all = await this.getDrivers();
    return all.find((d) => normalisePhone(d.phone) === key || normalisePhone(d.altPhone1) === key);
  },

  async saveDriver(input: Partial<Driver> & { name: string; driverType: Driver['driverType'] }): Promise<Driver> {
    invalidateMasterLists();
    const existing = input.id ? REAL_SEED_DRIVERS.find((d) => d.id === input.id) : undefined;
    const driver: Driver = {
      ...(existing || {}),
      ...input,
      id: input.id || crypto.randomUUID(),
      isActive: input.isActive ?? existing?.isActive ?? true,
      verificationStatus: input.verificationStatus || existing?.verificationStatus || 'pending_verification',
      policeClearanceStatus: input.policeClearanceStatus || existing?.policeClearanceStatus || 'not_provided',
    } as Driver;

    if (isSupabaseConfigured) {
      // A failed save used to be kept only in this browser, so the profile vanished on reload or on other computers
      const { data, error } = await supabase.from('drivers').upsert(driverToRow(driver)).select().single();
      if (error) throw new Error(friendlyDbError(error.message));
      if (data) Object.assign(driver, mapDriverRow(data));
    }
    const idx = REAL_SEED_DRIVERS.findIndex((d) => d.id === driver.id);
    if (idx >= 0) REAL_SEED_DRIVERS[idx] = driver;
    else REAL_SEED_DRIVERS.push(driver);
    return driver;
  },

  /** Add or edit a vehicle (vehicle master + document expiries, requirements 4.2). */
  async saveVehicle(input: Partial<Vehicle> & { displayRegNo: string }): Promise<Vehicle> {
    invalidateMasterLists();
    const regNo = input.displayRegNo.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const existing = input.id ? REAL_SEED_VEHICLES.find((v) => v.id === input.id) : undefined;
    const v: Vehicle = {
      seats: 5,
      ownership: 'owned',
      vehicleType: 'sedan',
      fuelType: 'diesel',
      currentOdometer: 0,
      kmGapThreshold: 15,
      serviceIntervalKm: 10000,
      isActive: true,
      ...(existing || {}),
      ...input,
      regNo,
      id: input.id || crypto.randomUUID(),
    } as Vehicle;
    if (isSupabaseConfigured) {
      const row = {
        id: v.id,
        reg_no: v.regNo,
        display_reg_no: v.displayRegNo,
        make_model: v.makeModel || null,
        vehicle_type: v.vehicleType || null,
        fuel_type: v.fuelType || 'diesel',
        features: v.features || [],
        seats: v.seats,
        ownership: v.ownership,
        vendor_id: v.ownership === 'owned' ? null : v.vendorId || null,
        current_odometer: v.currentOdometer || 0,
        km_gap_threshold: v.kmGapThreshold || 15,
        service_interval_km: v.serviceIntervalKm || 10000,
        rc_expiry: v.rcExpiry || null,
        insurance_expiry: v.insuranceExpiry || null,
        pollution_expiry: v.pollutionExpiry || null,
        permit_expiry: v.permitExpiry || null,
        fitness_expiry: v.fitnessExpiry || null,
        monthly_emi_amount: v.engagement === 'on_call' ? null : v.monthlyEmiAmount ?? null,
        emi_due_day: v.engagement === 'on_call' ? null : v.emiDueDay ?? null,
        engagement: v.engagement === 'on_call' ? 'on_call' : 'permanent',
        gps_expiry: v.gpsExpiry || null,
        speed_governor_expiry: v.speedGovernorExpiry || null,
        is_active: v.isActive,
      };
      const { data, error } = await supabase.from('vehicles').upsert(row).select().single();
      if (error) throw new Error(/duplicate key/.test(error.message) ? `Vehicle ${v.displayRegNo} is already in the fleet.` : friendlyDbError(error.message));
      if (data) Object.assign(v, mapVehicleRow(data));
    }
    const idx = REAL_SEED_VEHICLES.findIndex((x) => x.id === v.id);
    if (idx >= 0) REAL_SEED_VEHICLES[idx] = v;
    else REAL_SEED_VEHICLES.push(v);
    return v;
  },

  getVendors(): Promise<Vendor[]> {
    return sharedList('getVendors', async () => {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('vendors').select('*').order('name');
      if (!error && data) return refreshCache(REAL_SEED_VENDORS, data.map(mapVendorRow));
    }
    return [...REAL_SEED_VENDORS];
    });
  },

  async saveVendor(input: Partial<Vendor> & { name: string }): Promise<Vendor> {
    invalidateMasterLists();
    const vendor: Vendor = {
      vendorType: 'vehicle',
      isActive: true,
      ...input,
      id: input.id || crypto.randomUUID(),
    } as Vendor;
    const onCall = vendor.engagement === 'on_call';
    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('vendors')
          .upsert({
            id: vendor.id,
            name: vendor.name,
            vendor_type: vendor.vendorType,
            contact_person: vendor.contactPerson || null,
            phone: vendor.phone || null,
            email: vendor.email || null,
            address: vendor.address || null,
            monthly_rent: vendor.monthlyRent ?? null,
            km_limit: vendor.noKmLimit ? null : vendor.kmLimit ?? null,
            engagement: onCall ? 'on_call' : 'permanent',
            on_call_rate_mode: onCall ? vendor.onCallRateMode || 'lump_sum' : null,
            on_call_rate: onCall ? vendor.onCallRate ?? null : null,
            toll_extra: onCall && vendor.onCallRateMode === 'rate_plus_extras' && Boolean(vendor.tollExtra),
            parking_extra: onCall && vendor.onCallRateMode === 'rate_plus_extras' && Boolean(vendor.parkingExtra),
            other_extras: onCall ? vendor.otherExtras || null : null,
            extra_phones: cleanPhones(vendor.extraPhones, vendor.phone),
            alt_contact_person: vendor.altContactPerson || null,
            alt_phone: vendor.altPhone || null,
            profit_percent: vendor.profitPercent ?? null,
            no_km_limit: Boolean(vendor.noKmLimit),
            additional_km_rate: vendor.additionalKmRate ?? null,
            maintenance_terms: vendor.maintenanceTerms || null,
            operating_areas: (vendor.operatingAreas || []).filter((a) => areaText(a).trim()),
            notes: vendor.notes?.trim() || null,
            is_blocked: Boolean(vendor.isBlocked),
            block_reason: vendor.isBlocked ? vendor.blockReason?.trim() || null : null,
            blocked_by: vendor.isBlocked ? vendor.blockedBy || null : null,
            blocked_at: vendor.isBlocked ? vendor.blockedAt || null : null,
            is_active: vendor.isActive,
          })
          .select()
          .single();
        if (error) throw error;
        if (data) Object.assign(vendor, mapVendorRow(data));
      } catch (err: any) {
        // A refused save used to be kept only in this browser and vanished on reload
        throw new Error(friendlyDbError(err?.message || String(err)));
      }
    }
    const idx = REAL_SEED_VENDORS.findIndex((v) => v.id === vendor.id);
    if (idx >= 0) REAL_SEED_VENDORS[idx] = vendor;
    else REAL_SEED_VENDORS.push(vendor);
    return vendor;
  },

  getCustomerSync(customerId: string): Customer | undefined {
    return REAL_SEED_CUSTOMERS.find((c) => c.id === customerId || customerId.includes(c.id) || (customerId === 'vtl' && c.id === 'c0000000-0000-0000-0000-000000000001') || (customerId === 'school' && c.id === 'c0000000-0000-0000-0000-000000000002'));
  },

  async getCustomerById(customerId: string): Promise<Customer | undefined> {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('customers').select('*').eq('id', customerId).maybeSingle();
      if (!error && data) return mapCustomerRow(data);
    }
    return this.getCustomerSync(customerId);
  },

  async getContractById(contractId: string): Promise<Contract | undefined> {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('contracts').select('*').eq('id', contractId).maybeSingle();
      if (!error && data) return mapContractRow(data);
    }
    return this.getContractSync(contractId);
  },

  async createContract(contract: Partial<Contract>): Promise<Contract> {
    invalidateMasterLists();
    const newContract: Contract = {
      id: contract.id || crypto.randomUUID(),
      customerId: contract.customerId || '',
      supplierId: contract.supplierId || '',
      agreementNo: contract.agreementNo || `AGR-${Date.now()}`,
      agreementDate: contract.agreementDate || new Date().toISOString().slice(0, 10),
      validFrom: contract.validFrom || new Date().toISOString().slice(0, 10),
      validTo: contract.validTo || new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10),
      contractKind: contract.contractKind || 'per_trip_package',
      invoiceFormat: contract.invoiceFormat || 'template-inv-format1-school',
      pricingModel: contract.pricingModel || 'per_trip_package',
      pricingParams: contract.pricingParams || {},
      status: contract.status || 'active',
      billingStyle: contract.billingStyle,
      recurrence: contract.recurrence,
      openEnded: contract.openEnded,
      vehicleTypeNeeded: contract.vehicleTypeNeeded,
      driverFacilities: contract.driverFacilities,
      paymentTerms: contract.paymentTerms,
      serviceDescription: contract.serviceDescription,
      placeOfSupply: contract.placeOfSupply,
      airportTaxAtActuals: contract.airportTaxAtActuals,
      tollPermitAtActuals: contract.tollPermitAtActuals,
    };

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase
          .from('contracts')
          .insert({
            id: newContract.id,
            customer_id: newContract.customerId,
            supplier_id: newContract.supplierId,
            agreement_no: newContract.agreementNo,
            agreement_date: newContract.agreementDate,
            valid_from: newContract.validFrom,
            valid_to: newContract.validTo,
            contract_kind: newContract.contractKind,
            invoice_format: newContract.invoiceFormat,
            pricing_model: newContract.pricingModel,
            pricing_params: newContract.pricingParams,
            status: newContract.status,
            billing_style: newContract.billingStyle || (newContract.pricingModel === 'monthly_fixed' ? 'format_a' : 'format_b'),
            recurrence: newContract.recurrence || 'monthly',
            open_ended: Boolean(newContract.openEnded),
            vehicle_type_needed: newContract.vehicleTypeNeeded || null,
            driver_facilities: newContract.driverFacilities || null,
            payment_terms: newContract.paymentTerms || null,
            service_description: newContract.serviceDescription || null,
            place_of_supply: newContract.placeOfSupply || null,
            airport_tax_at_actuals: newContract.airportTaxAtActuals ?? true,
            toll_permit_at_actuals: newContract.tollPermitAtActuals ?? true,
          })
          .select()
          .single();
        if (!error && data) {
          const saved = mapContractRow(data);
          REAL_SEED_CONTRACTS.push(saved);
          return saved;
        }
      } catch (err) {
        console.warn('Fallback saving contract locally:', err);
      }
    }

    REAL_SEED_CONTRACTS.push(newContract);
    return newContract;
  },

  /** Renew / revise / close a contract (requirements 4.1a: "a contract can be renewed, revised, or closed"). */
  async updateContract(id: string, patch: Partial<Contract>): Promise<Contract | undefined> {
    invalidateMasterLists();
    const idx = REAL_SEED_CONTRACTS.findIndex((c) => c.id === id);
    if (idx >= 0) REAL_SEED_CONTRACTS[idx] = { ...REAL_SEED_CONTRACTS[idx], ...patch };
    if (isSupabaseConfigured) {
      const row: Record<string, any> = {};
      if (patch.validTo !== undefined) row.valid_to = patch.validTo;
      if (patch.validFrom !== undefined) row.valid_from = patch.validFrom;
      if (patch.status !== undefined) row.status = patch.status;
      if (patch.agreementNo !== undefined) row.agreement_no = patch.agreementNo;
      if (patch.agreementDate !== undefined) row.agreement_date = patch.agreementDate;
      if (patch.serviceDescription !== undefined) row.service_description = patch.serviceDescription;
      if (patch.placeOfSupply !== undefined) row.place_of_supply = patch.placeOfSupply;
      if (patch.billingStyle !== undefined) row.billing_style = patch.billingStyle;
      if (Object.keys(row).length > 0) {
        const { data, error } = await supabase.from('contracts').update(row).eq('id', id).select().maybeSingle();
        if (error) throw new Error(error.message);
        if (data) {
          const mapped = mapContractRow(data);
          if (idx >= 0) REAL_SEED_CONTRACTS[idx] = mapped;
          return mapped;
        }
      }
    }
    return idx >= 0 ? REAL_SEED_CONTRACTS[idx] : undefined;
  },

  /**
   * Loads everything an invoice for this contract is priced from (customer, contract, versioned terms,
   * rate cards) into the caches the sync getters read. Without this, contracts created in the app were
   * priced from stale seed data: a blank customer, ignored terms and ₹0 per-trip rates.
   */
  async loadBillingData(contractId: string): Promise<void> {
    await Promise.all([this.getCustomers(), this.getContracts()]);
    await this.getContractTerms(contractId);
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.from('rate_cards').select('*').eq('contract_id', contractId);
      if (!error && data) {
        for (let i = REAL_SEED_RATE_CARDS.length - 1; i >= 0; i--) {
          if (REAL_SEED_RATE_CARDS[i].contractId === contractId) REAL_SEED_RATE_CARDS.splice(i, 1);
        }
        REAL_SEED_RATE_CARDS.push(...data.map(mapRateCardRow));
      }
    }
  },

  async getContractTerms(contractId: string): Promise<ContractTerm[]> {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('contract_terms')
        .select('*')
        .eq('contract_id', contractId)
        .order('effective_from', { ascending: false });
      if (!error && data && data.length > 0) {
        const mapped = data.map(mapTermRow);
        // The database is the source of truth for this contract: replace its cached (seed) versions
        // entirely, otherwise seed and database copies of the same term were both kept.
        for (let i = REAL_SEED_TERMS.length - 1; i >= 0; i--) {
          if (REAL_SEED_TERMS[i].contractId === contractId) REAL_SEED_TERMS.splice(i, 1);
        }
        REAL_SEED_TERMS.push(...mapped);
        return mapped;
      }
    }
    return REAL_SEED_TERMS.filter((t) => t.contractId === contractId);
  },

  async createContractTerm(term: Partial<ContractTerm>): Promise<ContractTerm> {
    const newTerm: ContractTerm = {
      id: term.id || crypto.randomUUID(),
      contractId: term.contractId || '',
      effectiveFrom: term.effectiveFrom || new Date().toISOString().slice(0, 10),
      effectiveTo: term.effectiveTo || '2099-12-31',
      fixedAmount: Number(term.fixedAmount || 0),
      includedKm: Number(term.includedKm || 0),
      includedHoursPerDay: Number(term.includedHoursPerDay || 0),
      extraHourRate: Number(term.extraHourRate || 0),
      extraKmRate: Number(term.extraKmRate || 0),
      nightBata: Number(term.nightBata || 0),
      outstationBata: Number(term.outstationBata || 0),
      workingDays: Number(term.workingDays || 30),
      extraDayRate: Number(term.extraDayRate || 0),
      roundingMode: term.roundingMode || 'down',
      gstMode: term.gstMode || 'disabled',
      legacyDecimalHoursBug: term.legacyDecimalHoursBug,
    };

    if (isSupabaseConfigured) {
      try {
        await supabase.from('contract_terms').insert({
          id: newTerm.id,
          contract_id: newTerm.contractId,
          effective_from: newTerm.effectiveFrom,
          effective_to: newTerm.effectiveTo,
          fixed_amount: newTerm.fixedAmount,
          included_km: newTerm.includedKm,
          included_hours_per_day: newTerm.includedHoursPerDay,
          extra_hour_rate: newTerm.extraHourRate,
          extra_km_rate: newTerm.extraKmRate,
          night_bata: newTerm.nightBata,
          outstation_bata: newTerm.outstationBata,
          working_days: newTerm.workingDays,
          extra_day_rate: newTerm.extraDayRate,
          rounding_mode: newTerm.roundingMode,
          gst_mode: newTerm.gstMode,
        });
      } catch (err) {
        console.warn('Fallback saving contract term locally:', err);
      }
    }

    REAL_SEED_TERMS.push(newTerm);
    return newTerm;
  },
};
