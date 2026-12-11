# Starciti Fleet Desk — Help & About

Version 1.9.0 · 2026-12-09

## About

Starciti Fleet Desk runs a vehicle-hire business end to end: enquiries and quotes, bookings and dispatch, the Daily Trip Ledger, month-end invoicing in the customers' own formats, receivables, driver attendance and pay, fleet compliance, and reports.

## How the work flows

**1. Set up** — Billing entities, rules, taxes and number series; vehicles, drivers and vendors with their documents. _(Pages: Settings & Module Registry, Billing Entities, Fleet & Drivers)_

**2. Win the work** — An enquiry becomes a quote. An accepted quote becomes a booking (one-off) or a contract with dated terms (long-term). _(Pages: Customer Enquiries, Quote Builder, Customers & Contracts)_

**3. Run the trips** — Loose daily trips (walk-in, on-call) go in Daily Trips: cash or UPI collected on the spot, credit billed together. Contract duty: the driver’s vehicle decides the contract, and each day is a Daily Trip Ledger row (from the driver app, the office grid or an Excel import). Booked trips: allocate a verified driver and vehicle; the driver starts and finishes the trip in the app and the readings go on the booking’s duty slip. _(Pages: Bookings, Trip Planning & Dispatch, Driver App, Daily Trip Ledger, Daily Trips (loose / on-call))_

**4. Get it approved** — The customer’s coordinator approves the month’s ledger from a WhatsApp link. _(Pages: Customer Logbook Approval)_

**5. Invoice** — Contracts: month close prices the ledger with the terms in force (Format A) or the rate card (Format B) and issues one locked, numbered invoice per contract per month. Bookings: “Issue invoice” opens Quick Invoice filled in from the booking. Anything else: “+ New Quick Invoice”, with a one-time customer if needed. _(Pages: Invoices & Month Close, Bookings)_

**6. Get paid** — Record payments and TDS, adjust with credit or debit notes, chase with reminders and statements. _(Pages: Receivables & Payments)_

**7. Pay and control** — Attendance and salaries, fuel review, document expiries, cash and EMIs, profitability reports, and internal caution flags. _(Pages: Staff & Attendance, Driver Expenses & Fuel, Fleet Compliance Calendar, Accounts & EMI, Financial & Fleet Reports, Internal Notes & Flags)_

```
Enquiry → Quote → Booking ─┐
                Contract ──┼→ Daily Trip Ledger → Customer sign-off → Month close → Invoice → Receivables
   Vehicles / Drivers ─────┘              │                                                   │
                          Staff attendance & salary            Reports & Accounts ◄───────────┘
```

## How the records relate

| Record | Relation | To |
|---|---|---|
| Billing entity | has many | Contracts, invoices, invoice number series |
| Customer | has many | Contracts, invoices, payments, internal flags |
| Contract | has many | Dated terms versions (monthly) or rate cards (per trip) |
| Contract | has many | Daily Trip Ledger rows (one per day per vehicle) |
| Ledger row | references | Vehicle, driver; locked to one invoice once issued |
| Invoice | is one per | Contract per month (or a Quick invoice with no contract) |
| Invoice | has many | Payments (with TDS), credit/debit notes, reminders |
| Enquiry | becomes | Quote → Booking (one-off) or Contract (long-term) |
| Booking | is allocated | A vehicle and a verified driver; produces duty slips |
| Driver | has many | Attendance days, salary advances, monthly settlements |
| Vehicle | has | Document expiries, fuel entries, EMI schedule |
| Vendor | supplies | Vehicles and/or drivers |

## Rules the app always follows

- Contract invoices are calculated from Daily Trip Ledger rows; nothing on them is typed by hand except the date and an override reason. Quick invoices (one-off jobs) are typed line by line and need no contract, ledger or saved customer.
- Rates are dated versions. A month is priced with the version in force that month, and a month with none cannot be invoiced.
- A contract can have only one live invoice per month. Corrections use cancellation (the number stays used) or credit and debit notes.
- Invoice numbers are gap-free per billing entity and assigned only at the moment of issue.
- An issued invoice stores a frozen copy. Its PDF is always printed from that copy, so it always matches the amount in the books.
- Issuing locks the month’s ledger rows; locked rows cannot be edited.
- Hours are stored in minutes (9:45 = 585 minutes), so 9:45 is never billed as 9.45 hours.
- Internal flags never appear on any customer-facing document.
- Acknowledged ledger warnings are stored centrally and shared by the ledger page, month close and every office user.
- A booking can be invoiced once; billing it does not change the trip’s status. Booking trips are recorded on the booking’s duty slip, not in the contract ledger.
- Drivers see only the driver app and only their own vehicle, duties and allocated bookings, without amounts.
- Saves that the database refuses are shown with the reason; nothing is kept only in one browser.

