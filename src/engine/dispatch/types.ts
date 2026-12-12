// Enquiries → Quotations → Bookings (TripDesk requirements §3, §4.1, §4.1a, §5)

/**
 * Customer types selectable at the top of the Quote Builder (§4.1a).
 * 'school' is kept for existing per-trip clients billed on Format B.
 */
import type { RewardTerms } from '../referrals';

export type CustomerType = 'individual' | 'group' | 'agent' | 'corporate' | 'long_term' | 'hotel_contract' | 'school';

export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  individual: 'Individual / Family',
  group: 'Group',
  agent: 'Agent / Tour Operator',
  corporate: 'Company (Corporate)',
  long_term: 'Long-Term Contract',
  hotel_contract: 'Hotel Contract',
  school: 'School / Institution',
};

/** Who brought the lead (§3, §4.1). */
export type SalesSource = 'direct' | 'internal_sales' | 'agent';

export const SALES_SOURCE_LABELS: Record<SalesSource, string> = {
  direct: 'Direct',
  internal_sales: 'Internal Sales',
  agent: 'Agent',
};

export type EnquiryStatus = 'new' | 'quoted' | 'converted' | 'lost';
export type VehicleCategory = 'sedan' | 'suv' | 'tempo' | 'luxury';

/**
 * What the customer is asking for. Tour packages are handled separately from vehicle work:
 * they carry stay, food, activities, guide and a day-by-day itinerary.
 */
export type ServiceType = 'taxi' | 'day_trip' | 'tour_package' | 'contract' | 'other';

export const SERVICE_TYPE_LABELS: Record<ServiceType, string> = {
  taxi: 'Taxi / transfer',
  day_trip: 'Day trip',
  tour_package: 'Tour package',
  contract: 'Contract (monthly / long-term)',
  other: 'Other',
};

/** Service type of an older record that was saved before service types existed. */
export function inferServiceType(r: {
  serviceType?: ServiceType;
  requirement?: string;
  customerType?: CustomerType;
  stay?: { required?: boolean } | null;
  food?: { required?: boolean } | null;
  activities?: unknown[] | null;
}): ServiceType {
  if (r.serviceType) return r.serviceType;
  if (r.customerType === 'long_term' || r.customerType === 'hotel_contract') return 'contract';
  const req = (r.requirement || '').toLowerCase();
  if (/package|tour/.test(req)) return 'tour_package';
  if (/contract/.test(req)) return 'contract';
  if (r.stay?.required || r.food?.required || (r.activities && r.activities.length > 0)) return 'tour_package';
  return 'taxi';
}

export interface CustomerEnquiry {
  id: string;
  enquiryDate: string; // YYYY-MM-DD
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerType: CustomerType;
  salesSource?: SalesSource;
  agentName?: string;
  /** Referred by someone who is not an agent (hotel staff etc.); rewarded when the trip is done. */
  referrerId?: string;
  referrerName?: string;
  /** Reward for this guest if it differs from the referrer's usual terms. */
  referralTerms?: RewardTerms;
  /** Person to talk to (when the customer is a company, group or agent). */
  contactPerson?: string;
  /** Region / location the enquiry is for, e.g. Munnar, North Kerala. */
  region?: string;
  requirement?: string; // vehicle, driver, activity, hotel, guide, package or special requirement
  serviceType?: ServiceType;
  /** Tour package only: number of nights, adults and children, and hotel category wanted. */
  tourNights?: number;
  tourAdults?: number;
  tourChildren?: number;
  tourHotelCategory?: string;
  tourRooms?: number;
  pickupLocation: string;
  dropLocation: string;
  startDate: string;
  endDate: string;
  vehicleCategory: VehicleCategory;
  estimatedKm: number;
  estimatedDays: number;
  estimatedHours: number;
  status: EnquiryStatus;
  notes?: string;
  quoteId?: string;
  createdAt: string;
}

export type TariffType = 'local_hourly' | 'outstation_daily' | 'airport_transfer' | 'fixed_package';

export interface QuotePricingInput {
  tariffType: TariffType;
  vehicleCategory: VehicleCategory;
  basePackageKm: number;
  basePackageHours: number;
  basePackageAmount: number;
  estimatedKm: number;
  estimatedHours: number;
  estimatedDays: number;
  extraKmRate: number;
  extraHourRate: number;
  driverBataPerDay: number;
  driverNightBataPerNight: number;
  nightStayCount: number;
  tollParkingEstimate: number;
  permitEstimate: number;
  taxRatePercent: number; // e.g. 5, 12, 18 or 0
  isTaxInclusive?: boolean;
  /** Stay + food + activities added on top of the vehicle price (§4.1a). */
  addOnsAmount?: number;
  /** Daily minimum for the vehicle (tour packages / vehicle quotes): vehicle charge ≥ this × days. */
  minDailyAmount?: number;
}

