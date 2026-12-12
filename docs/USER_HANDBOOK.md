# 📘 Starciti Fleet Desk — User Handbook & Operations Guide

Welcome to **Starciti Fleet Desk**, a unified fleet operations, daily trip logging, and contract billing management system built specifically for passenger transport operators, corporate vehicle rentals, and institutional bus fleets.

This handbook is designed as a companion guide for your hands-on demo. It explains **how the system works**, the **day-to-day workflow**, what each role does, and answers **frequently asked questions (FAQs)** in simple, non-technical language.

---

## 📑 Table of Contents
1. [System Overview & Key Concepts](#1-system-overview--key-concepts)
2. [User Roles & Demo Login Credentials](#2-user-roles--demo-login-credentials)
3. [The End-to-End Operational Flow](#3-the-end-to-end-operational-flow)
   - [Step 1: Masters & Contract Setup](#step-1-masters--contract-setup)
   - [Step 2: Daily Trip Logging (Office & Driver)](#step-2-daily-trip-logging-office--driver)
   - [Step 3: Fuel Logging & Expense Tracking](#step-3-fuel-logging--expense-tracking)
   - [Step 4: Customer Logbook Review & Digital Approval](#step-4-customer-logbook-review--digital-approval)
   - [Step 5: Month-End Close & Locked Invoicing](#step-5-month-end-close--locked-invoicing)
   - [Step 6: Accounts, Receivables & Profitability Reports](#step-6-accounts-receivables--profitability-reports)
   - [One-off Trips: Quote → Booking → Driver → Invoice](#one-off-trips-quote--booking--driver--invoice)
   - [Quick Invoices & One-time Customers](#quick-invoices--one-time-customers)
4. [Role-by-Role Quick Guides](#4-role-by-role-quick-guides)
   - [👨‍💼 Operations Staff Guide](#operations-staff-guide)
   - [🚗 Driver Mobile PWA Guide (English & Malayalam)](#driver-mobile-pwa-guide)
   - [🏢 Customer Coordinator Portal Guide](#customer-coordinator-portal-guide)
   - [👑 Business Owner / Admin Guide](#business-owner--admin-guide)
5. [Special Features Explained Simply](#5-special-features-explained-simply)
   - [Template-Driven Billing (No Fixed Formats)](#template-driven-billing)
   - [Excel Column Mapper & Saved Customer Profiles](#excel-column-mapper)
   - [Trip Locking & Invoice Immutability (Audit Protection)](#trip-locking--invoice-immutability)
   - [Offline Queue for Drivers on Low-Network Routes](#offline-queue-for-drivers)
   - [Internal Caution Notes vs Customer Documents](#internal-caution-notes)
   - [Itinerary Builder (new in v1.7.0)](#itinerary-builder-new-in-v170)
6. [Frequently Asked Questions (FAQs)](#6-frequently-asked-questions-faqs)
7. [Quick Reference & Keyboard Shortcuts](#7-quick-reference--keyboard-shortcuts)
8. [In-app Help, Guide Mode & Tour](#8-in-app-help-guide-mode--tour)

---

## 1. System Overview & Key Concepts

Starciti Fleet Desk replaces manual paper logbooks, fragmented WhatsApp messages, and error-prone monthly spreadsheets with a **single source of truth**:

- **🚗 Driver / Office**: Logs daily opening/closing odometers and duty hours.
- **📊 Office Ledger Grid**: Reconciles daily run km, duty hours, and flags gaps in odometer continuity.
- **📋 Customer Coordinator**: Verifies and approves vehicle logbooks via a secure one-click link.
- **🔒 Month Close**: Locks all trips for the month, calculates billing formulas, and issues the invoice.
- **📄 Professional PDF**: Produces gap-free numbered tax invoices and daily logbook annexures.
- **💰 Accounts & Reports**: Tracks customer payment receipts, TDS certificates, and per-vehicle profit & loss.

### The Three Golden Principles
1. **Zero Data Tampering (Immutability)**: Once a month's bill is issued, the trips linked to that bill are permanently **locked**. Nobody—not even the business owner—can secretly edit numbers, alter KM, or delete records. This guarantees 100% legal audit integrity.
2. **Template-Driven, Not Hardcoded**: Layouts, extra km charges, night bata, taxes, and logbook formats are stored in editable templates. You can add new corporate clients or custom packages without changing any software code.
3. **No Fake Data / Clean Baseline**: The system starts clean with real operating entities, confirmed customer contracts, and real vehicle registration numbers.

---

## 2. User Roles & Demo Login Credentials

The system provides 4 distinct role-based experiences. For your live demo, use these pre-configured accounts:

| Role | Demo Email | Demo Password | Primary Purpose |
|---|---|---|---|
| **👑 Admin (Owner)** | `ratnaraaj@yahoo.com` | `Starciti2026!Admin` | Full operational control, tariff pricing, series administration, bank accounts, and financial profit & loss reports. |
| **👨‍💼 Staff (Operations)** | `operations@starciti.com` | `Starciti2026!Staff` | Daily dispatch, trip logging, Excel logbook import, driver expense review, customer approvals, and month-close invoicing. |
| **🚗 Driver (Mobile PWA)** | `hemanth@starciti.com` | `Starciti2026!Driver` | Mobile phone view: start/close daily duty, log opening/closing odometer, record fuel, works in English and Malayalam, functions offline. |
| **🏢 Customer (Coordinator)** | `admin@vindhyatelelinks.com` | `Starciti2026!Client` | Read-only corporate client view: inspect monthly vehicle logbooks, review running totals, and approve/reject monthly bills. |

---

## 3. The End-to-End Operational Flow

### Step 1: Masters & Contract Setup
*Located under: **Customers & Contracts** (`#customers`) and **Fleet & Drivers** (`#fleet`)*

Before logging trips, the system holds your operational foundation:
1. **Operating Billing Entities**:
   - `StarCiti Group`: Used for institutional bus fleets and per-trip package contracts (e.g., Global Public School).
   - `M/S City Tours & Travels`: Used for monthly dedicated corporate contracts (e.g., M/s Vindhya Telelinks Ltd).
   - Switch active letterheads anytime from the top-right header dropdown.
2. **Vehicles & Drivers**:
   - Vehicles store fuel types, expected mileage (min/max efficiency), and permit/fitness expiry dates.
   - Drivers store licence and ID checks, police clearance, pay (monthly salary or day rate) and **the vehicle they drive**. Only drivers marked **Active** can be allocated to trips.
   - The vehicle decides what the driver app shows: a driver with no vehicle sees "call the office" and cannot log duties.
   - To give a driver the phone app, an administrator creates their sign-in in **Settings → Users** and links it to the driver record.
3. **Customer Contracts & Versioned Terms**:
   - Each customer has one or more contracts.
   - Contracts specify the **Billing Model**:
     - *Monthly Fixed Pro-Rata* (e.g., ₹45,000/month for 2,000 km & 250 hours).
     - *Per-Trip Package* (e.g., fixed rate per daily school bus trip).
     - *Ad-Hoc / Custom Slab* (per-km + hourly extra charges + night bata).
   - **Effective Dates**: If rates change from September 1st, old invoices stay pinned to August rates; new trips automatically bill at the new rate.

---

### Step 2: Daily Trip Logging (Office & Driver)
*Located under: **Daily Trip Ledger** (`#ledger`) and **Driver Mobile View** (`#driver`)*

Trips enter the ledger in three convenient ways:
1. **Direct Entry by Office Staff**:
   - Click the green **"+ Log Trip"** button in the header or double-click any cell in the ledger calendar grid.
   - Enter Vehicle, Driver, Opening KM, Closing KM, Start Time, and End Time.
   - The engine automatically calculates run km, elapsed duty hours, and flags any KM gaps.
   - Open **Ledger review** to acknowledge warnings that are correct. Acknowledgements are stored centrally: month close and every other office user see the same list.
2. **Mobile Logging by Drivers**:
   - Drivers sign in on their phone and see **only the driver app**, whatever link they open.
   - The app shows their vehicle and the contract that vehicle is on (from the ledger). They enter the start km and press START, then the close km, bata, toll and parking and press FINISH. The day becomes that vehicle's ledger row.
   - A started duty survives closing the app; a duty past midnight stays on the day it started.
   - One-tap language toggle between **English** and **മലയാളം** (Malayalam), and a Help button with the driver guide in both languages.
3. **Monthly Client Excel Importer**:
   - If a client gives you an Excel sheet at month-end, click **"Import Excel"**.
   - Map their columns once using the **Saved Customer Profile** (e.g., "VTL Monthly Format").
   - Preview calculations and detect bad time entries before saving.

---

### Step 3: Fuel Logging & Expense Tracking
*Located under: **Driver Expenses & Fuel** (`#expenses`)*

1. Drivers (from the driver app, with a photo of the receipt) or staff log fuel fills: Date, Vehicle, Litres, Fuel Rate, Total Cost, and Odometer reading.
2. **Outlier Detection**: If a vehicle's expected mileage is 10–14 km/L and the logged fuel calculation shows 6 km/L or 28 km/L, the system flags an **Efficiency Warning** for management review.
3. **Full-Tank Method**: Ensures mileage is calculated accurately between full-tank fill-ups.

---

### Step 4: Customer Logbook Review & Digital Approval
*Located under: **Customer Approvals** (`#approvals`)*

1. Before generating the final bill, office staff share a digital logbook summary with the customer coordinator.
2. The customer receives a **Tokenized Approval Link** via WhatsApp or Email.
   - The customer does **not** need a password or software account.
   - The secure link opens their specific vehicle's daily entries for that month.
3. The coordinator inspects the dates, running km, extra hours, and clicks **"Approve Monthly Logbook"** or requests an adjustment with a note.
4. Approvals are logged with timestamps and IP addresses for audit compliance.

---

### Step 5: Month-End Close & Locked Invoicing
*Located under: **Invoices & Billing** (`#invoices`)*

1. Click the **"Month Close"** button in the header.
2. Select the Customer, Contract, and Month (e.g., August 2026).
3. **Pre-Close Health Check**: The engine checks:
   - Are all 31 days accounted for?
   - Are there any unapproved days or KM overlaps?
   - Is contract renewal up to date?
4. **Billing Formula Engine**:
   - Automatically computes base package + pro-rata days + extra km charges + extra hour charges + driver bata.
   - Correctly handles time mathematics (e.g., 9h 45m = 9.75 billable hours, with optional legacy spreadsheet decimal toggle).
5. **Issue & Lock**:
   - Generates the next sequential, gap-free invoice number for the billing entity.
   - Month close refuses a second invoice for the same contract and month, a month with no contract terms in force, and a month with nothing logged; the red box on step 1 says why.
   - The invoice and all 31 underlying trips are **locked permanently**.
   - Download the **Official PDF Invoice** and the matching **Daily Logbook Annexure** in one click.

---

### Step 6: Accounts, Receivables & Profitability Reports
*Located under: **Accounts & EMI** (`#accounts`) and **Financial Reports** (`#reports`)*

1. **Receivables & TDS Tracking**:
   - Record customer payment receipts (NEFT/Cheque/Cash).
   - Track TDS deducted under Section 194C (1% or 2%) with certificate reference numbers.
   - View receivables ageing (Current, 30–60 days, 60–90 days, 90+ days overdue).
2. **Vehicle Profit & Loss (P&L)**:
   - For every vehicle, the system aggregates:
     `Revenue - Fuel Costs - Driver Bata - Maintenance - Allocated Vehicle EMI = Net Profit`
   - **Zero-Fill Protection**: If fuel logs or driver payments are unrecorded, the report displays an alert badge: *"Incomplete Cost Data — Profit Not Zero-Filled"*, ensuring you never make decisions based on false profit numbers.
3. **Fleet Utilisation**:
   - Displays Run Days vs Idle Days and Average Daily KM across the entire fleet.

---

### One-off Trips: Quote → Booking → Driver → Invoice
*Located under: **Customers → Enquiries / Quotes / Bookings***

1. **Enquiry → Quote**: log the request, price it in the Quote Builder and send it.
2. **Quote → Booking**: mark the quote accepted and convert it to a booking.
3. **Assign**: in **Bookings** press **Assign vehicle**, choose the vehicle and an Active driver. Optionally issue a duty slip.
4. **Driver**: the trip appears in the driver's app under **My bookings** (next 3 days). At pickup they press **Start this trip** (odometer), at drop **Finish this trip** (closing km, toll, parking, note). The booking shows running → completed with the km and hours.
5. **Invoice**: press **Issue invoice** on the booking. Quick Invoice opens filled in with the customer (as a one-time customer), the quote lines, the trip readings and toll/parking. Check it, add any extra km, and issue. The booking then shows the invoice number and cannot be billed twice.
6. **Advance**: record any advance as a payment against the invoice in Receivables.

Booking trips are recorded on the booking's duty slip, not in the monthly contract ledger.

---

### Quick Invoices & One-time Customers
*Located under: **+ New Quick Invoice** (sidebar)*

- For any one-off job with no contract. Choose **One-time customer** (default), **Existing customer**, or **New + save to list**.
- A one-time customer's name, phone, address, GSTIN and PAN are kept on that invoice only; nothing is added to the customer list, contracts or the ledger.
- After issuing, the form offers **Download PDF**, **Open in Receivables** and **Create another**. Payments and credit notes work for one-time customers too.

---

## 4. Role-by-Role Quick Guides

### 👨‍💼 Operations Staff Guide
- **Morning Duty**:
  1. Open `#ledger`. Check vehicle-driver allocations for the day.
  2. Verify that yesterday's closing odometers match today's opening odometers.
- **Mid-Day**:
  1. Capture customer ad-hoc booking requests in `#quotes` or `#bookings`.
  2. Check `#expenses` for pending fuel log approvals.
- **Month-End (28th to 2nd)**:
  1. Open `#invoices`. Run "Month Close" for institutional and corporate contracts.
  2. Export PDF invoices and dispatch to client billing departments.

---

### 🚗 Driver Mobile PWA Guide (English & Malayalam)
- **Signing in**: use the email the office gave you. You only ever see the driver app. If it says your sign-in is not linked, call the office.
- **Contract duty / രാവിലെ ഡ്യൂട്ടി**:
  1. Check the vehicle and customer at the top.
  2. Enter the starting odometer (filled in from your last duty) and tap **START / ആരംഭിക്കുക**.
  3. At the end, enter the closing odometer, tick night or outstation bata, add toll/parking and tap **FINISH / അവസാനിപ്പിക്കുക**.
- **Bookings / ബുക്കിംഗുകൾ**: under **My bookings**, tap **Start this trip** at pickup and **Finish this trip** at drop (closing km, toll, parking). Tap the phone number to call the customer.
- **Fuel / ഇന്ധനം**: tap **Log fuel**, enter odometer, litres and rate, and take a photo of the receipt.
- **No Mobile Signal? (ഓഫ്‌ലൈൻ മോഡ്)**: contract duties can still be finished; they wait on the phone (orange bar) and send by themselves when the network returns. Booking trips need network to start and finish.
- **Help / സഹായം**: the Help button opens the full driver guide in English or Malayalam.

---

### 🏢 Customer Coordinator Portal Guide
- **Reviewing Vehicle Service**:
  1. Click the secure approval link received from StarCiti operations.
  2. The screen shows all daily trips for your assigned vehicle(s) for the billing cycle.
  3. Check the total KM, starting points, destinations, and official extra hours.
  4. Click **"Verify & Approve"** to authorize billing submission.

---

### 👑 Business Owner / Admin Guide
- **Monitoring Health & Revenue**:
  1. Check `#dashboard` for pending payments, overdue compliance certificates (Insurance/Pollution/Permits), and active fleet count.
  2. Open `#reports` to view profit margins per vehicle and see which vehicles generate the highest return on investment.
  3. Open `#settings` → **"Go-live checklist"** to review pending bank details, tax profiles, or series numbers before switching from the test pilot to production.

---

## 5. Special Features Explained Simply

### Added after client feedback (December 2026)
- **Daily Trips:** separate Toll and Parking boxes; our cost, commission paid and our margin (office only, never printed; toll and parking are not counted); a warning when a trip looks already entered.
- **Vehicles:** pick by typing the model (e.g. Ertiga) or number. **Add driver-cum-owner** creates the vendor, vehicle and driver together.
- **Vendors:** areas of operation (city, state, country), special notes, and **Block this vendor** with a reason.
- **Drivers:** two emergency mobile numbers.
- **Driver pay:** no validity dates on driver registration; a **waiting bata** for days a driver comes in and gets no trip; **Incentive** and **Extra work** are entered daily with what each was for, and listed in the month's pay.
- **Find any trip:** search all dates, or list **Upcoming trips**, on the Daily Trips page.
- **Future bookings:** record them as enquiries (Tour package for rooms and activities, with adults and rooms) and view **Upcoming, by travel date**.
- **Vehicle bills:** Compliance Calendar → **Add maintenance / repair cost**; see them under **Maintenance & costs**.
- **Referrers & rewards:** Customers → **Referrers & Rewards**. Keep the people who send guests but are not agents (hotel front office and others) with their usual reward, fixed or a percentage. Choose **Referred by** on an enquiry or quote; a reward is created when the quote becomes a booking, becomes **Ready to pay** once the booking is completed, and is recorded with **Mark paid**. Totals show what is ready, waiting and paid by month.
- **Workshops, tyre shops, insurers:** add them as vendors (Fleet & Drivers → Vendors, type Workshop / Tyre shop / Insurance / Spare parts). Pick them by name on a maintenance cost or a vendor bill, then press **Bills** on the vendor to see everything recorded against them.
- **Customers:** state and country; optional **Usual travel** (Transfer, or Tourist → Temples / Sightseeing / Both) for individuals and groups. Co-travellers’ names and WhatsApp numbers are added on the quote, under **Travellers (optional)**.

### New in v1.9.0 (December 2026): Daily Trips (loose / on-call)
- **Trip Ledger → Daily Trips (loose)** records the loose trips run every day outside contracts and quotes: customer (saved or walk-in), vehicle, driver, places, times, km, amount and toll / parking.
- **Payment:** Cash, UPI or Credit. Tick **Collected** when the office has the cash or UPI, or press **Mark collected** for a driver's trips.
- **Credit trips** (saved customers only) build up under **Credit trips not yet billed**. **Bill these trips** makes one invoice, with a line per trip, that appears in Receivables. Billed trips are locked.

### New in v1.8.0 (December 2026)
- **Tour packages are handled separately:** enquiries, quotes and bookings carry a **Service** (Taxi / transfer, Day trip, Tour package, Contract, Other). Only a tour package shows stay, food and activities, and it asks for nights, adults, children and hotel category at enquiry time. Filter any list by service. A tour package's quote points to the day-by-day itinerary (Itinerary Builder).
- **Vendors:** Permanent or On call. Permanent vendors need contact details only. On-call vendors keep the terms agreed for the job: one rate for the whole job, or a rate plus extras (extra km rate, toll, parking). The vendor form now scrolls, so Save and Cancel are always reachable without ticking “No km limit”.
- **Vehicles:** Permanent or On call (on-call vehicles skip EMI and service details); new features Mic, Bluetooth and Extra seats; GPS and speed governor certificate dates; photos for sales (download or share from a phone). Hired vehicles (e.g. KL07CH5208) can now be given to a permanent driver.
- **More than one phone number** for drivers, vendors, customers and agents. Search finds any of them. Customers can now be edited (Customers → Edit).
- **Drivers:** emergency / alternative contact person with relationship; permanent drivers can be paid the minimum salary or a % of the customer amount, whichever is higher; trip incentives and the usual rate for other work in the driver form; guest activity commission and other work pay entered daily in Staff & Attendance; switch temporary ↔ permanent by changing the driver type.

### New in v1.6.0 (December 2026)
- **Accounts:** every sign-in needs a user record in Settings → Users. A sign-in without one now sees “Your account is not set up yet” instead of an empty app that refuses every save.
- **After an update:** an open tab that cannot load a page from the old version reloads itself once to pick up the new version.
- **Vendors:** alternate contact and phone, address, profit %, and a “No km limit” tick.
- **Vehicles:** fuel “CNG + Petrol”; features / sub-category (AC / Non-AC, push-back seats, fixed glass, music system…); duplicate registration numbers are refused.
- **KM gap warning (default 15 km):** the ledger flags a day whose opening km is more than this far from the previous day’s closing km (a missed run, wrong reading or private use). Change it per vehicle in Fleet.
- **Quotes:** “Group” customer type; agent contact person, position, phone and email kept for the office only (never printed on the quote); **Daily minimum ₹** for tour packages and vehicle quotes; **Tour guide & other items** (guide, tickets, boat ride…).
- **Enquiries:** contact person, email and region / location.
- **Duplicates:** adding a customer, driver or vendor that matches an existing one (name, phone, GSTIN, email or licence) asks before saving a second record.
- **Search:** search boxes on Fleet (vehicles, drivers, vendors) and Customers; Ctrl+K now finds customers, vehicles, drivers, vendors, quotes, bookings and enquiries.
- **Driver pay %:** pay a driver a share of each trip (e.g. 20–25%) with a minimum per trip. The booking list shows the driver’s pay; Staff → Salary & settlement adds up the month.
- **Temporary drivers:** save before the documents are cleared; an administrator can “Approve anyway…” with a written reason that stays on the driver’s record.

### Template-Driven Billing
In many software packages, invoice formats are hardcoded into the software. In Starciti Fleet Desk:
- Every invoice layout is a **declarative template**.
- Want to hide fuel lines on school invoices? Set `showFuelBreakup: false` in the template.
- Want to include a 31-day logbook annexure on VTL invoices? Set `includeAnnexure: true`.
- Both entities use their own independent starter templates: **"Starter: Per-trip package"** and **"Starter: Monthly contract"**.

### Excel Column Mapper
Every corporate customer maintains their logbook differently: one puts Date in Column A, another puts Date in Column C; one labels it "Total KM", another calls it "Closing Odo".
- Starciti's **Importer** lets you click and map columns visually.
- Click **"Save as Customer Profile"** (e.g. `VTL Standard Format`). Next month, you just upload the file and click Import in 5 seconds.

### Trip Locking & Invoice Immutability
- Once an invoice is issued, its `is_locked` flag turns `TRUE`.
- PostgreSQL database triggers prevent any modification to locked trips.
- If an invoice was created by mistake:
  1. Click **"Cancel Invoice"** (requires Admin reason).
  2. The invoice number is archived as cancelled (no numbering gaps).
  3. The linked trips unlock so corrections can be made and re-billed.

### Offline Queue for Drivers
- Drivers operating in remote ghats or underground basements don't lose data.
- Built using browser IndexedDB storage.
- An amber status badge (`● 2 queued trips`) indicates data waiting to sync. Once cellular data is re-established, the queue flushes automatically.

### Internal Caution Notes vs Customer Documents
- Staff can record internal notes on vehicles, drivers, or clients (e.g. *"Driver complains of slight clutch shudder"* or *"Client coordinator prefers morning billing call"*).
- The engine guarantees **Zero Leakage**: Internal flags are strictly stripped and will **never** appear on customer PDFs, WhatsApp duty slips, or approval links.

### Itinerary Builder (new in v1.7.0)
- Open **Customers → Itinerary Builder**. The page lists your saved itineraries; search by title, number, place or tag, and filter by status, templates or "linked to a quote".
- **New itinerary** asks how to start: a form, free text, an existing quote, or a copy of an earlier itinerary. On a saved quote, **Create itinerary from this quote** does the same with the trip facts filled in. The quote also shows the itineraries linked to it.
- The app builds one message for you. Press **Copy for Claude**, paste it at claude.ai, then copy Claude's reply (its code box) and paste it back. The itinerary is saved.
- Click any text to change it, use **Edit with AI** to rewrite a day or section, then **Save changes**. Share by **Print / Save PDF**, **WhatsApp** or **Email**, and press **Mark sent**.
- Never type customer phone numbers or emails into the trip details, and keep prices out of itineraries.
- **Mark as template** keeps an itinerary as a starting point; **Duplicate** copies it. Only an admin can delete one.
- Press **Ctrl+K** and type a place, title or number to jump to an itinerary.

---

## 6. Frequently Asked Questions (FAQs)

#### Q1: How do I switch between StarCiti Group and City Tours & Travels?
> In the top-right header, click the **Billing Entity dropdown**. Selecting an entity instantly filters your invoices, series numbers, letterhead logo, and bank account details.

#### Q2: Can a driver see billing amounts or invoice profits?
> **No.** A driver's sign-in opens only the driver app. They see their own vehicle, duties and allocated bookings (without amounts) and can log fuel. Rates, customer billing details, contracts and invoices are not visible to drivers.

#### Q3: How do I bill a customer who is not on the customer list?
> Use **+ New Quick Invoice** and keep **One-time customer** selected, or press **Issue invoice** on their booking. The customer's details stay on that invoice only.

#### Q3a: I acknowledged a gap in the ledger but month close still complains.
> Acknowledgements are now shared: acknowledging on either page clears it on both, for everyone. Gaps acknowledged before version 1.4.1 were kept only in one browser and need acknowledging once more.

#### Q4: What happens if an extra hour is recorded as "9 hours 45 minutes"?
> The billing engine converts 9h 45m to **9.75 decimal hours** for accurate pro-rata calculation. To match historical paper invoices that treated 9h45m as `9.45`, tick *"Match old spreadsheet (9:45 as 9.45 h)"* on the month close review step.

#### Q5: Can I access the demo on my mobile phone while the server runs on a PC?
> **Yes.** You can open the live public HTTPS link on any smartphone or tablet. The UI automatically adapts to touch screens, and the Driver PWA is optimized for one-hand operation.

#### Q6: How do I back up our company data?
> Self-hosted backups run automatically every night. You can also run `scripts/backup_production.cjs` or use the Admin update script (`npm run update`), which always takes a safety snapshot before any upgrade.

#### Q7: What if my PC loses power or restarts?
> All Docker services (`db`, `auth`, `rest`, `storage`, `frontend`) have `restart: unless-stopped` enabled. When your PC reboots and Docker Desktop starts, the entire stack resumes automatically without requiring manual terminal commands.

---

## 7. Quick Reference & Keyboard Shortcuts

### Global Keyboard Shortcuts
- **`⌘K` / `Ctrl+K`**: Open the **Command Palette** to search customers, vehicles, drivers, or jump to any screen instantly.
- **`Esc`**: Close any active modal or drawer.

### System Color Codes & Badges
- 🟢 **Green (Active / Billed / Healthy)**: Active contract, verified trip, or paid invoice.
- 🟡 **Amber (Pending / Draft / Warning)**: Unbilled trip, renewal due within 30 days, or incomplete cost warning.
- 🔴 **Red (Critical / Expired / Overdue)**: Overdue invoice, expired vehicle RC/Insurance, or locked entry rejection.
- 🔵 **Blue (Informational)**: Package trip count or audit log entry.

---

### Need Assistance During Demo?
Open the **Command Palette (`Ctrl+K`)** and type the name of any customer, vehicle, or action to jump directly to it!

---

## 8. In-app Help, Guide Mode & Tour

- **ⓘ icons** next to fields explain them on hover or keyboard focus.
- The **?** button in the header opens the help panel: this page's guide, how it fits in the whole flow, a searchable glossary, and **About & download**.
- **Guide mode** (switch in the help panel) shows a short guide at the top of every page and highlights the ⓘ icons.
- **Take the tour** highlights the menu, header and the current page's key areas one at a time.
- The full **Help & About** document (flow, record relations, rules, roles, every page, the driver guide and the glossary) can be downloaded from the panel as PDF, web page or text. A copy is in `docs/StarCiti_Help_and_About.md`.
- Drivers have their own Help button inside the driver app (English and Malayalam).