## Who can do what

| Role | Access |
|---|---|
| Administrator | Everything, including month close, issuing and cancelling invoices, settings and salary settlement. |
| Staff | Ledger, customers, quotes, bookings, fleet (add and edit vehicles and drivers), attendance, expenses and receivables. Month close, invoice cancellation, users and settings are for administrators. |
| Driver | Only the driver app, whatever link they open: their own vehicle, duties, assigned bookings (without amounts) and fuel entries. |
| Customer viewer | Only their own invoices and the ledger approval page. |

## Pages

### Operational Dashboard

_Menu: Home · Used by: Everyone in the office, every morning._

Your start page: today’s numbers, contracts in force and the list of things that need attention.

Steps:

1. Read “Needs your attention”: each item links straight to the page that fixes it.
2. Check the contract cards for rates and validity.
3. Use Quick invoice for one-off jobs that have no contract.

Takes data from: Invoices and payments, Contracts, Ledger anomalies, Fleet and driver documents, Quotes and bookings.

Feeds into: Every other page, through the attention links.

> Tip: The bell at the top right shows the same alerts and remembers which ones you have read.

### Daily Trip Ledger

_Menu: Trip Ledger · Used by: Office staff, daily or at least weekly._

One row per day per vehicle on a contract: km, times, allowances and charges. Every contract invoice is calculated from these rows.

Steps:

1. Pick the contract and the month at the top.
2. Fill each day: day status, driver, vehicle, start and close km, start and close time, allowances and charges. Days a driver logged from the driver app are already filled in.
3. Changes save automatically for the whole month. Check the red or amber warnings in Ledger review and acknowledge the ones that are correct.
4. Send the approval link to the customer’s coordinator, or import last month’s Excel log book.

Takes data from: Contracts (duty hours, rates), Vehicles and drivers, Driver app (contract duties), Excel import.

Feeds into: Month close & invoices, Customer sign-off, Staff attendance (“Fill from ledger”), Driver app (which contract a vehicle is on), Reports.

> Tip: A locked row belongs to an issued invoice and cannot be edited.
> Tip: Acknowledgements are shared with month close and every office user, so a gap cleared here no longer blocks invoicing.
> Tip: One-off booking trips are not recorded here; they go on the booking’s duty slip.

### Daily Trips (loose / on-call)

_Menu: Trip Ledger → Daily Trips (loose) · Used by: Office staff, through the day._

Record the loose trips you run every day outside contracts and quotes: who, which vehicle and driver, km, amount, and whether it was paid in cash, UPI or on credit.

Steps:

1. Pick the date (today by default) and press “Add trip”.
2. Type the customer: pick a saved customer from the list, or type a walk-in name and phone.
3. Choose the vehicle (type the model, e.g. “Ertiga”, or the number; its regular driver is filled in), the places, times, start and close km, the amount, and any toll and parking paid by the customer.
4. Under “Our side” enter our cost and any commission paid. Margin = trip amount − cost − commission (toll and parking are left out). These never appear on an invoice.
5. If the trip looks like one already entered that day (same vehicle and starting km or time, or same customer and route), you are asked before a second one is saved.
6. Choose Cash, UPI or Credit. Credit needs a saved customer.
7. To find a trip from any date, type in “Search all dates” (customer, phone, place, vehicle, driver or date). “Upcoming trips” lists trips dated after today. Press a date to open that day.
8. Cash and UPI: tick “Collected” when the office has the money, or press “Mark collected” for a driver under “Cash & UPI to collect”.
9. Credit: unbilled trips build up per customer under “Credit trips not yet billed”. Press “Bill these trips” to make one invoice (one line per trip, plus toll & parking). It then appears in Receivables and the trips are marked billed.

Takes data from: Phone and walk-in customers, Vehicles and drivers.

Feeds into: Receivables (credit invoices), Daily cash collection.

> Tip: Contract customers still go in the Daily Ledger; trips that come through a quote go in Bookings.
> Tip: A billed trip is locked and cannot be deleted.

### Driver App

_Menu: Drivers see only this app after signing in. Office users can preview it from the Daily Trip Ledger. · Used by: Drivers (their sign-in opens nothing else). Office users only to preview._