export interface QuoteCalculationBreakdown {
  baseAmount: number;
  extraKm: number;
  extraKmAmount: number;
  extraHours: number;
  extraHoursAmount: number;
  driverBataAmount: number;
  nightBataAmount: number;
  tollParkingAmount: number;
  permitAmount: number;
  addOnsAmount?: number;
  /** Added so the vehicle charge reaches the daily minimum. */
  minimumTopUp?: number;
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  grandTotal: number;
}

/** Quote lifecycle (§4.1a): sent / viewed / accepted / expired, plus rejected with reason (§3 step 4). */
export type QuoteStatus = 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired' | 'converted_to_booking';

// ---------------------------------------------------------------------------
// Quote Builder sections (§4.1a)
// ---------------------------------------------------------------------------

/** Pickup date, time & place + drop date & place, captured on every trip-based quote. */
export interface TripDetails {
  pickupDate: string;
  pickupTime: string;
  pickupPlace: string;
  dropDate: string;
  dropPlace: string;
  placesToVisit?: string;
  days?: number;
  groupSize?: number;
  freshUpRequired?: boolean;
  freshUpNotes?: string;
}

export interface StayRequirement {
  required: boolean;
  budget?: number;
  propertyType?: string; // standard, resort, homestay, villa…
  rooms?: number;
  roomTypes?: string;
  hotelVendorId?: string; // flags on the hotel are surfaced in the builder (§4.10)
  hotelName?: string;
  specialRequirement?: string;
  amount: number; // priced into the quote
}

export interface FoodRequirement {
  required: boolean;
  mealsIncluded?: string;
  catering?: string;
  preferredRestaurant?: string;
  notes?: string;
  amount: number;
}

export interface ActivityLine {
  activityId?: string;
  name: string;
  date: string;
  people: number;
  ratePerPerson: number;
  total: number;
}

/** Other quote items: tour guide, entry tickets, boat ride… priced per unit. */
export interface QuoteExtraItem {
  name: string;
  qty: number;
  unit: string; // per day / per person / per trip
  rate: number;
  total: number;
}

export const QUOTE_EXTRA_ITEM_PRESETS: { name: string; unit: string }[] = [
  { name: 'Tour guide', unit: 'per day' },
  { name: 'Entry tickets', unit: 'per person' },
  { name: 'Boat ride / houseboat', unit: 'per trip' },
  { name: 'Jeep safari', unit: 'per trip' },
  { name: 'Welcome kit / water', unit: 'per person' },
  { name: 'Photographer', unit: 'per day' },
];

/** Agent's own details, kept for the office only: never printed on the quote sent to the customer. */
export interface AgentContact {
  name?: string;
  phone?: string;
  position?: string;
  email?: string;
}

export interface Traveller {
  guestId?: string;
  name: string;
  phone?: string;
}

export interface CorporateDetails {
  companyName: string;
  contactPerson: string;
  vehicleType: string;
  seatsNeeded?: number;
  invoicingTerms?: string; // per trip, or monthly on Format B
}

export interface RateCardLine {
  vehicleType: string;
  rate: number;
  unit: string; // per trip / per day / per km …
}

export interface HotelContractDetails {
  hotelName: string;
  contactPerson: string;
  position?: string;
  email?: string;
  phone?: string;
  rateCard: RateCardLine[];
  paymentSchedule: 'daily' | 'weekly' | 'monthly';
}

export interface LongTermContractDetails {
  companyOrPerson: string;
  vehicleType: string;
  driverFacilities?: string;
  startDate: string;
  endDate?: string;
  openEnded: boolean;
  paymentTerms?: string;
  recurrence: 'daily' | 'weekly' | 'monthly';
  // Rate card (feeds the Daily Trip Ledger and invoice, §4.4a)
  fixedAmount: number; // per cycle (monthly amount or per-day rate)
  minKm: number; // KM limit per cycle
  extraKmRate: number;
  dutyHoursPerDay: number;
  extraHourRate: number;
  otRate?: number;
  otherAllowances?: string;
  nightBata: number;
  outstationBata: number;
  airportTaxAtActuals: boolean;
  tollPermitAtActuals: boolean;
  agreementNo?: string;
  agreementDate?: string;
  validUpTo?: string;
  billingStyle: 'format_a' | 'format_b';
}

