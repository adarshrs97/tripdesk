# TripDesk alignment report — 25 Nov 2026

Requirements: *TripDesk Implementation Plan & Application Flow (Revised)*.
Source of truth: `reference/Invoice VTL August 2026- Monthly.pdf` (Format A), `reference/PHOTO-2026-09-28-00-55-34 2.jpg` (Format B), `reference/Log book VTL Aug 2027.xlsx` (Daily Trip Ledger). The UI mockup was used only for look and feel.

Verify with `npm test` (32 files, 247 tests, needs the `starciti_postgres` test container on :5439) and `npx tsx scripts/generate_pilot_pdfs.ts` (writes both invoices to `out/`).

## 1. What was wrong and is now fixed

| Area | Problem found | Fix |
|---|---|---|
| Format A invoice (§4.4b) | Generic layout. No Fixed KM / Used KM / Period / Working days / Extra KM / Extra Hours / Extra Days columns. Airport tax and Extra KM rows hidden when zero. Agreement date and valid-up-to missing. Printed vehicle and driver lines that aren't on the sample. | Fixed `format_a_monthly` layout, cell for cell from the VTL PDF: recipient and supplier blocks, contract block, service line, breakup in the same order with zeros, total in figures and words. Extra hours print as `9:45`. |
| Format B invoice (§4.4b) | PDF printed eight rows of `0:00 / 0 KM / ₹0` for made-up dates. Title "TAX INVOICE". Vehicle name hidden. No Extras column. | Fixed `format_b_itemised` layout from the photo with the handwritten changes: Date, Vehicle type, Vehicle name, Total hours, Total KM, Rate, Additional hours, Additional KM, Extras, Amount, plus the auto-generated line description. The eight page-1 lines total ₹21,210, same as the photo. |
| Common invoice block | No Discount / Paid / Balance. No due date. Rounding not set per company. | Added to both formats. Rounding comes from the issuing-company profile. The due date uses the customer's payment terms (the RPC hard-coded +30 days). |
| Wrong letterhead | Supplier IDs in the app (`supplier-city-tours`) never matched contract IDs (`a000…0002`), so **VTL invoices were printed as StarCiti Group**. | Profiles now use the database IDs. Profiles saved in the browser under the old IDs are re-keyed automatically. |
| Invented data | `generate_pilot_pdfs.ts` had a made-up PAN (AFMPR5264Q), GSTIN, Gmail address, "TC 36/1229" address, Canara bank account and 8 made-up school trips. The template gallery and builder previews had a made-up GSTIN, SBI account and a "Sujith Kumar S" driver. The agreement date in the comparison doc was wrong (12/08/2024). The Bookings screen had made-up driver phone numbers. | All removed. Previews and PDFs now use the real masters and ledger. Facts now match the invoice: agreement 01/11/2025, valid to 30 Sept 2026, "7 seat AC car". Recipient name and entity type are on separate lines. |
| Invoice number | Every preview and snapshot said `108191`. The offline fallback invented `108191` / `106563`. | Previews say `DRAFT`. When issuing, the database stamps the gap-free number it assigns into the stored snapshot. |
| Month end | The period end was hard-coded as `-31`. That gives invalid dates for 30-day months, and the DB query failed silently. | Uses `monthEndIso()` everywhere it matters. |
| Daily Trip Ledger (§4.4a) | Grid hard-wired to VTL / Aug 2026. Edits were never saved. No Driver, Vehicle or Airport-tax columns. Totals used hard-coded ₹65,000 / ₹150 / ₹200. `getEntries` returned **VTL August for any contract or month with no data**. DB-loaded rows printed `KL01 CP 3284` even on the substitute day. | Contract and month pickers. Every day of the month is shown. Driver and vehicle come from the masters. Start KM defaults to the vehicle's previous close. An extra row can be added for a backup car. Statuses are Working / Sunday / Holiday / Leave / Substituted. Edits save locally and to the DB. The month-end summary comes from the contract's versioned rate card. The annexure prints in the "Aug" sheet layout. |
| Enquiries / Quotes / Bookings | **Held only in browser memory. Lost on refresh.** | New tables `enquiries`, `quotes`, `bookings` (staff and admin only under RLS). The service writes to the DB, with in-memory as the offline fallback. |
| Quote Builder (§4.1a) | Pre-filled with a fake customer ("Technopark Client Services"). One generic form. No pickup time, sales source, stay, food, activities, travellers, corporate, hotel or long-term sections. No viewed / expired / rejected handling. | Rebuilt. Customer-type selector changes the fields. Sales source and agent. Pickup date, time and place, plus drop. Prefill from history (name, phone, company, agent). Activity Master, with new activities addable. Stay, fresh-up, food. Corporate is vehicle-only. Hotel contract has a rate card and payment schedule. Long-term contract has a full rate card, cycle and billing style. Optional travellers (fetch or enter). Flags show on the preferred vehicle, driver and hotel. Status flow sent → viewed → accepted / rejected / expired. A rejection records reason, competition and win-back notes, can mark "not a good customer", and feeds a **Lost quotes** report. Accepting a long-term or hotel quote creates the contract and its rate card. |
| Bookings list (§4.1) | No Vehicle Name or customer type column. Fleet list hard-coded. | Columns: Booking ID, guest/company, customer type, pickup date & time, **Vehicle Name** (sortable and filterable: all / on the road / unassigned / a specific vehicle), driver, total & advance, status. |
| Drivers (§4.2a / §4.2b) | "Add Driver" was an `alert()`. No address, location of operation, alternate contacts, LMV/Heavy or verification. | Onboarding modal for Permanent, Temporary and Vendor-supplied drivers. New drivers start as **Pending verification**. Only cleared drivers can be assigned, and the allocation service enforces this. Temporary drivers auto-expire. Pending police clearance gets a closer-review flag. A returning vendor driver is matched by phone. New Vendors tab. |
| Masters service | With the DB reachable, it returned raw snake_case rows typed as camelCase, so `billingAddress` etc. were undefined. | Row mappers for customers, vehicles, drivers, contracts, terms, rate cards and vendors. |

## 2. Needs your decision

1. **Extra hours: 9.45 vs 9:45.** The paper invoice bills `9.45 × 150 = ₹1,417.50`. The log book's 9 h 45 m is really 9.75 h, which is ₹1,462.50 (₹68,662). The app now bills by the minute. A per-contract "paper-compatible" toggle reproduces ₹68,617. Which should VTL get from now on?
2. **Apply the migration** `supabase/migrations/20261125090000_tripdesk_phase1_alignment.sql` to the running Supabase database. It was tested on the test DB only. Until it is applied, enquiries, quotes and bookings fall back to memory in the live app.
3. **Due date on Format A.** The sample has none. A "Due Date" row is printed because §4.4b requires one. Keep it?
4. **Agent / Investor logins (§8).** These are still open questions in the requirements doc. Nothing has been built for them yet.

## 3. Still open against Phase 1 (not done in this pass)

- **Vendor payments** for vehicle, hotel, activities, food and driver (flagged in the Phase 1 row of §9), and agent commission payable on referral (§6).
- Trip Planning: assigning stay, food, guide and activities to a booking; pre-trip verification checklist for outsourced vehicles (§4.2).
- Trading invoice option for the side business (§7, Phase 2).
- Exporting the ledger to Excel in the log-book layout (PDF annexure is done).
- Driver mobile app, approval portal and Excel import still default to VTL / Aug 2026 rather than the signed-in driver's contract.
- Phase 2 (driver expense anomalies are partly built, attendance and salary) and Phase 3 (investor engine, reports) were not reviewed in depth.