The phone app for drivers: start and end each duty with odometer readings, allowances and charges, see bookings the office has given them, and log fuel with a receipt photo. In English or Malayalam, and it keeps working without network.

Steps:

1. Administrator: in Settings → Users, create the driver’s sign-in and link it to their driver record. In Fleet, give the driver a vehicle.
2. Driver: check the vehicle and customer at the top, enter the start km and press START. A started duty survives closing the app.
3. Driver: at the end, enter the close km, tick night or outstation bata, add tolls or parking and press FINISH. It is saved as that day’s ledger row.
4. Driver: “My bookings” lists trips allocated in Bookings for the next 3 days. At pickup press “Start this trip”, at drop “Finish this trip” with the closing km, toll and parking; the readings go on the booking.
5. Driver: “Log fuel” sends a fuel entry with a receipt photo to the office review queue.
6. Office: review and correct the day in the Daily Trip Ledger; review fuel in Fuel & Expenses.

Takes data from: Settings → Users (driver link), Fleet (assigned vehicle), Vehicle’s current contract (from the ledger), Bookings allocated to the driver.

Feeds into: Daily Trip Ledger (contract duties), Bookings (trip readings on the duty slip), Fuel & Expenses review queue.

> Tip: Booking trips need network to start and finish; contract duties can be finished offline.
> Tip: Without network, finished duties wait on the phone (orange bar) and send by themselves when it returns.
> Tip: Drivers cannot see amounts, customers’ billing details or other drivers’ trips, and cannot change days once the month is invoiced.

### Customer Logbook Approval

_Menu: Link sent to the customer · Used by: The customer’s coordinator._

The page the customer’s coordinator opens from WhatsApp to review and approve the month’s log.

Steps:

1. Review each day.
2. Approve with name and designation, or reply with corrections.

Takes data from: Daily Trip Ledger.

Feeds into: Month close (sign-off check).

### Invoices & Month Close

_Menu: Invoices → Month close · Used by: Administrator, at the end of each month._

Four steps that turn a month of ledger rows into a locked, numbered invoice: Check → Review → Issue → Send.

Steps:

1. Choose the month and the contract.
2. Check: clear everything in the red “Cannot invoice yet” box. Acknowledge odometer gaps (shared with the ledger page) and give an override reason if the contract is waiting for renewal.
3. Review: open “Why this amount?” and use Preview PDF to see exactly what will be printed.
4. Issue: set the invoice date and confirm. The number is assigned and the month is locked.
5. Send: download the PDF (Save as PDF in the print dialog) and share it on WhatsApp.

Takes data from: Daily Trip Ledger, Contract terms or rate card, Customer and billing entity, Invoice template.

Feeds into: Receivables, Reports, Customer statement.

> Tip: If “Proceed” is greyed out, the red box lists every reason.
> Tip: One-off jobs and non-regular customers: use “+ New Quick Invoice” in the menu. A one-time customer is billed on that invoice only and is not added to the customer list, contracts or the ledger.
> Tip: Booked trips are billed from Bookings → Issue invoice, which opens Quick Invoice already filled in.

### Receivables & Payments

_Menu: Invoices → Receivables · Used by: Accounts and the administrator._

Every issued invoice (contract, Quick and booking invoices) and what is still owed: record payments and TDS, issue credit or debit notes, send reminders and print statements.

Steps:

1. Filter by status to see overdue invoices.
2. Record a payment (with TDS if deducted) against an invoice. For a booking paid partly in advance, record the advance here as a payment.
3. Use the printer button to view or download the invoice exactly as it was issued.
4. Open the Customers tab for ageing and a printable statement. One-time customers have no statement; their invoices are listed by name.

Takes data from: Issued invoices, Payments, Credit and debit notes.

Feeds into: Dashboard and bell (overdue alerts), Accounts, Reports.

### Template Builder

_Menu: Invoices → Templates · Used by: Administrator, rarely._

Columns, formulas and styling of invoice templates. Format A and Format B layouts are fixed to match the paper samples.

Steps:

1. Clone a template before changing it.
2. Use the formula tester, then preview with real ledger data.

Takes data from: Ledger fields and calculation outputs.

Feeds into: Month close.

### Customers & Contracts

_Menu: Customers · Used by: Administrator, when a customer signs, renews or changes rates._

Customer records and their contracts: pricing model, billing format, validity, and dated versions of rates.

Steps:

