import { describe, it, expect, vi } from 'vitest';
vi.mock('../lib/supabase', async (orig) => ({ ...(await orig<any>()), isSupabaseConfigured: false }));
import { calculateQuoteBreakdown } from '../engine/dispatch/quoteCalculator';
import { DispatchService } from '../services/dispatchService';
import { QuotePricingInput, quoteSectionsFor, CUSTOMER_TYPE_LABELS } from '../engine/dispatch/types';
import {
  driverTripPay,
  findCustomerDuplicates,
  findVehicleDuplicate,
  findDriverDuplicate,
  FUEL_LABELS,
  Customer,
  Vehicle,
  Driver,
} from '../services/mastersService';
import { calculateDriverSalary } from '../engine/payroll';
import { isChunkLoadError } from '../lib/chunkReload';

const base: QuotePricingInput = {
  tariffType: 'outstation_daily',
  vehicleCategory: 'suv',
  basePackageKm: 100,
  basePackageHours: 10,
  basePackageAmount: 2000,
  estimatedKm: 300,
  estimatedHours: 30,
  estimatedDays: 3,
  extraKmRate: 15,
  extraHourRate: 150,
  driverBataPerDay: 0,
  driverNightBataPerNight: 0,
  nightStayCount: 0,
  tollParkingEstimate: 0,
  permitEstimate: 0,
  taxRatePercent: 0,
};

describe('v1.6.0 client feedback', () => {
  it('daily minimum tops the vehicle charge up to minimum × days, and only when below it', () => {
    expect(calculateQuoteBreakdown(base).grandTotal).toBe(6000);
    const withMin = calculateQuoteBreakdown({ ...base, minDailyAmount: 2500 });
    expect(withMin.minimumTopUp).toBe(1500);
    expect(withMin.grandTotal).toBe(7500);
    expect(calculateQuoteBreakdown({ ...base, minDailyAmount: 1500 }).minimumTopUp).toBe(0);
  });

  it('Group customer type uses the trip quote sections', () => {
    expect(CUSTOMER_TYPE_LABELS.group).toBe('Group');
    expect(quoteSectionsFor('group').trip).toBe(true);
    expect(quoteSectionsFor('group').stayFoodActivities).toBe(true);
  });

  it('tour guide items are priced into the quote, and agent contact never reaches the customer quote', async () => {
    const quote = await DispatchService.createQuote({
      supplierId: 's1',
      supplierName: 'Starciti',
      customerName: 'Kumar family',
      customerPhone: '9447000000',
      customerType: 'agent',
      salesSource: 'agent',
      agentName: 'Sunrise Tours',
      agentContact: { name: 'Ravi Secret', position: 'Manager', phone: '9000011111', email: 'ravi@agent.example' },
      extraItems: [{ name: 'Tour guide', unit: 'per day', qty: 3, rate: 1200, total: 3600 }],
      pickupLocation: 'Kochi',
      dropLocation: 'Munnar',
      startDate: '2026-12-10',
      endDate: '2026-12-12',
      tariffType: 'outstation_daily',
      vehicleCategory: 'suv',
      pricingInput: { ...base, minDailyAmount: 2500 },
    });
    expect(quote.breakdown.grandTotal).toBe(7500 + 3600);
    const doc = DispatchService.renderQuoteDocument(quote);
    const text = JSON.stringify(doc);
    expect(text).toContain('Tour guide');
    expect(text).toContain('Daily minimum');
    expect(text).not.toContain('Ravi Secret');
    expect(text).not.toContain('9000011111');
    expect(text).not.toContain('ravi@agent.example');
    expect(doc.lineItems.reduce((s, l) => s + l.amount, 0)).toBe(quote.breakdown.subtotal);
  });

  it('driver percentage pay uses the share with a minimum per trip', () => {
    const d = { payMode: 'percent' as const, payPercent: 20, payMinAmount: 500 };
    expect(driverTripPay(d, 4000)).toBe(800);
    expect(driverTripPay(d, 1000)).toBe(500);
    expect(driverTripPay({ payMode: 'fixed', payPercent: 20, payMinAmount: 0 }, 4000)).toBeNull();
    const r = calculateDriverSalary({ id: 'd1', name: 'X', driverType: 'temporary', ...d }, '2026-12', [], [], [4000, 1000]);
    expect(r.basePay).toBe(1300);
    expect(r.basis).toContain('2 trip(s) × 20%');
  });

  it('flags likely duplicate customers, vehicles and drivers', () => {
    const customers = [{ id: 'c1', name: 'Vindhya Telelinks', phone: '+91 94470 12345', gstin: '32AAACV7757J2Z0' } as Customer];
    expect(findCustomerDuplicates(customers, { name: 'vindhya  telelinks' })[0].matchedOn).toBe('name');
    expect(findCustomerDuplicates(customers, { name: 'Other', phone: '9447012345' })[0].matchedOn).toBe('phone');
    expect(findCustomerDuplicates(customers, { id: 'c1', name: 'Vindhya Telelinks' })).toHaveLength(0);

    const vehicles = [{ id: 'v1', regNo: 'KL01CP3284', displayRegNo: 'KL-01-CP-3284' } as Vehicle];
    expect(findVehicleDuplicate(vehicles, 'kl 01 cp 3284')?.id).toBe('v1');
    expect(findVehicleDuplicate(vehicles, 'KL01CP3284', 'v1')).toBeUndefined();

    const drivers = [{ id: 'd1', name: 'Hemanth', phone: '9876543210', licenseNo: 'KL01 2020 0001' } as Driver];
    expect(findDriverDuplicate(drivers, { phone: '+91 98765 43210' })?.matchedOn).toBe('phone');
    expect(findDriverDuplicate(drivers, { licenseNo: 'kl0120200001' })?.matchedOn).toBe('licence number');
  });

  it('has a CNG + Petrol fuel label', () => {
    expect(FUEL_LABELS.cng_petrol).toBe('CNG + Petrol');
  });

  it('recognises a page that failed to load after a release', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/Fleet-abc.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false);
  });
});