export interface Quote {
  id: string;
  quoteNumber: string; // e.g. Q-2026-001
  serviceType?: ServiceType;
  enquiryId?: string;
  supplierId: string; // issuing company profile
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
  date: string;
  validUntil: string;
  // Kept for list views & older records (mirrors trip.pickupPlace / dropPlace / dates)
  pickupLocation: string;
  dropLocation: string;
  startDate: string;
  endDate: string;
  tariffType: TariffType;
  vehicleCategory: VehicleCategory;
  pricingInput: QuotePricingInput;
  breakdown: QuoteCalculationBreakdown;
  termsAndConditions: string[];
  status: QuoteStatus;
  bookingId?: string;
  contractId?: string; // set when a long-term / hotel contract quote is accepted
  // Builder sections
  trip?: TripDetails;
  stay?: StayRequirement;
  food?: FoodRequirement;
  activities?: ActivityLine[];
  travellers?: Traveller[];
  corporate?: CorporateDetails;
  hotelContract?: HotelContractDetails;
  longTerm?: LongTermContractDetails;
  specialRequirement?: string;
  /** Tour guide and other priced items. */
  extraItems?: QuoteExtraItem[];
  /** Internal only — never shown on the customer quote. */
  agentContact?: AgentContact;
  /** Region / location (carried from the enquiry). */
  region?: string;
  /** Vehicle / driver pencilled in while quoting (flags on them were shown before selection, §4.10). */
  preferredVehicleId?: string;
  preferredDriverId?: string;
  // Rejection follow-up (§3 step 4)
  rejectionReason?: string;
  competitorDetails?: string;
  winBackNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type BookingStatus = 'confirmed' | 'dispatched' | 'running' | 'completed' | 'cancelled';

export interface Booking {
  id: string;
  bookingNumber: string; // e.g. BK-2026-001
  serviceType?: ServiceType;
  quoteId?: string;
  supplierId: string;
  supplierName: string;
  customerName: string;
  customerPhone: string;
  customerType?: CustomerType;
  salesSource?: SalesSource;
  agentName?: string;
  referrerId?: string;
  referrerName?: string;
  referralTerms?: RewardTerms;
  pickupDateTime: string; // ISO
  returnDateTime: string; // ISO
  pickupAddress: string;
  destination: string;
  vehicleCategory: VehicleCategory;
  allocatedVehicleId?: string;
  allocatedVehiclePlate?: string;
  allocatedVehicleModel?: string;
  /** Bookings list "Vehicle Name" column (§4.1); vendor vehicle name/number for hired vehicles. */
  allocatedVehicleName?: string;
  allocatedDriverId?: string;
  allocatedDriverName?: string;
  allocatedDriverPhone?: string;
  advanceAmountReceived: number;
  advancePaymentMode?: 'cash' | 'upi' | 'bank';
  advancePaymentRef?: string;
  agreedEstimatedTotal: number;
  status: BookingStatus;
  specialInstructions?: string;
  overrideReason?: string; // Logged when admin overrides an 'avoid' flag
  invoiceId?: string;
  dutySlipId?: string;
  travellers?: Traveller[];
  createdAt: string;
  updatedAt: string;
}

export interface DutySlip {
  id: string;
  bookingId: string;
  slipNumber: string; // e.g. DS-2026-001
  dutyDate: string;
  reportingTime: string;
  reportingAddress: string;
  passengerName: string;
  passengerPhone: string;
  vehiclePlate: string;
  vehicleModel: string;
  driverName: string;
  driverPhone: string;
  openingKm: number;
  closingKm?: number;
  totalKmRun?: number;
  openingTime: string;
  closingTime?: string;
  totalHours?: number;
  tollAmount: number;
  parkingAmount: number;
  permitAmount: number;
  driverBata: number;
  customerNotes?: string;
  status: 'dispatched' | 'closed';
}

/** Which Quote Builder sections apply to a customer type (§4.1a, §5). */
export function quoteSectionsFor(type: CustomerType): {
  trip: boolean;
  stayFoodActivities: boolean;
  corporate: boolean;
  hotelContract: boolean;
  longTerm: boolean;
  travellers: boolean;
  vehiclePricing: boolean;
} {
  switch (type) {
    case 'individual':
    case 'group':
    case 'agent':
      return { trip: true, stayFoodActivities: true, corporate: false, hotelContract: false, longTerm: false, travellers: true, vehiclePricing: true };
    case 'corporate':
    case 'school':
      // Corporate quotes cover trips with the type of vehicle only — no stay, food or activities.
      return { trip: true, stayFoodActivities: false, corporate: true, hotelContract: false, longTerm: false, travellers: true, vehiclePricing: true };
    case 'hotel_contract':
      // No pickup/drop dates, itinerary or group size for hotel contracts.
      return { trip: false, stayFoodActivities: false, corporate: false, hotelContract: true, longTerm: false, travellers: false, vehiclePricing: false };
    case 'long_term':
      return { trip: false, stayFoodActivities: false, corporate: false, hotelContract: false, longTerm: true, travellers: false, vehiclePricing: false };
  }
}