1. Search the list by name, phone, GSTIN, email or city before adding someone new.
2. For individuals and groups you can mark “Usual travel”: Transfer (simple taxi) or Tourist (Temples, Sightseeing or Both).
3. Add the customer: legal name, type (including Group), address with state and country, GSTIN/PAN and payment terms (days). If the name, phone, GSTIN or email matches an existing customer, you are asked before a second record is made.
4. Create the contract: billing entity, monthly (Format A) or per-trip (Format B), and validity dates.
5. Use Manage contract to renew (new dated terms), revise rates from a date, or close it.

Takes data from: Accepted quotes (long-term).

Feeds into: Ledger, Month close, Receivables, Notifications (contract expiry).

> Tip: A month that no terms version covers cannot be invoiced, so renew before the month ends.

### Customer Enquiries

_Menu: Customers → Enquiries · Used by: Front office / sales._

Record every incoming request (phone, WhatsApp, agent) before pricing it.

Steps:

1. Log who asked: name, phone, contact person, email and the region / location, plus the sales source, dates, places and the vehicle needed.
2. Choose the Service: Taxi / transfer, Day trip, Tour package, Contract or Other. A tour package also asks for nights, adults, children and hotel category. Filter the list by service.
3. Future work (a group next February, a room booking) goes here first. For rooms, activities or a package choose Service “Tour package”; give adults, rooms and the travel dates.
4. “Upcoming, by travel date” lists what is still to come, soonest first.
5. Press “Create quote” to carry the details (including region and contact person) into the Quote Builder. Transport is optional: price only what you are providing.

Takes data from: Phone, WhatsApp, agents and walk-ins.

Feeds into: Quote Builder, Lost-quote report.

### Quote Builder

_Menu: Customers → Quotes · Used by: Sales._

Price a trip or package section by section, preview the document and track its status (sent, viewed, accepted, rejected, expired).

Steps:

1. Pick the customer type (Individual, Group, Agent, Company, Long-term, Hotel). It decides which sections appear.
2. Pick the Service. Tour package is handled separately: only a tour package shows stay, food and activities, and its saved quote points you to the day-by-day itinerary. Taxi and day trips are vehicle work only.
3. For agent quotes, the agent’s contact person, position, phone and email are kept for the office only. They never appear on the quote sent to the customer.
4. Fill vehicle and tariff. Enter a “Daily minimum ₹” if the vehicle must earn at least that much per day.
5. For a tour package add stay, food and activities. Under “Tour guide & other items” add a guide, tickets, boat ride or any other priced item.
6. Save and send. Mark it accepted to create a booking, or a contract for long-term hire.

Takes data from: Enquiries, Tariffs and rate cards, Activity master.

Feeds into: Bookings, Contracts (long-term), Lost-quote report.

### Itinerary Builder

_Menu: Customers → Itinerary Builder · Used by: Sales._

Write a beautiful day-by-day itinerary with Claude: fill in the trip, copy one message to claude.ai, paste the reply back. All your saved itineraries are listed here.

Steps:

1. The page opens on your saved itineraries. Search by title, number, place or tag. Press Open to edit one, Duplicate to copy it, or Mark as template to keep it as a starting point. Only an admin can Delete.
2. Press New itinerary and choose how to start: a form, free text, an existing quote, or a copy of an earlier itinerary. On a saved quote you can also press Create itinerary from this quote.
3. Fill in the trip details. Never type customer phone numbers or emails; the app warns you if you do.
4. Press Copy for Claude, open claude.ai, paste and press Enter.
5. When Claude finishes, press Copy on its code box and paste the reply back here. The itinerary is saved.
6. Check it, click any text to change it, use Edit with AI to let Claude rewrite a part, then press Save changes.
7. Share it: Print / Save PDF, WhatsApp or Email. Press Mark sent once it has gone to the guest.

Takes data from: Quotes.

Feeds into: Quotes (linked itineraries).

> Tip: If Claude stops early, use Copy continue prompt and paste the new reply.
> Tip: Prices never belong in an itinerary; use Remove prices if Claude adds any.
> Tip: Press Ctrl+K and type a place, title or number to jump straight to an itinerary.

### Bookings

_Menu: Customers → Bookings · Used by: Dispatch and accounts._

Confirmed one-off trips: allocate a vehicle and a verified driver, follow the trip as the driver starts and finishes it, then bill it.

Steps:

