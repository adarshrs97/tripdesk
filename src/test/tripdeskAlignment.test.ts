import { describe, it, expect, vi } from 'vitest';
vi.mock('../lib/supabase', async (orig) => ({ ...(await orig<any>()), isSupabaseConfigured: false }));
import { InvoiceService } from '../services/invoiceService';
import { ledgerService } from '../services/ledgerService';
import { driverAssignability, Driver } from '../services/mastersService';
import { DispatchService } from '../services/dispatchService';
import { quoteSectionsFor } from '../engine/dispatch/types';
import { calculateFormat1Invoice, describeUsageLine, monthEndIso, fmtContractPeriod } from '../engine';

const VTL = 'b0000000-0000-0000-0000-000000000001';
const SCHOOL = 'b0000000-0000-0000-0000-000000000002';

describe('TripDesk alignment with the reference samples', () => {
  describe('Format A — reference/Invoice VTL August 2026- Monthly.pdf', () => {
    it('reproduces the paper invoice (₹68,617) with the same blocks and breakup order', () => {
      const { rendered } = InvoiceService.getReviewDetails(VTL, '2026-08', { legacyMode: true, invoiceNumber: '108190', invoiceDateIso: '2026-08-31' });
      const html = rendered.layoutHtml || '';
      expect(rendered.totalAmount).toBe(68617);
      expect(rendered.amountInWords).toBe('Sixty Eight Thousand Six Hundred and Seventeen Only');
      for (const text of [
        'INVOICE.',
        'Receipient (Invoiced To):',
        'M/s Vindhya Telelinks Limited',
        'Public Limited Company',
        'PAN No. : AAACV7757J',
        'GSTIN. : 32AAACV7757J2Z0',
        'Supplier (Invoice Raised By):',
        'Mr. M. Ratnaraj/ Email : ratnaraaj@yahoo.com',
        'BGYPM6861Q',
        'Agreement no:-202526000005308395',
        'Agreement Date:- 01/11/2025',
        'Valid up to:- 30 Sept 2026',
        'Invoice No- 108190',
        '31 August 2026',
        'Trivandrum, Kerala.',
        '996601',
        'Supply and maintanance of 7 seat AC car with driver',
        'From 1st Aug till 31st Aug 2026',
        'Extra Hours @ 150 each.',
        'Extra KM @ 18',
        'Total Amount: 68617/-',
      ]) {
        expect(html, text).toContain(text.replace('&', '&amp;'));
      }
      // charges in the invoice's order
      const order = ['Extra Hours @', 'Monthly fixed amount', 'Night bata', 'Airport tax', 'Toll &amp; Permit', 'Extra KM @', 'Outstation Bata'];
      const positions = order.map((l) => html.indexOf(l));
      expect(positions.every((p, i) => p > 0 && (i === 0 || p > positions[i - 1]))).toBe(true);
    });

    it('bills extra hours by the minute when not in paper-compatibility mode (9:45 = 9.75 h → ₹68,662)', () => {
      const { rendered } = InvoiceService.getReviewDetails(VTL, '2026-08', { invoiceNumber: 'X' });
      expect(rendered.totalAmount).toBe(68662);
      expect(rendered.layoutHtml).toContain('9:45');
    });

    it('uses the VTL contract letterhead (City Tours), not the first supplier profile', () => {
      const { rendered } = InvoiceService.getReviewDetails(VTL, '2026-08');
      expect(rendered.layoutHtml).toContain('City Tours &amp; Travels');
      expect(rendered.layoutHtml).not.toContain('StarCiti Group');
    });
  });

  describe('Format B — StarCiti / Global Public School photo with handwritten changes', () => {
    it('prints one line per vehicle per day with Rate, Additional hours/KM, Extras and Amount (₹21,210)', () => {
      const { rendered } = InvoiceService.getReviewDetails(SCHOOL, '2026-08', { invoiceNumber: 'invoice-106562', invoiceDateIso: '2026-09-03' });
      expect(rendered.totalAmount).toBe(21210);
      const html = rendered.layoutHtml || '';
      for (const h of ['Date', 'Vehicle type', 'Vehicle name', 'Total hours', 'Total KM', 'Rate', 'Addl. hours', 'Addl. KM', 'Extras', 'Amount']) {
        expect(html).toContain(h);
      }
      expect(html).not.toMatch(/QUANTITY/i);
      expect(html).toContain('Technopark phase 3 campus, Kulathoor');
      expect(html).toContain('INVOICE #');
      expect(html).toContain('3 Sept 2026');
      expect(html).toContain('City usage of sedan with 12:15 hours and minimum KM');
    });

    it('includes extras in the line amount and never bills non-working or empty days', () => {
      const res = calculateFormat1Invoice(
        [
          { date: '2026-08-01', dayStatus: 'RUN', usedKm: 80, durationMinutes: 600, toll: 120, parking: 40 },
          { date: '2026-08-02', dayStatus: 'SUNDAY', usedKm: 0, durationMinutes: 0 },
          { date: '2026-08-03', dayStatus: 'RUN', usedKm: 0, durationMinutes: 0 },
        ],
        { baseAmount: 2415, includedHours: 10, includedKm: 80, extraHourRate: 200, extraKmRate: 15 }
      );
      expect(res.rows).toHaveLength(1);
      expect(res.rows[0].lineTotal).toBe(2575);
      expect(res.rows[0].extrasLabel).toBe('Toll 120, Parking 40');
    });

    it('words the line description like the paper invoice', () => {
      expect(describeUsageLine({ vehicleType: 'Sedan', totalMinutes: 660, totalKm: 84, includedMinutes: 600, includedKm: 80 })).toBe(
        'City usage of sedan with 11 hours and 84 KM'
      );
    });
  });

  describe('Daily Trip Ledger', () => {
    it('keeps one ledger per contract per month (no silent fallback to VTL August)', () => {
      expect(ledgerService.getEntries(VTL, '2026-09')).toEqual([]);
      expect(ledgerService.getEntries('vtl', '2026-08').length).toBe(31);
      expect(ledgerService.getEntries(VTL, '2026-08')).toBe(ledgerService.getEntries('vtl', '2026-08'));
    });

    it('records the substitute vehicle and driver on 20 Aug as in the log book', () => {
      const day = ledgerService.getEntries(VTL, '2026-08').find((e) => e.date === '2026-08-20');
      expect(day?.vehiclePlate).toBe('KL74 E 3694');
      expect(day?.driverName).toBe('Afzal');
    });

    it('computes month ends and the printed period correctly', () => {
      expect(monthEndIso('2026-09')).toBe('2026-09-30');
      expect(monthEndIso('2028-02')).toBe('2028-02-29');
      expect(fmtContractPeriod('2026-08-01', '2026-08-31')).toBe('From 1st Aug till 31st Aug 2026');
    });
  });

  describe('Driver onboarding (4.2a / 4.2b)', () => {
    const base: Driver = { id: 'x', name: 'Test', driverType: 'permanent', isActive: true, verificationStatus: 'active', policeClearanceStatus: 'cleared' };

    it('blocks assignment until documents are cleared', () => {
      expect(driverAssignability({ ...base, verificationStatus: 'pending_verification' }).assignable).toBe(false);
      expect(driverAssignability(base).assignable).toBe(true);
    });

    it('auto-expires temporary drivers after their validity window', () => {
      const temp: Driver = { ...base, driverType: 'temporary', validTo: '2026-08-10' };
      expect(driverAssignability(temp, '2026-08-10').assignable).toBe(true);
      expect(driverAssignability(temp, '2026-08-11').assignable).toBe(false);
    });

    it('flags trips for closer review while police clearance is pending', () => {
      const r = driverAssignability({ ...base, driverType: 'vendor_supplied', policeClearanceStatus: 'pending_review' });
      expect(r.assignable).toBe(true);
      expect(r.needsCloserReview).toBe(true);
    });
  });

  describe('Quote Builder (4.1a)', () => {
    it('shows only the sections that apply to each customer type', () => {
      expect(quoteSectionsFor('corporate').stayFoodActivities).toBe(false);
      expect(quoteSectionsFor('individual').stayFoodActivities).toBe(true);
      expect(quoteSectionsFor('hotel_contract').trip).toBe(false);
      expect(quoteSectionsFor('long_term').longTerm).toBe(true);
    });

    const pricing = {
      tariffType: 'local_hourly' as const,
      vehicleCategory: 'sedan' as const,
      basePackageKm: 80,
      basePackageHours: 8,
      basePackageAmount: 2000,
      estimatedKm: 80,
      estimatedHours: 8,
      estimatedDays: 1,
      extraKmRate: 0,
      extraHourRate: 0,
      driverBataPerDay: 0,
      driverNightBataPerNight: 0,
      nightStayCount: 0,
      tollParkingEstimate: 0,
      permitEstimate: 0,
      taxRatePercent: 0,
    };

    it('adds stay, food and activities to the quote total and finds the quote again by phone', async () => {
      const q = await DispatchService.createQuote({
        supplierId: 'a0000000-0000-0000-0000-000000000001',
        supplierName: 'StarCiti Group',
        customerName: 'Prefill Family',
        customerPhone: '+91 90000 11122',
        customerType: 'individual',
        salesSource: 'agent',
        agentName: 'Coastal Tours',
        pickupLocation: '',
        dropLocation: '',
        startDate: '2026-12-01',
        endDate: '2026-12-02',
        tariffType: 'local_hourly',
        vehicleCategory: 'sedan',
        pricingInput: pricing,
        trip: { pickupDate: '2026-12-01', pickupTime: '06:30', pickupPlace: 'Airport', dropDate: '2026-12-02', dropPlace: 'Kovalam' },
        stay: { required: true, amount: 3000 },
        food: { required: true, amount: 500 },
        activities: [{ name: 'Boating', date: '2026-12-01', people: 2, ratePerPerson: 250, total: 500 }],
      });
      expect(q.breakdown.grandTotal).toBe(2000 + 3000 + 500 + 500);
      expect(q.pickupLocation).toBe('Airport');
      const hits = await DispatchService.searchHistory('90000 11122');
      expect(hits.some((h) => h.id === q.id)).toBe(true);
      const byAgent = await DispatchService.searchHistory('coastal');
      expect(byAgent.some((h) => h.id === q.id)).toBe(true);
    });

    it('requires a reason when a quote is rejected and lists it in the lost-quotes report', async () => {
      const q = await DispatchService.createQuote({
        supplierId: 'a0000000-0000-0000-0000-000000000001',
        supplierName: 'StarCiti Group',
        customerName: 'Lost Lead',
        customerPhone: '',
        customerType: 'corporate',
        pickupLocation: 'Office',
        dropLocation: 'Airport',
        startDate: '2026-12-01',
        endDate: '2026-12-01',
        tariffType: 'local_hourly',
        vehicleCategory: 'sedan',
        pricingInput: pricing,
      });
      await expect(DispatchService.updateQuoteStatus(q.id, 'rejected')).rejects.toThrow(/reason/i);
      await DispatchService.updateQuoteStatus(q.id, 'rejected', { rejectionReason: 'Price', competitorDetails: 'Other operator at ₹1,800' });
      const lost = await DispatchService.getLostQuotesReport();
      expect(lost.find((x) => x.id === q.id)?.competitorDetails).toContain('1,800');
    });

    it('prices a long-term contract quote by its rate card and refuses a zero rate', async () => {
      const common = {
        supplierId: 'a0000000-0000-0000-0000-000000000002',
        supplierName: 'M/S City Tours & Travels',
        customerName: 'Contract Co',
        customerPhone: '',
        customerType: 'long_term' as const,
        pickupLocation: '',
        dropLocation: '',
        startDate: '2026-12-01',
        endDate: '',
        tariffType: 'local_hourly' as const,
        vehicleCategory: 'suv' as const,
        pricingInput: { ...pricing, basePackageAmount: 0 },
      };
      const lt = {
        companyOrPerson: 'Contract Co', vehicleType: '7 seat AC car', startDate: '2026-12-01', openEnded: true, recurrence: 'monthly' as const,
        fixedAmount: 0, minKm: 3000, extraKmRate: 18, dutyHoursPerDay: 12, extraHourRate: 150, nightBata: 200, outstationBata: 200,
        airportTaxAtActuals: true, tollPermitAtActuals: true, billingStyle: 'format_a' as const,
      };
      await expect(DispatchService.createQuote({ ...common, longTerm: lt })).rejects.toThrow(/rate/i);
      const q = await DispatchService.createQuote({ ...common, longTerm: { ...lt, fixedAmount: 65000 } });
      expect(q.breakdown.grandTotal).toBe(65000);
    });
  });
});
