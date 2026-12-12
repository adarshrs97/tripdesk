import React, { useEffect, useMemo, useState } from 'react';
import { QuoteItinerariesBox } from '../itinerary/QuoteItinerariesBox';
import { ServiceBadge } from './ServiceBadge';
import {
  FileText,
  Plus,
  Printer,
  CheckCircle2,
  ArrowRight,
  Share2,
  Search,
  Trash2,
  XCircle,
  Eye,
  UserPlus,
  TrendingDown,
  History,
} from 'lucide-react';
import {
  Quote,
  QuotePricingInput,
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
  CUSTOMER_TYPE_LABELS,
  SALES_SOURCE_LABELS,
  quoteSectionsFor,
  AgentContact,
  QuoteExtraItem,
  QUOTE_EXTRA_ITEM_PRESETS,
  SERVICE_TYPE_LABELS,
  ServiceType,
  inferServiceType,
} from '../../engine/dispatch/types';
import { calculateQuoteBreakdown, activitiesTotal, EMPTY_TARIFF_RATE } from '../../engine/dispatch/quoteCalculator';
import { DispatchService, ActivityMasterItem, GuestRecord, HistoryMatch } from '../../services/dispatchService';
import { SettingsService } from '../../services/settingsService';
import { MastersService, Vehicle, Driver, Vendor, driverAssignability } from '../../services/mastersService';
import { VehiclePicker } from '../common/VehiclePicker';
import { FlagsService } from '../../services/flagsService';
import { InternalFlag } from '../../engine/flags';
import { EntityFlagBadge } from '../flags/EntityFlagBadge';
import { useSuppliers } from '../../context/SupplierContext';
import { InfoTip } from '../help/InfoTip';
import { ReferrerPicker, ReferralValue } from '../referrals/ReferrerPicker';

interface QuoteBuilderViewProps {
  initialEnquiryId?: string;
  onNavigateToBooking?: (bookingId: string) => void;
}

const BUILDER_TYPES: CustomerType[] = ['individual', 'group', 'agent', 'corporate', 'long_term', 'hotel_contract'];

const STATUS_STYLES: Record<QuoteStatus, string> = {
  draft: 'bg-gray-100 text-gray-800',
  sent: 'bg-blue-100 text-blue-800',
  viewed: 'bg-indigo-100 text-indigo-800',
  accepted: 'bg-emerald-100 text-emerald-800',
  converted_to_booking: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  expired: 'bg-amber-100 text-amber-800',
};

const STATUS_LABELS: Record<QuoteStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  viewed: 'Viewed',
  accepted: 'Accepted',
  converted_to_booking: 'Accepted · booked',
  rejected: 'Rejected',
  expired: 'Expired',
};

const todayIso = () => new Date().toISOString().slice(0, 10);

const emptyTrip = (): TripDetails => ({
  pickupDate: todayIso(),
  pickupTime: '08:00',
  pickupPlace: '',
  dropDate: todayIso(),
  dropPlace: '',
  placesToVisit: '',
  days: 1,
  groupSize: undefined,
  freshUpRequired: false,
  freshUpNotes: '',
});
const emptyStay = (): StayRequirement => ({ required: false, amount: 0 });
const emptyFood = (): FoodRequirement => ({ required: false, amount: 0 });
const emptyCorporate = (): CorporateDetails => ({ companyName: '', contactPerson: '', vehicleType: '', seatsNeeded: undefined, invoicingTerms: 'Per trip' });
const emptyHotel = (): HotelContractDetails => ({ hotelName: '', contactPerson: '', position: '', email: '', phone: '', rateCard: [{ vehicleType: '', rate: 0, unit: 'per trip' }], paymentSchedule: 'monthly' });
const emptyLongTerm = (): LongTermContractDetails => ({
  companyOrPerson: '',
  vehicleType: '',
  driverFacilities: '',
  startDate: todayIso(),
  endDate: '',
  openEnded: false,
  paymentTerms: '',
  recurrence: 'monthly',
  fixedAmount: 0,
  minKm: 0,
  extraKmRate: 0,
  dutyHoursPerDay: 0,
  extraHourRate: 0,
  otRate: 0,
  otherAllowances: '',
  nightBata: 0,
  outstationBata: 0,
  airportTaxAtActuals: true,
  tollPermitAtActuals: true,
  agreementNo: '',
  agreementDate: '',
  validUpTo: '',
  billingStyle: 'format_a',
});

const inputCls = 'w-full px-3 py-2 border border-line rounded-lg focus:border-brand focus:outline-none bg-white';
const numCls = 'w-full px-2.5 py-1.5 border border-line rounded bg-white font-mono';
const labelCls = 'block font-semibold text-ink mb-1';

const Section: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({ title, hint, children }) => (
  <fieldset className="border border-line rounded-xl p-4 space-y-3">
    <legend className="px-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-soft">{title}</legend>
    {hint && <p className="text-[11px] text-ink-faint -mt-1">{hint}</p>}
    {children}
  </fieldset>
);

const num = (v: string) => (v === '' ? 0 : Number(v));