1. Press “Assign vehicle” and choose the vehicle and an Active driver. Caution flags warn, avoid flags block unless overridden with a reason.
2. Optional: issue a duty slip with the reporting time and passenger.
3. The trip appears in the driver’s app under My bookings (next 3 days). The driver presses Start and Finish; the status moves to running and completed, and the km and hours appear under the status.
4. Press “Issue invoice”: Quick Invoice opens with the customer, the quote lines, the trip readings and toll/parking filled in. Check, add any extra km, and issue.
5. The booking then shows its invoice number. Record any advance as a payment in Receivables.

Takes data from: Accepted quotes, Fleet (vehicles and verified drivers), Driver app (trip readings).

Feeds into: Trip planning & duty slips, Driver app (My bookings), Quick invoice → Receivables.

> Tip: The bell warns about bookings within two days that still have no vehicle.
> Tip: Billing does not change the trip status, so a trip invoiced in advance still shows on the driver’s phone.

### Trip Planning & Dispatch

_Menu: Customers → Trip planning · Used by: Dispatch._

See upcoming bookings by date with their driver–vehicle pairing and duty slips.

Steps:

1. Review upcoming bookings by date.
2. Confirm the driver–vehicle pairing (change it in Bookings) and print or share the duty slip.

Takes data from: Bookings, Vehicles and drivers.

Feeds into: Driver app (My bookings), Duty slips.

### Fleet & Drivers

_Menu: Fleet & Drivers · Used by: Fleet manager (administrator or staff)._

Vehicles, drivers and vendors: documents, expiry dates, verification, pay and which vehicle each driver drives.

Steps:

1. Use the search box to find a vehicle, driver or vendor by number, name, phone, licence or feature.
2. Maintenance, repairs, tyres and other vehicle bills: Fleet & Drivers → Compliance Calendar → “Add maintenance / repair cost”. The “Maintenance & costs” tab lists them with a total; search a vehicle to see its cost.
3. Vehicles and vendors are Permanent or On call. Use the All / Permanent / On call switch next to the search box.
4. Add vehicles with registration, type, seats, fuel (including CNG + Petrol), features (AC / Non-AC, push-back seats, mic, Bluetooth, extra seats…), ownership and document expiry dates, including GPS and speed governor. On-call vehicles skip EMI and service details. A registration number already in the fleet is refused.
5. Open a saved vehicle to add photos for sales. Photos are made smaller automatically; download them or share them from a phone (WhatsApp etc.).
6. KM gap warning (default 15 km): the ledger flags a day whose opening km is more than this far from the previous day’s closing km, so missing or private runs are noticed. Change it per vehicle.
7. Onboard drivers with licence, ID and police clearance, as many phone numbers as needed, and an emergency contact (name, relationship, phone). Give them a vehicle (assigned vehicle for permanent drivers, owned or hired, or vehicle driving for temporary and vendor drivers) and pay (monthly salary, or day rate and a waiting bata for days they come in and get no trip).
8. Permanent drivers can be paid “minimum salary or % of customer amount, whichever is higher” (e.g. 20–25%). Temporary drivers can be paid a % of each trip with a minimum per trip. Set trip incentives and the usual rate for other work in the same form.
9. To move a driver from temporary to permanent (or back), open the driver and pick the other type. History, documents and flags stay with the driver.
10. Press “Documents cleared — activate” once checks are done; only Active drivers can be allocated to trips. A temporary driver can be saved before the checks; an administrator may use “Approve anyway…” with a written reason.
11. Same phone or licence number as another driver asks before saving a second record.
12. Each driver card shows the vehicle, pay, licence expiry and whether a driver-app sign-in is set up.
13. Add vendors who supply vehicles or drivers, with as many phone numbers as needed. Permanent vendors need contact details only. For on-call vendors record the agreed terms: one rate for the whole job, or a rate plus extras (extra km rate, toll, parking). Every term is optional.
14. When picking a vendor for a vehicle, type a name or part of a phone number to narrow the list.
15. Vehicle lists lead with the model: type “Ertiga” (or the number) to pick one.
16. A vendor can have several areas of operation (city, state, country) and special notes. “Block this vendor” needs a reason; their vehicles and drivers then cannot be picked for new trips or bookings.
17. Someone who drives their own vehicle: use “Add driver-cum-owner” to create the vendor, vehicle and driver together. Then open the driver to check documents.
18. A driver’s emergency contact can have two mobile numbers.

Takes data from: Vendor agreements.

Feeds into: Ledger, Bookings, Driver app (vehicle shown), Compliance calendar, Staff & attendance, Fuel expenses.

> Tip: A driver without a vehicle sees “call the office” in the driver app and cannot log duties.
> Tip: Giving a vehicle already used by another active driver asks you to confirm.
> Tip: If a save is refused, the reason is shown in red and nothing is half-saved.

### Fleet Compliance Calendar

_Menu: Fleet → Compliance · Used by: Fleet manager, weekly._

Expiry alerts for RC, insurance, pollution, permit and fitness, plus service schedules.

Steps:

1. Filter by severity and renew anything red first.
2. Enter missing document dates in Fleet & Drivers so they can be tracked.

Takes data from: Vehicle and driver documents.

Feeds into: Dashboard and bell.

### Staff & Attendance

_Menu: Fleet → Staff & Attendance · Used by: Office staff daily; the administrator at month end._

Daily driver attendance, a monthly register, salary advances and the month’s salary settlement.

Steps:

1. Daily: pick the date, press “Fill from ledger” to pre-mark drivers who worked, then correct and save.
2. Register: check the month grid for gaps.
3. Advances: record money paid ahead of salary.
4. Daily: enter any incentive (e.g. guest activity commission) and extra work (washing, errands) for each driver, each with what it was for and the amount. Mark “Waiting (no trip)” for a driver who came in and got no duty.
5. Settlement: review pay, incentives, commission, other work and deductions per driver, then press “Settle month”. Permanent drivers on percentage pay get the minimum salary or their share of what customers paid, whichever is higher. Temporary drivers on percentage pay get their share of each booking (with the minimum per trip).

Takes data from: Daily Trip Ledger, Driver pay settings.

Feeds into: Accounts (salary paid).

### Driver Expenses & Fuel

_Menu: Fleet → Expenses · Used by: Accounts._

Review fuel and expense entries, including fuel drivers log from their app with a receipt photo; entries outside normal mileage or amount are flagged for checking.

Steps:

1. Open the pending queue.
2. Approve or reject each entry, with a note for rejections.

Takes data from: Driver app, Office entry.

Feeds into: Reports (vehicle costs), Accounts.

### Internal Notes & Flags

_Menu: More → Flags · Used by: Everyone in the office._

Staff-only caution notes on customers, drivers, vehicles and vendors, never shown to customers.

Steps:

1. Pick the record, choose a severity (info, caution, avoid) and write the instruction.
2. Set a review period so old flags come back up for review.

Takes data from: Staff experience.

Feeds into: Month close (shown during the Check step), Bookings and allocation.

### Accounts & EMI

_Menu: More → Accounts · Used by: Accounts._

Cash and bank entries and the vehicle EMI schedule.

Steps:

1. Record cash in and out with a category.
2. Check upcoming EMIs per vehicle.

Takes data from: Payments, Expenses, Salary settlements.

Feeds into: Reports.

### Financial & Fleet Reports

_Menu: More → Reports · Used by: Owner and administrator._

Month-wise revenue, collections, TDS, vehicle profitability, contract margins and utilisation.

Steps:

1. Pick the month.
2. Compare revenue against fuel and EMI costs per vehicle and per contract.

Takes data from: Invoices, Payments, Ledger km, Fuel expenses, EMIs.

Feeds into: Decisions on pricing and renewals.

### Settings & Module Registry

_Menu: More & Settings → Settings · Used by: Administrator._

Rules and thresholds, tags, billing entities, users, number series, taxes, tariffs and modules.

Steps:

1. Go-live checklist: finish every item before real billing.
2. Rules: odometer gap threshold, maximum daily hours, and whether customer sign-off is mandatory.
3. Users: invite staff and drivers. Every sign-in needs a user record here; a sign-in without one sees “Your account is not set up yet” and cannot open data. A driver sign-in must be linked to the driver’s record (Driver record picker), or the driver app cannot show their work.
4. Modules: switch whole areas of the app on or off.
5. The first-run setup wizard can be opened from here at any time; it no longer opens by itself.

Feeds into: Anomaly checks, Month close gates, Taxes and numbering, Menu, Driver app (driver link).

### Billing Entities

_Menu: Settings → Billing entities · Used by: Administrator, once at setup._

The companies invoices are raised by: letterhead, PAN, GSTIN, bank and UPI details, rounding.

Steps:

1. Fill every field printed on invoices.
2. Choose the active entity from the selector at the top of every page.

Feeds into: Every invoice and quote.

## Driver app guide

This app is only for your duties. What you save here goes straight to the office trip ledger, and the office bills the customer from it.

### How the driver app connects to the office