export const QuoteBuilderView: React.FC<QuoteBuilderViewProps> = ({ onNavigateToBooking }) => {
  const { suppliers, activeSupplier } = useSuppliers();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null);
  const [mode, setMode] = useState<'list' | 'create' | 'lost'>('list');
  const [statusFilter, setStatusFilter] = useState<'all' | QuoteStatus>('all');
  const [copiedNotification, setCopiedNotification] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Masters for flags / selections
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [hotelVendors, setHotelVendors] = useState<Vendor[]>([]);
  const [activityMaster, setActivityMaster] = useState<ActivityMasterItem[]>([]);

  // Convert / reject modals
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [advanceAmount, setAdvanceAmount] = useState('0');
  const [paymentMode, setPaymentMode] = useState<'cash' | 'upi' | 'bank'>('bank');
  const [paymentRef, setPaymentRef] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [competitorDetails, setCompetitorDetails] = useState('');
  const [winBackNotes, setWinBackNotes] = useState('');
  const [markNotGood, setMarkNotGood] = useState(false);

  // ---- Builder state ----
  const [customerType, setCustomerType] = useState<CustomerType>('individual');
  const [salesSource, setSalesSource] = useState<SalesSource>('direct');
  const [agentName, setAgentName] = useState('');
  const [referral, setReferral] = useState<ReferralValue>({});
  const [agentContact, setAgentContact] = useState<AgentContact>({});
  const [region, setRegion] = useState('');
  const [extraItems, setExtraItems] = useState<QuoteExtraItem[]>([]);
  const [minDailyAmount, setMinDailyAmount] = useState(0);
  const [supplierId, setSupplierId] = useState(activeSupplier?.id || suppliers[0]?.id || '');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [trip, setTrip] = useState<TripDetails>(emptyTrip);
  const [stay, setStay] = useState<StayRequirement>(emptyStay);
  const [food, setFood] = useState<FoodRequirement>(emptyFood);
  const [activities, setActivities] = useState<ActivityLine[]>([]);
  const [travellers, setTravellers] = useState<Traveller[]>([]);
  const [corporate, setCorporate] = useState<CorporateDetails>(emptyCorporate);
  const [hotel, setHotel] = useState<HotelContractDetails>(emptyHotel);
  const [longTerm, setLongTerm] = useState<LongTermContractDetails>(emptyLongTerm);
  const [specialRequirement, setSpecialRequirement] = useState('');
  const [preferredVehicleId, setPreferredVehicleId] = useState('');
  const [preferredDriverId, setPreferredDriverId] = useState('');

  // Vehicle pricing (trip-based quotes)
  const [tariffType, setTariffType] = useState<TariffType>('local_hourly');
  const [vehicleCategory, setVehicleCategory] = useState<VehicleCategory>('sedan');
  const [basePackageKm, setBasePackageKm] = useState(0);
  const [basePackageHours, setBasePackageHours] = useState(0);
  const [basePackageAmount, setBasePackageAmount] = useState(0);
  const [estimatedKm, setEstimatedKm] = useState(0);
  const [estimatedHours, setEstimatedHours] = useState(0);
  const [extraKmRate, setExtraKmRate] = useState(0);
  const [extraHourRate, setExtraHourRate] = useState(0);
  const [driverBataPerDay, setDriverBataPerDay] = useState(0);
  const [driverNightBataPerNight, setDriverNightBataPerNight] = useState(0);
  const [nightStayCount, setNightStayCount] = useState(0);
  const [tollParkingEstimate, setTollParkingEstimate] = useState(0);
  const [permitEstimate, setPermitEstimate] = useState(0);
  const [taxRatePercent, setTaxRatePercent] = useState(0);
  const [isTaxInclusive, setIsTaxInclusive] = useState(false);

  // Prefill / traveller search
  const [historyTerm, setHistoryTerm] = useState('');
  const [historyResults, setHistoryResults] = useState<HistoryMatch[]>([]);
  const [guestTerm, setGuestTerm] = useState('');
  const [guestResults, setGuestResults] = useState<GuestRecord[]>([]);
  const [newTraveller, setNewTraveller] = useState<Traveller>({ name: '', phone: '' });
  const [newActivityName, setNewActivityName] = useState('');

  // Flags on selected entities (shown before the selection is added)
  const [vehicleFlags, setVehicleFlags] = useState<InternalFlag[]>([]);
  const [driverFlags, setDriverFlags] = useState<InternalFlag[]>([]);
  const [hotelFlags, setHotelFlags] = useState<InternalFlag[]>([]);

  const [serviceType, setServiceType] = useState<ServiceType>('taxi');
  const baseSections = quoteSectionsFor(customerType);
  // Stay, food and activities belong to tour packages only; taxi and day trips are vehicle work.
  const isTourPackage = baseSections.stayFoodActivities && serviceType === 'tour_package';
  const sections = { ...baseSections, stayFoodActivities: isTourPackage };
  const [enquiryId, setEnquiryId] = useState<string | undefined>();

  // Opened from an enquiry ("Create quote") or to view a quote ("View quote")
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split('?')[1] || '');
    const enqId = params.get('enquiry');
    const quoteId = params.get('quote');
    if (quoteId) {
      DispatchService.getQuotes().then((list) => {
        const q = list.find((x) => x.id === quoteId);
        if (q) setSelectedQuote(q);
      });
    } else if (enqId) {
      DispatchService.getEnquiries().then((list) => {
        const e = list.find((x) => x.id === enqId);
        if (!e) return;
        resetBuilder();
        setEnquiryId(e.id);
        setServiceType(inferServiceType(e) === 'contract' ? 'taxi' : inferServiceType(e));

        setCustomerType(BUILDER_TYPES.includes(e.customerType) ? e.customerType : 'individual');
        setSalesSource(e.salesSource || 'direct');
        setAgentName(e.agentName || '');
        setReferral({ referrerId: e.referrerId, referrerName: e.referrerName, referralTerms: e.referralTerms });
        setRegion(e.region || '');
        if (e.contactPerson && e.customerType === 'agent') setAgentContact({ name: e.contactPerson });
        setCustomerName(e.customerName);
        setCustomerPhone(e.customerPhone || '');
        setCustomerEmail(e.customerEmail || '');
        setVehicleCategory(e.vehicleCategory || 'sedan');
        setEstimatedKm(e.estimatedKm || 0);
        setTrip({ ...emptyTrip(), pickupDate: e.startDate || todayIso(), dropDate: e.endDate || e.startDate || todayIso(), pickupPlace: e.pickupLocation || '', dropPlace: e.dropLocation || '', days: e.estimatedDays || 1 });
        const tourFacts =
          e.serviceType === 'tour_package'
            ? [
                e.tourNights ? `${e.tourNights} night(s)` : '',
                e.tourAdults ? `${e.tourAdults} adult(s)` : '',
                e.tourChildren ? `${e.tourChildren} child(ren)` : '',
                e.tourRooms ? `${e.tourRooms} room(s)` : '',
                e.tourHotelCategory ? `${e.tourHotelCategory} hotels` : '',
              ].filter(Boolean).join(', ')
            : '';
        if (e.serviceType === 'tour_package' && (e.tourHotelCategory || e.tourRooms)) setStay((st) => ({ ...st, required: true, propertyType: e.tourHotelCategory, rooms: e.tourRooms }));
        setSpecialRequirement([e.requirement, tourFacts, e.notes].filter(Boolean).join(' — '));
        setMode('create');
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadQuotes();
    MastersService.getVehicles().then(setVehicles);
    MastersService.getDrivers().then(setDrivers);
    MastersService.getVendors().then((v) => setHotelVendors(v.filter((x) => x.vendorType === 'hotel')));
    DispatchService.getActivities().then(setActivityMaster);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    SettingsService.getQuoteTariffs().then((tariffs) => {
      const r = tariffs[tariffType]?.[vehicleCategory] || EMPTY_TARIFF_RATE;
      setBasePackageKm(r.baseKm || 0);
      setBasePackageHours(r.baseHours || 0);
      setBasePackageAmount(r.baseAmount || 0);
      setExtraKmRate(r.extraKmRate || 0);
      setExtraHourRate(r.extraHourRate || 0);
      setDriverBataPerDay(r.bataPerDay || 0);
      setDriverNightBataPerNight(r.nightBata || 0);
    });
  }, [tariffType, vehicleCategory]);

  useEffect(() => {
    if (preferredVehicleId) FlagsService.getFlagsForEntity('vehicle', preferredVehicleId).then(setVehicleFlags);
    else setVehicleFlags([]);
  }, [preferredVehicleId]);
  useEffect(() => {
    if (preferredDriverId) FlagsService.getFlagsForEntity('driver', preferredDriverId).then(setDriverFlags);
    else setDriverFlags([]);
  }, [preferredDriverId]);
  useEffect(() => {
    if (stay.hotelVendorId) FlagsService.getFlagsForEntity('hotel', stay.hotelVendorId).then(setHotelFlags);
    else setHotelFlags([]);
  }, [stay.hotelVendorId]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (historyTerm.trim().length >= 2) DispatchService.searchHistory(historyTerm).then(setHistoryResults);
      else setHistoryResults([]);
    }, 250);
    return () => clearTimeout(t);
  }, [historyTerm]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (guestTerm.trim().length >= 2) DispatchService.searchGuests(guestTerm).then(setGuestResults);
      else setGuestResults([]);
    }, 250);
    return () => clearTimeout(t);
  }, [guestTerm]);

  async function loadQuotes(selectId?: string) {
    const list = await DispatchService.getQuotes();
    setQuotes(list);
    const pick = selectId ? list.find((q) => q.id === selectId) : selectedQuote ? list.find((q) => q.id === selectedQuote.id) : list[0];
    setSelectedQuote(pick || list[0] || null);
  }

  // ---- Live pricing ----
  const extraItemsTotal = sections.vehiclePricing ? extraItems.reduce((sum, x) => sum + (x.total || 0), 0) : 0;
  const addOnsAmount =
    (sections.stayFoodActivities
      ? (stay.required ? stay.amount || 0 : 0) + (food.required ? food.amount || 0 : 0) + activitiesTotal(activities)
      : 0) + extraItemsTotal;
  const livePricingInput: QuotePricingInput = {
    tariffType,
    vehicleCategory,
    basePackageKm,
    basePackageHours,
    basePackageAmount,
    estimatedKm,
    estimatedHours,
    estimatedDays: trip.days || 1,
    extraKmRate,
    extraHourRate,
    driverBataPerDay,
    driverNightBataPerNight,
    nightStayCount,
    tollParkingEstimate,
    permitEstimate,
    taxRatePercent,
    isTaxInclusive,
    addOnsAmount,
    minDailyAmount: minDailyAmount > 0 ? minDailyAmount : undefined,
  };
  const liveBreakdown = calculateQuoteBreakdown(livePricingInput);
  const liveTotal =
    customerType === 'long_term' ? longTerm.fixedAmount : customerType === 'hotel_contract' ? 0 : liveBreakdown.grandTotal;
  const canSave =
    customerName.trim().length > 0 &&
    (customerType === 'long_term'
      ? longTerm.fixedAmount > 0 && Boolean(longTerm.vehicleType)
      : customerType === 'hotel_contract'
      ? hotel.rateCard.some((r) => r.rate > 0 && r.vehicleType)
      : liveBreakdown.grandTotal > 0 && Boolean(trip.pickupPlace) && Boolean(trip.pickupDate));

  const selectedDriver = drivers.find((d) => d.id === preferredDriverId);
  const driverCheck = selectedDriver ? driverAssignability(selectedDriver) : null;

  const resetBuilder = () => {
    setServiceType('taxi');
    setCustomerType('individual');
    setSalesSource('direct');
    setAgentName('');
    setReferral({});
    setAgentContact({});
    setRegion('');
    setExtraItems([]);
    setMinDailyAmount(0);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setTrip(emptyTrip());
    setStay(emptyStay());
    setFood(emptyFood());
    setActivities([]);
    setTravellers([]);
    setCorporate(emptyCorporate());
    setHotel(emptyHotel());
    setLongTerm(emptyLongTerm());
    setSpecialRequirement('');
    setPreferredVehicleId('');
    setPreferredDriverId('');
    setEstimatedKm(0);
    setEstimatedHours(0);
    setNightStayCount(0);
    setTollParkingEstimate(0);
    setPermitEstimate(0);
    setHistoryTerm('');
    setError(null);
    setEnquiryId(undefined);
  };

  /** Prefill from a previous quote or booking — everything stays editable (§4.1a). */
  const prefillFrom = (m: HistoryMatch) => {
    const q = m.quote;
    setCustomerName(m.customerName);
    setCustomerPhone(m.customerPhone || '');
    if (q) {
      setCustomerType(BUILDER_TYPES.includes(q.customerType) ? q.customerType : 'individual');
      const st = inferServiceType(q);
      setServiceType(st === 'contract' ? 'taxi' : st);
      setSalesSource(q.salesSource || 'direct');
      setAgentName(q.agentName || '');
      setAgentContact(q.agentContact || {});
      setRegion(q.region || '');
      setExtraItems((q.extraItems || []).map((x) => ({ ...x })));
      setMinDailyAmount(q.pricingInput?.minDailyAmount || 0);
      setCustomerEmail(q.customerEmail || '');
      setSupplierId(q.supplierId);
      setVehicleCategory(q.vehicleCategory);
      setTariffType(q.tariffType);
      setTrip({
        ...emptyTrip(),
        ...(q.trip || {}),
        pickupPlace: q.trip?.pickupPlace || q.pickupLocation,
        dropPlace: q.trip?.dropPlace || q.dropLocation,
        pickupDate: todayIso(),
        dropDate: todayIso(),
      });
      setEstimatedKm(q.pricingInput?.estimatedKm || 0);
      setEstimatedHours(q.pricingInput?.estimatedHours || 0);
      setStay(q.stay ? { ...q.stay } : emptyStay());
      setFood(q.food ? { ...q.food } : emptyFood());
      setActivities((q.activities || []).map((a) => ({ ...a, date: todayIso() })));
      setTravellers(q.travellers || []);
      setCorporate(q.corporate ? { ...q.corporate } : emptyCorporate());
      setHotel(q.hotelContract ? { ...q.hotelContract } : emptyHotel());
      setLongTerm(q.longTerm ? { ...q.longTerm, startDate: todayIso() } : emptyLongTerm());
      setSpecialRequirement(q.specialRequirement || '');
    } else {
      setCustomerType(m.customerType && BUILDER_TYPES.includes(m.customerType) ? m.customerType : 'individual');
      setAgentName(m.agentName || '');
    }
    setHistoryTerm('');
    setHistoryResults([]);
  };

  const handleSaveQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const sup = suppliers.find((s) => s.id === supplierId) || activeSupplier || suppliers[0];
    try {
      const created = await DispatchService.createQuote({
        enquiryId,
        serviceType: sections.trip ? serviceType : 'contract',
        supplierId: sup?.id || '',
        supplierName: sup?.tradeName || '',
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        customerType,
        salesSource,
        agentName: salesSource === 'agent' || customerType === 'agent' ? agentName.trim() || undefined : undefined,
        referrerId: referral.referrerId,
        referrerName: referral.referrerName,
        referralTerms: referral.referrerId ? referral.referralTerms : undefined,
        agentContact:
          (salesSource === 'agent' || customerType === 'agent') && Object.values(agentContact).some((v) => v && String(v).trim())
            ? agentContact
            : undefined,
        region: region.trim() || undefined,
        extraItems: sections.vehiclePricing && extraItems.some((x) => x.name.trim() && x.total > 0) ? extraItems.filter((x) => x.name.trim() && x.total > 0) : undefined,
        pickupLocation: trip.pickupPlace,
        dropLocation: trip.dropPlace,
        startDate: trip.pickupDate,
        endDate: trip.dropDate,
        tariffType,
        vehicleCategory,
        pricingInput: livePricingInput,
        trip: sections.trip ? trip : undefined,
        stay: sections.stayFoodActivities ? stay : undefined,
        food: sections.stayFoodActivities ? food : undefined,
        activities: sections.stayFoodActivities ? activities : undefined,
        travellers: sections.travellers ? travellers.filter((t) => t.name.trim()) : undefined,
        corporate: sections.corporate ? { ...corporate, companyName: customerName.trim() } : undefined,
        hotelContract: sections.hotelContract ? { ...hotel, hotelName: customerName.trim(), email: customerEmail, phone: customerPhone } : undefined,
        longTerm: sections.longTerm ? { ...longTerm, companyOrPerson: customerName.trim() } : undefined,
        specialRequirement: specialRequirement.trim() || undefined,
        preferredVehicleId: preferredVehicleId || undefined,
        preferredDriverId: preferredDriverId || undefined,
      });
      await loadQuotes(created.id);
      setMode('list');
      resetBuilder();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleStatus = async (status: QuoteStatus) => {
    if (!selectedQuote) return;
    try {
      await DispatchService.updateQuoteStatus(selectedQuote.id, status);
      await loadQuotes(selectedQuote.id);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleAccept = async () => {
    if (!selectedQuote) return;
    if (selectedQuote.customerType === 'long_term' || selectedQuote.customerType === 'hotel_contract') {
      try {
        await DispatchService.acceptContractQuote(selectedQuote.id);
        await loadQuotes(selectedQuote.id);
      } catch (err: any) {
        alert(err.message);
      }
      return;
    }
    setAdvanceAmount('0');
    setShowConvertModal(true);
  };

  const handleConvertToBooking = async () => {
    if (!selectedQuote) return;
    try {
      const booking = await DispatchService.convertQuoteToBooking(selectedQuote.id, {
        advanceAmount: parseFloat(advanceAmount) || 0,
        paymentMode,
        paymentRef: paymentRef || undefined,
        specialInstructions: specialInstructions || undefined,
      });
      setShowConvertModal(false);
      await loadQuotes(selectedQuote.id);
      onNavigateToBooking?.(booking.id);
    } catch (err: any) {
      alert(`Booking conversion failed: ${err.message}`);
    }
  };

  const handleReject = async () => {
    if (!selectedQuote) return;
    try {
      await DispatchService.updateQuoteStatus(selectedQuote.id, 'rejected', {
        rejectionReason: rejectReason,
        competitorDetails,
        winBackNotes,
        markNotGoodCustomer: markNotGood,
      });
      setShowRejectModal(false);
      setRejectReason('');
      setCompetitorDetails('');
      setWinBackNotes('');
      setMarkNotGood(false);
      await loadQuotes(selectedQuote.id);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const generateWhatsAppText = (quote: Quote) => {
    const d = DispatchService.renderQuoteDocument(quote);
    const lines = d.lineItems.map((l) => `• ${l.description}: ₹${l.amount.toLocaleString('en-IN')}`).join('\n');
    const when = quote.trip ? `*Pickup:* ${quote.trip.pickupDate} ${quote.trip.pickupTime} at ${quote.trip.pickupPlace}\n*Drop:* ${quote.trip.dropDate} at ${quote.trip.dropPlace}\n` : '';
    return `*${quote.supplierName.toUpperCase()} — QUOTATION*\n*Quote No:* ${quote.quoteNumber}\n*Client:* ${quote.customerName}\n${when}\n${lines}\n${d.taxSummary.taxAmount > 0 ? `• GST (${d.taxSummary.taxRate}%): ₹${d.taxSummary.taxAmount.toLocaleString('en-IN')}\n` : ''}\n*TOTAL: ₹${d.taxSummary.grandTotal.toLocaleString('en-IN')}*\n\n_Valid until ${quote.validUntil}._`;
  };

  const handleCopyWhatsApp = () => {
    if (!selectedQuote) return;
    navigator.clipboard?.writeText(generateWhatsAppText(selectedQuote));
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 2500);
  };

  const [serviceFilter, setServiceFilter] = useState<'all' | ServiceType>('all');
  const filteredQuotes = useMemo(
    () => quotes.filter((q) => (statusFilter === 'all' || q.status === statusFilter) && (serviceFilter === 'all' || inferServiceType(q) === serviceFilter)),
    [quotes, statusFilter, serviceFilter]
  );
  const lostQuotes = useMemo(() => quotes.filter((q) => q.status === 'rejected'), [quotes]);
  const doc = selectedQuote ? DispatchService.renderQuoteDocument(selectedQuote) : null;

  const updateActivity = (i: number, patch: Partial<ActivityLine>) =>
    setActivities((prev) =>
      prev.map((a, idx) => {
        if (idx !== i) return a;
        const next = { ...a, ...patch };
        next.total = Math.max(0, next.people || 0) * Math.max(0, next.ratePerPerson || 0);
        return next;
      })
    );

  const nameLabel =
    customerType === 'corporate'
      ? 'Company name'
      : customerType === 'hotel_contract'
      ? 'Company (hotel) name'
      : customerType === 'long_term'
      ? 'Company / person'
      : customerType === 'agent'
      ? 'Guest name'
      : customerType === 'group'
      ? 'Group name / lead guest'
      : 'Guest / family name';

  const setExtra = (i: number, patch: Partial<QuoteExtraItem>) =>
    setExtraItems((prev) =>
      prev.map((x, idx) => {
        if (idx !== i) return x;
        const next = { ...x, ...patch };
        next.total = Math.max(0, next.qty || 0) * Math.max(0, next.rate || 0);
        return next;
      })
    );

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="bg-card border border-line p-5 rounded-xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-heading font-bold text-ink flex items-center gap-2">
            <FileText className="w-5 h-5 text-brand" />
            Quote Builder
          </h2>
          <p className="text-xs text-ink-soft mt-1">Fields change with the customer type. Flags on a vehicle, driver or hotel show here before you pick it.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMode(mode === 'lost' ? 'list' : 'lost')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-line text-xs font-semibold rounded-lg bg-paper text-ink hover:border-brand"
          >
            <TrendingDown className="w-4 h-4" /> Lost quotes ({lostQuotes.length})
          </button>
          {mode === 'create' ? (
            <button
              onClick={() => {
                setMode('list');
                resetBuilder();
              }}
              className="px-3 py-1.5 border border-line text-xs font-semibold rounded-lg bg-paper text-ink hover:border-brand"
            >
              Cancel
            </button>
          ) : (
            <button
              onClick={() => {
                resetBuilder();
                setMode('create');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-brand text-white text-xs font-semibold rounded-lg hover:bg-brand-dark shadow-xs"
            >
              <Plus className="w-4 h-4" /> New quote
            </button>
          )}
        </div>
      </div>

      {mode === 'create' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveQuote} className="lg:col-span-8 bg-card border border-line p-5 rounded-xl shadow-xs space-y-4 text-xs">
            {/* Customer type selector */}
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Customer type">
              {BUILDER_TYPES.map((t) => (
                <button
                  type="button"
                  key={t}
                  role="radio"
                  aria-checked={customerType === t}
                  onClick={() => {
                    setCustomerType(t);
                    if (t === 'agent') setSalesSource('agent');
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${customerType === t ? 'bg-brand text-white border-brand' : 'bg-white border-line text-ink hover:border-brand'}`}
                >
                  {CUSTOMER_TYPE_LABELS[t]}
                </button>
              ))}
            </div>

            {sections.trip && (
              <div className="p-3 rounded-xl border border-line bg-paper space-y-2">
                <span className={labelCls}>Service</span>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Service">
                  {(['taxi', 'day_trip', 'tour_package', 'other'] as ServiceType[]).map((t) => (
                    <button
                      type="button"
                      key={t}
                      role="radio"
                      aria-checked={serviceType === t}
                      onClick={() => setServiceType(t)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                        serviceType === t ? (t === 'tour_package' ? 'bg-violet-700 text-white border-violet-700' : 'bg-brand text-white border-brand') : 'bg-white border-line text-ink hover:border-brand'
                      }`}
                    >
                      {SERVICE_TYPE_LABELS[t]}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-ink-soft">
                  {isTourPackage
                    ? 'Tour package: stay, food, activities and guide are priced here. After saving, build the day-by-day itinerary from the quote.'
                    : baseSections.stayFoodActivities
                    ? 'Vehicle work only. Choose Tour package to add stay, food and activities.'
                    : 'Vehicle work for this customer type.'}
                </p>
              </div>
            )}

            {/* Prefill from previous history */}
            <div className="relative">
              <label className={labelCls}>
                <History className="inline w-3.5 h-3.5 mr-1" />
                Prefill from previous quotes, bookings and trips
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-ink-faint" />
                <input
                  value={historyTerm}
                  onChange={(e) => setHistoryTerm(e.target.value)}
                  placeholder="Search by guest name, phone number, company or agent"
                  className={`${inputCls} pl-8`}
                  aria-label="Search previous history"
                />
              </div>
              {historyResults.length > 0 && (
                <div className="absolute z-20 mt-1 w-full bg-white border border-line rounded-lg shadow-lg max-h-64 overflow-y-auto">
                  {historyResults.map((m) => (
                    <button
                      type="button"
                      key={`${m.kind}-${m.id}`}
                      onClick={() => prefillFrom(m)}
                      className="w-full text-left px-3 py-2 hover:bg-paper border-b border-line/60 last:border-0"
                    >
                      <div className="flex justify-between">
                        <span className="font-semibold text-ink">{m.customerName}</span>
                        <span className="font-mono text-[10px] text-ink-faint">
                          {m.number} · {m.date} · {m.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-[11px] text-ink-soft truncate">
                        {CUSTOMER_TYPE_LABELS[m.customerType] || m.customerType}
                        {m.agentName ? ` · agent ${m.agentName}` : ''}
                        {m.customerPhone ? ` · ${m.customerPhone}` : ''} · {m.summary}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Section title="Customer & source">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="md:col-span-1">
                  <label className={labelCls}>{nameLabel}</label>
                  <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Contact number</label>
                  <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className={`${inputCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>Email</label>
                  <input type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Sales source</label>
                  <select value={salesSource} onChange={(e) => setSalesSource(e.target.value as SalesSource)} className={inputCls}>
                    {(Object.keys(SALES_SOURCE_LABELS) as SalesSource[]).map((s) => (
                      <option key={s} value={s}>
                        {SALES_SOURCE_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
                {(salesSource === 'agent' || customerType === 'agent') && (
                  <div>
                    <label className={labelCls}>Agent / tour operator</label>
                    <input value={agentName} onChange={(e) => setAgentName(e.target.value)} className={inputCls} placeholder="Who brought the guest" />
                  </div>
                )}
                <ReferrerPicker value={referral} onChange={setReferral} />
                <div>
                  <label className={labelCls}>Region / location</label>
                  <input value={region} onChange={(e) => setRegion(e.target.value)} className={inputCls} placeholder="e.g. Munnar, Alleppey" />
                </div>
                {(salesSource === 'agent' || customerType === 'agent') && (
                  <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-4 gap-3 p-3 rounded-lg border border-dashed border-amber-300 bg-amber-50/50">
                    <p className="md:col-span-4 text-[11px] text-amber-900 font-semibold">
                      Agent contact — for the office only. Not printed on the quote sent to the customer.
                    </p>
                    {(
                      [
                        ['name', 'Contact person'],
                        ['position', 'Position'],
                        ['phone', 'Phone'],
                        ['email', 'Email'],
                      ] as [keyof AgentContact, string][]
                    ).map(([k, lbl]) => (
                      <div key={k}>
                        <label className={labelCls}>{lbl}</label>
                        <input
                          type={k === 'email' ? 'email' : 'text'}
                          value={agentContact[k] || ''}
                          onChange={(e) => setAgentContact({ ...agentContact, [k]: e.target.value })}
                          className={`${inputCls} ${k === 'phone' ? 'font-mono' : ''}`}
                        />
                      </div>
                    ))}
                  </div>
                )}
                <div>
                  <label className={labelCls}>Issuing company</label>
                  <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={inputCls}>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.tradeName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </Section>

            {sections.corporate && (
              <Section title="Corporate details" hint="Trips with the type of vehicle only — no stay, food or activities.">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className={labelCls}>Contact person</label>
                    <input value={corporate.contactPerson} onChange={(e) => setCorporate({ ...corporate, contactPerson: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Vehicle type required</label>
                    <input value={corporate.vehicleType} onChange={(e) => setCorporate({ ...corporate, vehicleType: e.target.value })} className={inputCls} placeholder="e.g. 7 seat AC car" />
                  </div>
                  <div>
                    <label className={labelCls}>Seats needed</label>
                    <input type="number" min={1} value={corporate.seatsNeeded ?? ''} onChange={(e) => setCorporate({ ...corporate, seatsNeeded: e.target.value ? Number(e.target.value) : undefined })} className={numCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Invoicing terms</label>
                    <select value={corporate.invoicingTerms} onChange={(e) => setCorporate({ ...corporate, invoicingTerms: e.target.value })} className={inputCls}>
                      <option>Per trip</option>
                      <option>Monthly (Format B itemised)</option>
                    </select>
                  </div>
                </div>
              </Section>
            )}

            {sections.trip && (
              <Section title="Trip details" hint="Pickup date, time and place are captured on every trip-based quote.">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className={labelCls}>Pickup date</label>
                    <input type="date" required value={trip.pickupDate} onChange={(e) => setTrip({ ...trip, pickupDate: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>Pickup time</label>
                    <input type="time" required value={trip.pickupTime} onChange={(e) => setTrip({ ...trip, pickupTime: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Pickup place</label>
                    <input required value={trip.pickupPlace} onChange={(e) => setTrip({ ...trip, pickupPlace: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Drop date</label>
                    <input type="date" value={trip.dropDate} onChange={(e) => setTrip({ ...trip, dropDate: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                  <div className="col-span-1 md:col-span-3">
                    <label className={labelCls}>Drop place</label>
                    <input value={trip.dropPlace} onChange={(e) => setTrip({ ...trip, dropPlace: e.target.value })} className={inputCls} />
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Places to visit</label>
                    <input value={trip.placesToVisit || ''} onChange={(e) => setTrip({ ...trip, placesToVisit: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>No. of days</label>
                    <input type="number" min={1} value={trip.days || 1} onChange={(e) => setTrip({ ...trip, days: Math.max(1, num(e.target.value)) })} className={numCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Group size</label>
                    <input type="number" min={1} value={trip.groupSize ?? ''} onChange={(e) => setTrip({ ...trip, groupSize: e.target.value ? Number(e.target.value) : undefined })} className={numCls} />
                  </div>
                </div>
                {sections.stayFoodActivities && (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                    <label className="flex items-center gap-2 font-semibold text-ink">
                      <input type="checkbox" checked={Boolean(trip.freshUpRequired)} onChange={(e) => setTrip({ ...trip, freshUpRequired: e.target.checked })} />
                      Fresh-up required
                    </label>
                    {trip.freshUpRequired && (
                      <input value={trip.freshUpNotes || ''} onChange={(e) => setTrip({ ...trip, freshUpNotes: e.target.value })} className={`${inputCls} md:col-span-3`} placeholder="Where / when" />
                    )}
                  </div>
                )}
              </Section>
            )}

            {sections.vehiclePricing && (
              <Section title="Vehicle & pricing">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className={labelCls}>Tariff model<InfoTip term="rateCard" /></label>
                    <select value={tariffType} onChange={(e) => setTariffType(e.target.value as TariffType)} className={inputCls}>
                      <option value="local_hourly">Local hourly</option>
                      <option value="outstation_daily">Outstation daily</option>
                      <option value="airport_transfer">Airport transfer</option>
                      <option value="fixed_package">Custom day package</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Vehicle category</label>
                    <select value={vehicleCategory} onChange={(e) => setVehicleCategory(e.target.value as VehicleCategory)} className={inputCls}>
                      <option value="sedan">Sedan</option>
                      <option value="suv">SUV / MUV</option>
                      <option value="tempo">Tempo Traveller</option>
                      <option value="luxury">Luxury</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Preferred vehicle</label>
                    <VehiclePicker vehicles={vehicles} value={preferredVehicleId} onChange={setPreferredVehicleId} emptyLabel="Decide at trip planning" className={inputCls} />
                    <div className="mt-1">
                      <EntityFlagBadge flags={vehicleFlags} />
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Preferred driver</label>
                    <select value={preferredDriverId} onChange={(e) => setPreferredDriverId(e.target.value)} className={inputCls}>
                      <option value="">— decide at trip planning —</option>
                      {drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                          {d.locationOfOperation ? ` · ${d.locationOfOperation}` : ''}
                        </option>
                      ))}
                    </select>
                    <div className="mt-1 flex flex-wrap gap-1 items-center">
                      <EntityFlagBadge flags={driverFlags} />
                      {driverCheck && !driverCheck.assignable && <span className="text-[10px] text-red-700 font-semibold">{driverCheck.reason}</span>}
                      {driverCheck?.needsCloserReview && <span className="text-[10px] text-amber-700 font-semibold">Police clearance under review</span>}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-3 p-3 bg-paper rounded-xl border border-line">
                  {[
                    ['Est. KM', estimatedKm, setEstimatedKm],
                    ['Est. hours', estimatedHours, setEstimatedHours],
                    ['Base price ₹', basePackageAmount, setBasePackageAmount],
                    ['Base KM', basePackageKm, setBasePackageKm],
                    ['Base hours', basePackageHours, setBasePackageHours],
                    ['Extra ₹/km', extraKmRate, setExtraKmRate],
                    ['Extra ₹/hr', extraHourRate, setExtraHourRate],
                    ['Bata ₹/day', driverBataPerDay, setDriverBataPerDay],
                    ['Night bata ₹', driverNightBataPerNight, setDriverNightBataPerNight],
                    ['Night stays', nightStayCount, setNightStayCount],
                    ['Permit est. ₹', permitEstimate, setPermitEstimate],
                    ['Toll & parking ₹', tollParkingEstimate, setTollParkingEstimate],
                    ['Daily minimum ₹', minDailyAmount, setMinDailyAmount],
                  ].map(([label, value, setter]) => (
                    <div key={label as string}>
                      <label className={labelCls}>{label as string}</label>
                      <input type="number" min={0} value={value as number} onChange={(e) => (setter as (n: number) => void)(num(e.target.value))} className={numCls} />
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2">
                    <span className="font-semibold text-ink">Tax</span>
                    <select value={taxRatePercent} onChange={(e) => setTaxRatePercent(Number(e.target.value))} className="px-2 py-1 border border-line rounded">
                      <option value={0}>Without GST</option>
                      <option value={5}>GST 5%</option>
                      <option value={12}>GST 12%</option>
                      <option value={18}>GST 18%</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 font-semibold text-ink">
                    <input type="checkbox" checked={isTaxInclusive} onChange={(e) => setIsTaxInclusive(e.target.checked)} /> Tax inclusive
                  </label>
                  {liveBreakdown.minimumTopUp ? (
                    <span className="text-amber-800 font-semibold">
                      Daily minimum applied: +₹{liveBreakdown.minimumTopUp.toLocaleString('en-IN')} (₹{minDailyAmount.toLocaleString('en-IN')} × {trip.days || 1} day(s))
                    </span>
                  ) : null}
                  {basePackageAmount === 0 && (
                    <a href="#settings" className="text-amber-800 underline">
                      No tariff configured for this model — add rates in Settings or type them above
                    </a>
                  )}
                </div>
              </Section>
            )}

            {sections.vehiclePricing && (
              <Section title="Tour guide & other items" hint="Guide, tickets, boat ride… priced per day, per person or per trip. Added to the quote total.">
                {extraItems.map((x, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-end">
                    <div className="col-span-4">
                      <label className={labelCls}>Item</label>
                      <input value={x.name} onChange={(e) => setExtra(i, { name: e.target.value })} className={inputCls} />
                    </div>
                    <div className="col-span-2">
                      <label className={labelCls}>Unit</label>
                      <select value={x.unit} onChange={(e) => setExtra(i, { unit: e.target.value })} className={inputCls}>
                        <option>per day</option>
                        <option>per person</option>
                        <option>per trip</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className={labelCls}>Qty</label>
                      <input type="number" min={0} value={x.qty} onChange={(e) => setExtra(i, { qty: num(e.target.value) })} className={numCls} />
                    </div>
                    <div className="col-span-2">
                      <label className={labelCls}>Rate ₹</label>
                      <input type="number" min={0} value={x.rate} onChange={(e) => setExtra(i, { rate: num(e.target.value) })} className={numCls} />
                    </div>
                    <div className="col-span-1 pb-2 text-right font-mono">₹{x.total.toLocaleString('en-IN')}</div>
                    <button type="button" onClick={() => setExtraItems(extraItems.filter((_, idx) => idx !== i))} className="col-span-1 pb-2 text-red-600" aria-label="Remove item">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <div className="flex flex-wrap gap-1.5">
                  {QUOTE_EXTRA_ITEM_PRESETS.map((p) => (
                    <button
                      type="button"
                      key={p.name}
                      onClick={() =>
                        setExtraItems([
                          ...extraItems,
                          { name: p.name, unit: p.unit, qty: p.unit === 'per day' ? trip.days || 1 : p.unit === 'per person' ? trip.groupSize || 1 : 1, rate: 0, total: 0 },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-line rounded-lg font-semibold hover:border-brand"
                    >
                      <Plus className="w-3.5 h-3.5" /> {p.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setExtraItems([...extraItems, { name: '', unit: 'per trip', qty: 1, rate: 0, total: 0 }])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-line rounded-lg font-semibold hover:border-brand"
                  >
                    <Plus className="w-3.5 h-3.5" /> Other item
                  </button>
                </div>
              </Section>
            )}

            {sections.stayFoodActivities && (
              <>
                <Section title="Stay">
                  <label className="flex items-center gap-2 font-semibold text-ink">
                    <input type="checkbox" checked={stay.required} onChange={(e) => setStay({ ...stay, required: e.target.checked })} /> Stay required
                  </label>
                  {stay.required && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <label className={labelCls}>Budget ₹</label>
                        <input type="number" min={0} value={stay.budget ?? ''} onChange={(e) => setStay({ ...stay, budget: e.target.value ? Number(e.target.value) : undefined })} className={numCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Type of property</label>
                        <select value={stay.propertyType || ''} onChange={(e) => setStay({ ...stay, propertyType: e.target.value })} className={inputCls}>
                          <option value="">—</option>
                          <option>Standard</option>
                          <option>Resort</option>
                          <option>Homestay</option>
                          <option>Villa</option>
                          <option>Houseboat</option>
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>No. of rooms</label>
                        <input type="number" min={0} value={stay.rooms ?? ''} onChange={(e) => setStay({ ...stay, rooms: e.target.value ? Number(e.target.value) : undefined })} className={numCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Types of rooms</label>
                        <input value={stay.roomTypes || ''} onChange={(e) => setStay({ ...stay, roomTypes: e.target.value })} className={inputCls} placeholder="e.g. 2 double, 1 triple" />
                      </div>
                      <div className="col-span-2">
                        <label className={labelCls}>Hotel / stay partner</label>
                        <select
                          value={stay.hotelVendorId || ''}
                          onChange={(e) => {
                            const v = hotelVendors.find((x) => x.id === e.target.value);
                            setStay({ ...stay, hotelVendorId: e.target.value || undefined, hotelName: v?.name });
                          }}
                          className={inputCls}
                        >
                          <option value="">— not decided —</option>
                          {hotelVendors.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                        <div className="mt-1">
                          <EntityFlagBadge flags={hotelFlags} />
                        </div>
                      </div>
                      <div>
                        <label className={labelCls}>Special requirement</label>
                        <input value={stay.specialRequirement || ''} onChange={(e) => setStay({ ...stay, specialRequirement: e.target.value })} className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Stay amount ₹</label>
                        <input type="number" min={0} value={stay.amount} onChange={(e) => setStay({ ...stay, amount: num(e.target.value) })} className={numCls} />
                      </div>
                    </div>
                  )}
                </Section>

                <Section title="Food & beverages">
                  <label className="flex items-center gap-2 font-semibold text-ink">
                    <input type="checkbox" checked={food.required} onChange={(e) => setFood({ ...food, required: e.target.checked })} /> Food required
                  </label>
                  {food.required && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <label className={labelCls}>Meals included</label>
                        <input value={food.mealsIncluded || ''} onChange={(e) => setFood({ ...food, mealsIncluded: e.target.value })} className={inputCls} placeholder="Breakfast, dinner…" />
                      </div>
                      <div>
                        <label className={labelCls}>Catering</label>
                        <input value={food.catering || ''} onChange={(e) => setFood({ ...food, catering: e.target.value })} className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Preferred restaurant</label>
                        <input value={food.preferredRestaurant || ''} onChange={(e) => setFood({ ...food, preferredRestaurant: e.target.value })} className={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Food amount ₹</label>
                        <input type="number" min={0} value={food.amount} onChange={(e) => setFood({ ...food, amount: num(e.target.value) })} className={numCls} />
                      </div>
                    </div>
                  )}
                </Section>

                <Section title="Activities" hint="Picked from the Activity Master; add a new activity any time.">
                  {activities.map((a, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-4">
                        <label className={labelCls}>Activity</label>
                        <select
                          value={a.activityId || ''}
                          onChange={(e) => {
                            const m = activityMaster.find((x) => x.id === e.target.value);
                            updateActivity(i, { activityId: m?.id, name: m?.name || '', ratePerPerson: a.ratePerPerson || Number(m?.defaultRatePerPerson || 0) });
                          }}
                          className={inputCls}
                        >
                          <option value="">— pick —</option>
                          {activityMaster.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-3">
                        <label className={labelCls}>Date</label>
                        <input type="date" value={a.date} onChange={(e) => updateActivity(i, { date: e.target.value })} className={`${inputCls} font-mono`} />
                      </div>
                      <div className="col-span-1">
                        <label className={labelCls}>People</label>
                        <input type="number" min={1} value={a.people} onChange={(e) => updateActivity(i, { people: num(e.target.value) })} className={numCls} />
                      </div>
                      <div className="col-span-2">
                        <label className={labelCls}>Rate / person ₹</label>
                        <input type="number" min={0} value={a.ratePerPerson} onChange={(e) => updateActivity(i, { ratePerPerson: num(e.target.value) })} className={numCls} />
                      </div>
                      <div className="col-span-1 font-mono font-semibold text-right pb-2">₹{a.total.toLocaleString('en-IN')}</div>
                      <button type="button" onClick={() => setActivities(activities.filter((_, idx) => idx !== i))} className="col-span-1 pb-2 text-red-600" aria-label="Remove activity">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActivities([...activities, { name: '', date: trip.pickupDate, people: trip.groupSize || 1, ratePerPerson: 0, total: 0 }])}
                      className="inline-flex items-center gap-1 px-2.5 py-1 border border-line rounded-lg font-semibold hover:border-brand"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add activity
                    </button>
                    <input value={newActivityName} onChange={(e) => setNewActivityName(e.target.value)} placeholder="New activity for the master" className="px-2.5 py-1 border border-line rounded-lg" />
                    <button
                      type="button"
                      disabled={!newActivityName.trim()}
                      onClick={async () => {
                        await DispatchService.addActivity(newActivityName);
                        setActivityMaster(await DispatchService.getActivities());
                        setNewActivityName('');
                      }}
                      className="px-2.5 py-1 border border-line rounded-lg font-semibold disabled:opacity-50"
                    >
                      Save to master
                    </button>
                  </div>
                </Section>
              </>
            )}

            {sections.hotelContract && (
              <Section title="Hotel contract" hint="Pickup/drop dates, itinerary and group size don't apply to a hotel contract.">
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Contact person</label>
                    <input value={hotel.contactPerson} onChange={(e) => setHotel({ ...hotel, contactPerson: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Position</label>
                    <input value={hotel.position || ''} onChange={(e) => setHotel({ ...hotel, position: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Payment schedule</label>
                    <select value={hotel.paymentSchedule} onChange={(e) => setHotel({ ...hotel, paymentSchedule: e.target.value as HotelContractDetails['paymentSchedule'] })} className={inputCls}>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-2">
                  <span className={labelCls}>Vehicle / rate card</span>
                  {hotel.rateCard.map((r, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2 items-center">
                      <input value={r.vehicleType} onChange={(e) => setHotel({ ...hotel, rateCard: hotel.rateCard.map((x, idx) => (idx === i ? { ...x, vehicleType: e.target.value } : x)) })} placeholder="Vehicle type" aria-label={`Rate ${i + 1} vehicle type`} className={`${inputCls} col-span-5`} />
                      <input type="number" min={0} value={r.rate} onChange={(e) => setHotel({ ...hotel, rateCard: hotel.rateCard.map((x, idx) => (idx === i ? { ...x, rate: num(e.target.value) } : x)) })} placeholder="Rate ₹" aria-label={`Rate ${i + 1} amount`} className={`${numCls} col-span-3`} />
                      <select value={r.unit} onChange={(e) => setHotel({ ...hotel, rateCard: hotel.rateCard.map((x, idx) => (idx === i ? { ...x, unit: e.target.value } : x)) })} aria-label={`Rate ${i + 1} unit`} className={`${inputCls} col-span-3`}>
                        <option>per trip</option>
                        <option>per day</option>
                        <option>per km</option>
                        <option>airport transfer</option>
                      </select>
                      <button type="button" onClick={() => setHotel({ ...hotel, rateCard: hotel.rateCard.filter((_, idx) => idx !== i) })} className="col-span-1 text-red-600" aria-label="Remove rate">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setHotel({ ...hotel, rateCard: [...hotel.rateCard, { vehicleType: '', rate: 0, unit: 'per trip' }] })} className="inline-flex items-center gap-1 px-2.5 py-1 border border-line rounded-lg font-semibold">
                    <Plus className="w-3.5 h-3.5" /> Add rate
                  </button>
                </div>
              </Section>
            )}

            {sections.longTerm && (
              <Section title="Long-term vehicle contract (recurring)" hint="On acceptance the contract and rate card are created; the Daily Trip Ledger and recurring invoices run from it.">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className={labelCls}>Vehicle type needed</label>
                    <input value={longTerm.vehicleType} onChange={(e) => setLongTerm({ ...longTerm, vehicleType: e.target.value })} className={inputCls} placeholder="e.g. 7 seat AC car" />
                  </div>
                  <div>
                    <label className={labelCls}>Driver facilities</label>
                    <input value={longTerm.driverFacilities || ''} onChange={(e) => setLongTerm({ ...longTerm, driverFacilities: e.target.value })} className={inputCls} placeholder="Stay, food…" />
                  </div>
                  <div>
                    <label className={labelCls}>Start date</label>
                    <input type="date" value={longTerm.startDate} onChange={(e) => setLongTerm({ ...longTerm, startDate: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>End date</label>
                    <input type="date" disabled={longTerm.openEnded} value={longTerm.endDate || ''} onChange={(e) => setLongTerm({ ...longTerm, endDate: e.target.value })} className={`${inputCls} font-mono disabled:bg-gray-100`} />
                    <label className="flex items-center gap-1.5 mt-1 text-[11px]">
                      <input type="checkbox" checked={longTerm.openEnded} onChange={(e) => setLongTerm({ ...longTerm, openEnded: e.target.checked, endDate: e.target.checked ? '' : longTerm.endDate })} /> Open-ended
                    </label>
                  </div>
                  <div>
                    <label className={labelCls}>Cycle</label>
                    <select value={longTerm.recurrence} onChange={(e) => setLongTerm({ ...longTerm, recurrence: e.target.value as LongTermContractDetails['recurrence'] })} className={inputCls}>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Billing style</label>
                    <select value={longTerm.billingStyle} onChange={(e) => setLongTerm({ ...longTerm, billingStyle: e.target.value as 'format_a' | 'format_b' })} className={inputCls}>
                      <option value="format_a">Fixed monthly (Format A)</option>
                      <option value="format_b">Usage-based itemised (Format B)</option>
                    </select>
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>Payment terms</label>
                    <input value={longTerm.paymentTerms || ''} onChange={(e) => setLongTerm({ ...longTerm, paymentTerms: e.target.value })} className={inputCls} placeholder="e.g. 30 days from invoice" />
                  </div>
                </div>
                <div className="grid grid-cols-3 md:grid-cols-6 gap-3 p-3 bg-paper rounded-xl border border-line">
                  {(
                    [
                      ['Rate per cycle ₹', 'fixedAmount'],
                      ['Min / KM limit', 'minKm'],
                      ['Extra ₹/km', 'extraKmRate'],
                      ['Duty hrs/day', 'dutyHoursPerDay'],
                      ['Extra ₹/hr', 'extraHourRate'],
                      ['OT ₹', 'otRate'],
                      ['Night bata ₹', 'nightBata'],
                      ['Outstation bata ₹', 'outstationBata'],
                    ] as Array<[string, keyof LongTermContractDetails]>
                  ).map(([label, key]) => (
                    <div key={key}>
                      <label className={labelCls}>{label}</label>
                      <input type="number" min={0} value={Number(longTerm[key] || 0)} onChange={(e) => setLongTerm({ ...longTerm, [key]: num(e.target.value) })} className={numCls} />
                    </div>
                  ))}
                  <div className="col-span-3 md:col-span-4">
                    <label className={labelCls}>Other allowances</label>
                    <input value={longTerm.otherAllowances || ''} onChange={(e) => setLongTerm({ ...longTerm, otherAllowances: e.target.value })} className={inputCls} />
                  </div>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
                  <label className="flex items-center gap-1.5 font-semibold text-ink">
                    <input type="checkbox" checked={longTerm.airportTaxAtActuals} onChange={(e) => setLongTerm({ ...longTerm, airportTaxAtActuals: e.target.checked })} /> Airport tax at actuals
                  </label>
                  <label className="flex items-center gap-1.5 font-semibold text-ink">
                    <input type="checkbox" checked={longTerm.tollPermitAtActuals} onChange={(e) => setLongTerm({ ...longTerm, tollPermitAtActuals: e.target.checked })} /> Toll / permit at actuals
                  </label>
                  <div>
                    <label className={labelCls}>Agreement no.</label>
                    <input value={longTerm.agreementNo || ''} onChange={(e) => setLongTerm({ ...longTerm, agreementNo: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>Agreement date</label>
                    <input type="date" value={longTerm.agreementDate || ''} onChange={(e) => setLongTerm({ ...longTerm, agreementDate: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>Valid up to</label>
                    <input type="date" value={longTerm.validUpTo || ''} onChange={(e) => setLongTerm({ ...longTerm, validUpTo: e.target.value })} className={`${inputCls} font-mono`} />
                  </div>
                </div>
              </Section>
            )}

            {sections.travellers && (
              <Section title="Travellers (optional)" hint="Fetch existing guests by name or phone, or add new ones. Can be completed later.">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-ink-faint" />
                  <input value={guestTerm} onChange={(e) => setGuestTerm(e.target.value)} placeholder="Search guests by name or phone" className={`${inputCls} pl-8`} aria-label="Search guests" />
                  {guestResults.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full bg-white border border-line rounded-lg shadow-lg max-h-48 overflow-y-auto">
                      {guestResults.map((g) => (
                        <button
                          type="button"
                          key={g.id}
                          onClick={() => {
                            if (!travellers.some((t) => t.guestId === g.id)) setTravellers([...travellers, { guestId: g.id, name: g.name, phone: g.phone || undefined }]);
                            setGuestTerm('');
                            setGuestResults([]);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-paper"
                        >
                          {g.name} <span className="font-mono text-ink-faint">{g.phone}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex gap-2 items-end">
                  <input value={newTraveller.name} onChange={(e) => setNewTraveller({ ...newTraveller, name: e.target.value })} placeholder="Name" className={inputCls} aria-label="Traveller name" />
                  <input value={newTraveller.phone || ''} onChange={(e) => setNewTraveller({ ...newTraveller, phone: e.target.value })} placeholder="WhatsApp / phone number" className={`${inputCls} font-mono`} aria-label="Traveller phone" />
                  <button
                    type="button"
                    disabled={!newTraveller.name.trim()}
                    onClick={() => {
                      setTravellers([...travellers, { name: newTraveller.name.trim(), phone: newTraveller.phone?.trim() || undefined }]);
                      setNewTraveller({ name: '', phone: '' });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 border border-line rounded-lg font-semibold whitespace-nowrap disabled:opacity-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
                {travellers.length > 0 && (
                  <ul className="divide-y divide-line border border-line rounded-lg">
                    {travellers.map((t, i) => (
                      <li key={i} className="flex justify-between items-center px-3 py-1.5">
                        <span>
                          {t.name} <span className="font-mono text-ink-faint">{t.phone}</span>
                          {t.guestId && <span className="ml-1 text-[10px] text-emerald-700">existing guest</span>}
                        </span>
                        <button type="button" onClick={() => setTravellers(travellers.filter((_, idx) => idx !== i))} className="text-red-600" aria-label={`Remove ${t.name}`}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            )}

            <div>
              <label className={labelCls}>Any other special requirement (guide, call driver, package…)</label>
              <textarea rows={2} value={specialRequirement} onChange={(e) => setSpecialRequirement(e.target.value)} className={inputCls} />
            </div>

            {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">{error}</div>}

            <div className="flex justify-between items-center pt-3 border-t border-line">
              <span className="text-[11px] text-ink-soft">
                {!canSave &&
                  (customerType === 'long_term'
                    ? 'Enter the vehicle type and the rate per cycle.'
                    : customerType === 'hotel_contract'
                    ? 'Add at least one vehicle rate.'
                    : 'Enter the pickup date/place and rates — a ₹0 quote cannot be sent.')}
              </span>
              <button type="submit" disabled={!canSave} className="px-5 py-2.5 bg-brand disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold rounded-lg hover:bg-brand-dark shadow-xs">
                Save &amp; send quotation
              </button>
            </div>
          </form>

          {/* Live summary */}
          <div className="lg:col-span-4 bg-card border border-line p-5 rounded-xl shadow-xs space-y-3 h-fit lg:sticky lg:top-4 text-xs">
            <h4 className="font-heading font-bold text-xs uppercase tracking-wider text-ink-soft flex justify-between">
              <span>Live summary</span>
              <span className="text-emerald-700 font-mono">{customerType === 'hotel_contract' ? 'Rate card' : `₹${liveTotal.toLocaleString('en-IN')}`}</span>
            </h4>
            <div className="text-ink">
              <div className="font-bold">{customerName || '—'}</div>
              <div className="text-ink-soft">
                {CUSTOMER_TYPE_LABELS[customerType]} · {SALES_SOURCE_LABELS[salesSource]}
                {agentName ? ` (${agentName})` : ''}
              </div>
              {sections.trip && (
                <div className="text-ink-soft mt-1">
                  {trip.pickupDate} {trip.pickupTime} · {trip.pickupPlace || '…'} → {trip.dropPlace || '…'}
                </div>
              )}
            </div>
            {sections.vehiclePricing && (
              <table className="w-full">
                <tbody className="divide-y divide-line">
                  <tr>
                    <td className="py-1">Vehicle (base + extras + bata{liveBreakdown.minimumTopUp ? ', daily minimum' : ''})</td>
                    <td className="py-1 text-right font-mono">₹{(liveBreakdown.subtotal - addOnsAmount).toLocaleString('en-IN')}</td>
                  </tr>
                  {addOnsAmount > 0 && (
                    <tr>
                      <td className="py-1">{extraItemsTotal > 0 ? 'Stay, food, activities, guide & other items' : 'Stay, food & activities'}</td>
                      <td className="py-1 text-right font-mono">₹{addOnsAmount.toLocaleString('en-IN')}</td>
                    </tr>
                  )}
                  {liveBreakdown.taxAmount > 0 && (
                    <tr>
                      <td className="py-1">GST {taxRatePercent}%</td>
                      <td className="py-1 text-right font-mono">₹{liveBreakdown.taxAmount.toLocaleString('en-IN')}</td>
                    </tr>
                  )}
                  <tr className="font-bold">
                    <td className="py-1.5">Estimated total</td>
                    <td className="py-1.5 text-right font-mono text-emerald-800">₹{liveBreakdown.grandTotal.toLocaleString('en-IN')}</td>
                  </tr>
                </tbody>
              </table>
            )}
            {customerType === 'long_term' && (
              <p className="text-ink-soft">
                ₹{longTerm.fixedAmount.toLocaleString('en-IN')} per {longTerm.recurrence === 'monthly' ? 'month' : longTerm.recurrence === 'weekly' ? 'week' : 'day'} · {longTerm.minKm} km · {longTerm.dutyHoursPerDay} h/day ·{' '}
                {longTerm.billingStyle === 'format_a' ? 'Format A' : 'Format B'}
              </p>
            )}
            {travellers.length > 0 && <p className="text-ink-soft">{travellers.length} traveller(s)</p>}
          </div>
        </div>
      )}

      {mode === 'lost' && (
        <div className="bg-card border border-line rounded-xl p-5 shadow-xs space-y-3">
          <h3 className="font-heading font-bold text-sm text-ink">Lost quotes — how do we win them back?</h3>
          {lostQuotes.length === 0 ? (
            <p className="text-xs text-ink-soft">No rejected quotes yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="text-ink-soft uppercase text-[10px]">
                <tr>
                  <th className="text-left py-2">Quote</th>
                  <th className="text-left py-2">Customer</th>
                  <th className="text-left py-2">Source</th>
                  <th className="text-left py-2">Reason</th>
                  <th className="text-left py-2">Competition</th>
                  <th className="text-left py-2">Win-back plan</th>
                  <th className="text-right py-2">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {lostQuotes.map((q) => (
                  <tr key={q.id}>
                    <td className="py-2 font-mono">{q.quoteNumber}</td>
                    <td className="py-2">{q.customerName}</td>
                    <td className="py-2">
                      {SALES_SOURCE_LABELS[q.salesSource || 'direct']}
                      {q.agentName ? ` · ${q.agentName}` : ''}
                    </td>
                    <td className="py-2">{q.rejectionReason}</td>
                    <td className="py-2">{q.competitorDetails || '—'}</td>
                    <td className="py-2">{q.winBackNotes || '—'}</td>
                    <td className="py-2 text-right font-mono">₹{(q.breakdown?.grandTotal || 0).toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {mode === 'list' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-card border border-line rounded-xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-soft">Quotations ({filteredQuotes.length})</h3>
              <span className="flex gap-1">
              <select value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value as any)} className="text-xs border border-line rounded px-1.5 py-1" aria-label="Filter by service">
                <option value="all">All services</option>
                {(Object.keys(SERVICE_TYPE_LABELS) as ServiceType[]).map((t) => (
                  <option key={t} value={t}>
                    {SERVICE_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} className="text-xs border border-line rounded px-1.5 py-1" aria-label="Filter by status">
                <option value="all">All</option>
                {(Object.keys(STATUS_LABELS) as QuoteStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
              </span>
            </div>
            {filteredQuotes.length === 0 && <p className="text-xs text-ink-soft">No quotations yet. Start with “New quote”.</p>}
            <div className="space-y-2 max-h-[640px] overflow-y-auto">
              {filteredQuotes.map((q) => (
                <button
                  type="button"
                  key={q.id}
                  onClick={() => setSelectedQuote(q)}
                  className={`w-full text-left p-3 rounded-lg border text-xs ${selectedQuote?.id === q.id ? 'bg-paper border-brand' : 'border-line hover:border-brand/40 bg-white'}`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-mono font-bold text-brand">{q.quoteNumber}</span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${STATUS_STYLES[q.status]}`}>{STATUS_LABELS[q.status]}</span>
                  </div>
                  <div className="font-semibold text-ink flex items-center gap-1.5">
                    {q.customerName}
                    <ServiceBadge type={inferServiceType(q)} />
                  </div>
                  <div className="text-[11px] text-ink-soft truncate">
                    {CUSTOMER_TYPE_LABELS[q.customerType] || q.customerType}
                    {q.trip ? ` · ${q.trip.pickupDate} ${q.trip.pickupTime}` : ''}
                  </div>
                  <div className="mt-1 text-right font-mono font-bold text-ink">
                    {q.customerType === 'hotel_contract' ? 'Rate card' : `₹${(q.breakdown?.grandTotal || 0).toLocaleString('en-IN')}`}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-8">
            {selectedQuote && doc ? (
              <div className="bg-card border border-line rounded-xl p-6 shadow-xs space-y-5">
                {inferServiceType(selectedQuote) === 'tour_package' && (
                  <p className="text-[11px] font-semibold text-violet-800 bg-violet-50 border border-violet-200 rounded-lg px-3 py-2">
                    Tour package: build or open the day-by-day itinerary below and send it with this quote.
                  </p>
                )}
                <QuoteItinerariesBox quoteId={selectedQuote.id} />
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-line">
                  <div className="flex items-center gap-2">
                    <button onClick={handleCopyWhatsApp} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700">
                      <Share2 className="w-3.5 h-3.5" /> {copiedNotification ? 'Copied' : 'Copy for WhatsApp'}
                    </button>
                    <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-line rounded-lg text-xs font-semibold text-ink bg-paper hover:border-brand">
                      <Printer className="w-3.5 h-3.5" /> Print / PDF
                    </button>
                  </div>
                  {['sent', 'viewed', 'expired'].includes(selectedQuote.status) ? (
                    <div className="flex items-center gap-2">
                      {selectedQuote.status === 'sent' && (
                        <button onClick={() => handleStatus('viewed')} className="inline-flex items-center gap-1 px-3 py-1.5 border border-line rounded-lg text-xs font-semibold">
                          <Eye className="w-3.5 h-3.5" /> Mark viewed
                        </button>
                      )}
                      <button onClick={() => setShowRejectModal(true)} className="inline-flex items-center gap-1 px-3 py-1.5 border border-red-200 text-red-700 rounded-lg text-xs font-semibold hover:bg-red-50">
                        <XCircle className="w-3.5 h-3.5" /> Rejected
                      </button>
                      <button onClick={handleAccept} className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-brand text-white rounded-lg text-xs font-semibold hover:bg-brand-dark">
                        {selectedQuote.customerType === 'long_term' || selectedQuote.customerType === 'hotel_contract' ? 'Accept → create contract' : 'Accept → confirm booking'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-lg ${STATUS_STYLES[selectedQuote.status]}`}>
                      <CheckCircle2 className="w-4 h-4" />
                      {STATUS_LABELS[selectedQuote.status]}
                      {selectedQuote.status === 'rejected' && selectedQuote.rejectionReason ? ` — ${selectedQuote.rejectionReason}` : ''}
                    </span>
                  )}
                </div>

                {(selectedQuote.agentName || selectedQuote.agentContact) && (
                  <div className="print:hidden text-xs bg-amber-50 border border-amber-200 rounded-lg p-3">
                    <span className="font-semibold text-amber-900">Agent (office only, not on the quote): </span>
                    {[selectedQuote.agentName, selectedQuote.agentContact?.name, selectedQuote.agentContact?.position, selectedQuote.agentContact?.phone, selectedQuote.agentContact?.email]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
                {/* Customer-facing document — never shows flags or internal notes */}
                <div className="bg-white border border-gray-300 rounded-xl p-8 text-xs space-y-5">
                  <div className="flex justify-between items-start border-b pb-4">
                    <div>
                      <h3 className="text-xl font-bold font-heading text-gray-900">{doc.header.supplierName}</h3>
                      <p className="text-gray-500 text-xs">Quotation</p>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-mono font-bold text-gray-900">{doc.header.quoteNumber}</div>
                      <div className="text-gray-500 text-[11px]">Date: {doc.header.date}</div>
                      <div className="text-gray-500 text-[11px]">Valid until: {doc.header.validUntil}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-6 bg-gray-50 p-4 rounded-lg">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Customer</span>
                      <div className="font-bold text-gray-900 text-sm mt-0.5">{doc.customer.name}</div>
                      {doc.customer.phone && <div className="text-gray-600">Phone: {doc.customer.phone}</div>}
                      {doc.customer.email && <div className="text-gray-600">Email: {doc.customer.email}</div>}
                    </div>
                    {selectedQuote.trip && (
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Trip</span>
                        <div className="font-semibold text-gray-800 mt-0.5">
                          Pickup {doc.trip.startDate} {doc.trip.pickupTime} — {doc.trip.pickupLocation}
                        </div>
                        <div className="text-gray-600">
                          Drop {doc.trip.endDate} — {doc.trip.dropLocation}
                        </div>
                        {doc.trip.placesToVisit && <div className="text-gray-600">Visiting: {doc.trip.placesToVisit}</div>}
                        {doc.trip.groupSize ? <div className="text-gray-600">Group of {doc.trip.groupSize}</div> : null}
                      </div>
                    )}
                  </div>
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-100 text-gray-600 font-semibold uppercase text-[10px]">
                      <tr>
                        <th className="px-4 py-2 text-left">Description</th>
                        <th className="px-4 py-2 text-right">Amount (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {doc.lineItems.map((item, idx) => (
                        <tr key={idx}>
                          <td className="px-4 py-2.5 text-gray-800">{item.description}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-gray-900">₹{item.amount.toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                    {selectedQuote.customerType !== 'hotel_contract' && (
                      <tfoot className="border-t-2 border-gray-300">
                        {doc.taxSummary.taxAmount > 0 && (
                          <tr>
                            <td className="px-4 py-1.5 text-gray-600">GST ({doc.taxSummary.taxRate}%)</td>
                            <td className="px-4 py-1.5 text-right font-mono">₹{doc.taxSummary.taxAmount.toLocaleString('en-IN')}</td>
                          </tr>
                        )}
                        <tr className="text-sm font-bold text-gray-900 bg-gray-50">
                          <td className="px-4 py-2.5">{selectedQuote.customerType === 'long_term' ? `Per ${selectedQuote.longTerm?.recurrence === 'monthly' ? 'month' : selectedQuote.longTerm?.recurrence === 'weekly' ? 'week' : 'day'}` : 'Total'}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-emerald-800">₹{doc.taxSummary.grandTotal.toLocaleString('en-IN')}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                  {doc.travellers.length > 0 && (
                    <div>
                      <div className="font-bold text-gray-700">Travellers</div>
                      <div className="text-gray-600">{doc.travellers.map((t) => t.name).join(', ')}</div>
                    </div>
                  )}
                  <div className="pt-3 border-t text-[11px] text-gray-500">
                    <div className="font-bold text-gray-700">Terms</div>
                    <ul className="list-disc pl-5">
                      {doc.terms.map((t, idx) => (
                        <li key={idx}>{t}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-ink-soft">Select a quote to view.</div>
            )}
          </div>
        </div>
      )}

      {showConvertModal && selectedQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-line max-w-md w-full p-6 space-y-4 text-xs">
            <h3 className="text-base font-bold text-ink flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" /> Guest confirmed — create booking
            </h3>
            <div>
              <label className={labelCls}>Advance received (₹)</label>
              <input type="number" min={0} value={advanceAmount} onChange={(e) => setAdvanceAmount(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Payment mode</label>
                <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value as any)} className={inputCls}>
                  <option value="bank">Bank transfer</option>
                  <option value="upi">UPI</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Reference / UTR</label>
                <input value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} className={`${inputCls} font-mono`} />
              </div>
            </div>
            <div>
              <label className={labelCls}>Instructions for driver / vehicle</label>
              <textarea rows={2} value={specialInstructions} onChange={(e) => setSpecialInstructions(e.target.value)} className={inputCls} />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <button type="button" onClick={() => setShowConvertModal(false)} className="px-4 py-2 border border-line rounded-lg">
                Cancel
              </button>
              <button type="button" onClick={handleConvertToBooking} className="px-4 py-2 bg-emerald-700 text-white rounded-lg font-semibold hover:bg-emerald-800">
                Confirm booking
              </button>
            </div>
          </div>
        </div>
      )}

      {showRejectModal && selectedQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-line max-w-md w-full p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold text-ink flex items-center gap-2">
              <XCircle className="w-5 h-5 text-red-600" /> Quote rejected
            </h3>
            <div>
              <label className={labelCls}>Reason *</label>
              <input value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} className={inputCls} placeholder="Price, dates, went elsewhere…" />
            </div>
            <div>
              <label className={labelCls}>Competition details</label>
              <input value={competitorDetails} onChange={(e) => setCompetitorDetails(e.target.value)} className={inputCls} placeholder="Who won it, at what price" />
            </div>
            <div>
              <label className={labelCls}>How do we win them back?</label>
              <textarea rows={2} value={winBackNotes} onChange={(e) => setWinBackNotes(e.target.value)} className={inputCls} />
            </div>
            <label className="flex items-center gap-2 font-semibold text-ink">
              <input type="checkbox" checked={markNotGood} onChange={(e) => setMarkNotGood(e.target.checked)} /> Mark as not a good customer
            </label>
            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <button type="button" onClick={() => setShowRejectModal(false)} className="px-4 py-2 border border-line rounded-lg">
                Cancel
              </button>
              <button type="button" disabled={!rejectReason.trim()} onClick={handleReject} className="px-4 py-2 bg-red-700 text-white rounded-lg font-semibold disabled:opacity-50">
                Save rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