- Settings → Users: an administrator creates the driver’s sign-in and links it to the driver record. Drivers only ever see the driver app.
- Fleet → Drivers: the driver’s assigned vehicle decides which vehicle the app shows.
- Daily Trip Ledger: each finished duty becomes that day’s row for the vehicle’s current contract. The office reviews and corrects it there.
- Trip Planning / Bookings: bookings allocated to the driver appear in the app for the next few days (without amounts). The driver starts and finishes them there; the readings fill the booking’s duty slip, show in Bookings, and toll/parking and km go onto the booking’s invoice.
- Fuel & Expenses: fuel logged in the app goes to the office review queue with its receipt photo.
- Month close: once a month is invoiced the ledger days are locked and the driver can no longer change them.

### Driver: Signing in

- Sign in with the email the office gave you. You will only ever see this driver app.
- If it says your sign-in is not linked to a driver, call the office: they link it in Settings → Users.
- Add the app to your home screen from the browser menu (“Add to Home screen”) so it opens like an app.

### Driver: Every duty

- Check the vehicle number and customer at the top. If they are wrong, call the office before starting.
- Start: enter the odometer reading shown on the meter (it is filled in from your last duty — correct it if needed), then press START.
- The app remembers a started duty even if you close it or the phone restarts.
- End: enter the closing odometer, tick night or outstation bata if it applies, add tolls or parking paid, and press FINISH.
- Take a photo of the odometer when you can. It helps the office if the customer questions the kilometres.
- A duty that ends after midnight is saved on the day it started.

### Driver: Bookings from the office

- Trips the office has given you for the next few days are listed under “My bookings”, with pickup time, place and customer phone.
- Tap the phone number to call the customer. Changes to a booking are made by the office; call them if something is wrong.
- At pickup press “Start this trip” and enter the odometer. At drop press “Finish this trip”, enter the closing odometer, any toll or parking, and a note. The office sees the km and hours on the booking and bills from them.
- Booking trips are recorded on the booking, not on the monthly contract duty above.

### Driver: Fuel

- After filling fuel, press “Log fuel”, enter the odometer, litres and rate, and take a photo of the receipt.
- The office checks each entry against the vehicle’s mileage before paying it back.

### Driver: No network?

- You can still finish a duty. It is kept on the phone and an orange bar shows how many are waiting.
- They are sent by themselves when the network returns, or press “Sync” on the orange bar.
- Do not clear the browser data or uninstall the app while trips are waiting.

### Driver: Mistakes

- Once saved you cannot edit a duty from the phone. Call the office and they will correct it in the ledger.
- After the month is billed, the office locks it and nobody can change those days.

The same guide is in Malayalam inside the driver app (Help button).

## Glossary

- **Duty hours** — Hours a day that are included in the contract price (for example 12 h). Time beyond this on a working day is billed as extra hours.
- **Extra / additional hours** — Clock time beyond the daily duty hours. It is stored in minutes, so 9:45 means 9 h 45 min (585 min), not 9.45 h, and billed at the contract’s rate per extra hour.
- **Minimum / included KM** — Kilometres covered by the fixed monthly amount (for example 3,000 km). Only the kilometres above this are billed as extra KM.
- **Extra KM** — Total kilometres used in the month minus the included kilometres, billed at the contract’s rate per extra km.
- **Day status** — RUN = the car worked, SUBSTITUTE = another car or driver covered the day, SUNDAY / HOLIDAY / LEAVE / NOT RUN = no duty. Only RUN and SUBSTITUTE days count as working days.
- **Night bata** — Fixed allowance for a duty that runs into the night. It is billed per day ticked in the ledger at the contract’s night-bata rate.
- **Outstation bata** — Allowance for a day the vehicle travelled outside the city. It is billed per day ticked at the contract’s outstation rate.
- **Airport tax / toll / permit** — Charges paid on the trip and billed at actuals: the exact amount entered in the ledger is added to the invoice.
- **Format A (monthly)** — One-line monthly invoice: fixed amount for the included km and days, plus extra hours, extra km and allowances. Used for long-term vehicle hire (for example VTL).
- **Format B (itemised)** — Per-trip invoice: one line per trip with the package rate, additional hours and km, and extras. Used for schools, events and occasional hire.
- **Contract terms (versions)** — Rates are stored as dated versions. Each month is priced with the version in force that month, so a renewal never changes old invoices. A month with no version in force cannot be invoiced.
- **Rate card** — Package price for per-trip contracts: base amount, included hours and km, and rates for additional hours and km, per vehicle type.
- **Match old spreadsheet** — The old Excel sheet multiplied 9:45 as if it were 9.45 hours. Tick this only to reproduce an old paper invoice exactly. Normal invoices use minute-accurate hours.
- **Admin override** — A typed reason that lets an administrator invoice despite a soft problem, such as a contract waiting for renewal. The reason is stored permanently with the invoice and in the audit log.
- **Customer sign-off** — The customer’s coordinator approves the month’s ledger through a link sent on WhatsApp. Settings → Rules decides whether it is optional (a warning) or mandatory (a blocker).
- **Issue & lock** — Issuing takes the next gap-free number for the billing entity, saves a frozen copy of the invoice and locks that month’s ledger rows. A locked invoice can only be cancelled (the number stays used) or adjusted with a credit or debit note.
- **One invoice per contract per month** — A contract can have only one live invoice for a period. To correct one, cancel it in Receivables, or issue a credit or debit note, then issue again.
- **TDS** — Tax deducted at source by the customer. It counts towards settling the invoice, so Paid + TDS is what reduces the balance due.
- **Credit / debit note** — A correction to an issued invoice without changing it. A credit note lowers what the customer owes; a debit note raises it.
- **Odometer (KM) gap** — The day’s starting km does not match the previous day’s closing km by more than the vehicle’s threshold (15 km unless changed in Fleet). It usually means a run that was not logged, a wrong reading or private use. Check it, then acknowledge it, before invoicing.
- **Internal flag** — A staff-only caution note on a customer, driver, vehicle or vendor. Flags are never printed on invoices, quotes or anything a customer sees.
- **Attendance status** — Present = full day, Half day = half pay, Leave and Absent = unpaid for permanent staff, Waiting (no trip) = came in but got no trip. Temporary and vendor drivers are paid only for days worked, and get the waiting bata (if set) for a waiting day instead of the day rate.
- **Day rate** — Pay per day worked for temporary or vendor-supplied drivers. Permanent drivers use a monthly salary instead.
- **Percentage pay** — A driver can be paid a share (e.g. 20–25%) of each trip’s amount instead of salary or day rate, never less than the minimum per trip. Set it in Fleet → Drivers; the booking list shows the driver’s pay and the month’s settlement adds it up.
- **Approve anyway** — An administrator can let a temporary or vendor driver work before the documents are cleared. A reason is required and is kept on the driver’s record with the name and date.
- **Daily minimum** — For tour packages and vehicle quotes: the vehicle charge is never less than this amount × the number of days. If the kilometres and hours come to less, the difference is added as a “Daily minimum” line.
- **Salary advance** — Money paid to a driver ahead of salary. Outstanding advances are deducted when the month is settled, then marked recovered.
- **Billing entity** — The company the invoice is raised by (letterhead, PAN, GSTIN, bank account and number series). Each contract belongs to one entity.
- **One-time customer** — Someone billed once through Quick invoice. Their name, phone and address are kept on that invoice only, so they are not added to the customer list, contracts or the trip ledger. Pick “New + save to list” if they will come back.
- **Quote sections** — Which parts of a quote appear (vehicle, stay, food, activities, guide) depends on the customer type: a corporate transfer needs only the vehicle, a tour package needs all of them.
- **Acknowledged gap** — An odometer gap or other ledger warning the office has checked and accepted. Acknowledging it on the ledger page or in month close clears it on both, for every office user, and records who did it.
- **Duty slip** — The record of one booking trip: reporting time and place, vehicle and driver, and the start and close km and time. The driver fills the readings from the driver app; the office sees them on the booking and they go onto its invoice.
- **Booking invoice** — A Quick invoice issued from a booking: customer, quote lines, trip readings and toll/parking are filled in for you. Once issued, the booking shows the invoice number and cannot be billed again.
- **Driver sign-in link** — The connection between a user’s sign-in (Settings → Users) and a driver record (Fleet). Without it the driver app cannot show the driver’s vehicle, bookings or duties.
- **Driver verification** — A driver can be assigned to trips only after licence and ID checks are marked verified. There are no validity dates: a registered driver can be given duties whenever one is available.

## Getting help in the app

- Hover over or tab to an ⓘ icon to read what a field means.
- The ? button at the top right opens this page’s guide, the glossary and this document.
- Turn on **Guide mode** to show a guide at the top of every page and highlight the ⓘ icons.
- **Take the tour** walks through the menu, header and the current page.
