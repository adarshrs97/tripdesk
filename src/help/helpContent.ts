/**
 * Single source of help text for the app: page guides, glossary tooltips, the guided tour and the
 * downloadable Help & About document are all built from this file, so they never disagree.
 */
import type { ViewId } from '../types';

export interface PageHelp {
  title: string;
  /** Where it sits in the menu */
  menu: string;
  /** One-line purpose, shown statically in guide mode */
  summary: string;
  /** Who normally uses it */
  who: string;
  /** Typical steps */
  steps: string[];
  /** Where its data comes from and goes to */
  feedsFrom: string[];
  feedsInto: string[];
  tips?: string[];
  /** Glossary terms relevant to the page */
  terms?: GlossaryKey[];
}

export const GLOSSARY = {
  dutyHours: {
    term: 'Duty hours',
    text: 'Hours a day that are included in the contract price (for example 12 h). Time beyond this on a working day is billed as extra hours.',
  },
  extraHours: {
    term: 'Extra / additional hours',
    text: 'Clock time beyond the daily duty hours. It is stored in minutes, so 9:45 means 9 h 45 min (585 min), not 9.45 h, and billed at the contract’s rate per extra hour.',
  },
  minimumKm: {
    term: 'Minimum / included KM',
    text: 'Kilometres covered by the fixed monthly amount (for example 3,000 km). Only the kilometres above this are billed as extra KM.',
  },
  extraKm: {
    term: 'Extra KM',
    text: 'Total kilometres used in the month minus the included kilometres, billed at the contract’s rate per extra km.',
  },
  dayStatus: {
    term: 'Day status',
    text: 'RUN = the car worked, SUBSTITUTE = another car or driver covered the day, SUNDAY / HOLIDAY / LEAVE / NOT RUN = no duty. Only RUN and SUBSTITUTE days count as working days.',
  },
  nightBata: {
    term: 'Night bata',
    text: 'Fixed allowance for a duty that runs into the night. It is billed per day ticked in the ledger at the contract’s night-bata rate.',
  },
  outstationBata: {
    term: 'Outstation bata',
    text: 'Allowance for a day the vehicle travelled outside the city. It is billed per day ticked at the contract’s outstation rate.',
  },
  airportTax: {
    term: 'Airport tax / toll / permit',
    text: 'Charges paid on the trip and billed at actuals: the exact amount entered in the ledger is added to the invoice.',
  },
  formatA: {
    term: 'Format A (monthly)',
    text: 'One-line monthly invoice: fixed amount for the included km and days, plus extra hours, extra km and allowances. Used for long-term vehicle hire (for example VTL).',
  },
  formatB: {
    term: 'Format B (itemised)',
    text: 'Per-trip invoice: one line per trip with the package rate, additional hours and km, and extras. Used for schools, events and occasional hire.',
  },
  contractTerms: {
    term: 'Contract terms (versions)',
    text: 'Rates are stored as dated versions. Each month is priced with the version in force that month, so a renewal never changes old invoices. A month with no version in force cannot be invoiced.',
  },
  rateCard: {
    term: 'Rate card',
    text: 'Package price for per-trip contracts: base amount, included hours and km, and rates for additional hours and km, per vehicle type.',
  },
  legacyMode: {
    term: 'Match old spreadsheet',
    text: 'The old Excel sheet multiplied 9:45 as if it were 9.45 hours. Tick this only to reproduce an old paper invoice exactly. Normal invoices use minute-accurate hours.',
  },
  adminOverride: {
    term: 'Admin override',
    text: 'A typed reason that lets an administrator invoice despite a soft problem, such as a contract waiting for renewal. The reason is stored permanently with the invoice and in the audit log.',
  },
  customerSignOff: {
    term: 'Customer sign-off',
    text: 'The customer’s coordinator approves the month’s ledger through a link sent on WhatsApp. Settings → Rules decides whether it is optional (a warning) or mandatory (a blocker).',
  },
  invoiceLock: {
    term: 'Issue & lock',
    text: 'Issuing takes the next gap-free number for the billing entity, saves a frozen copy of the invoice and locks that month’s ledger rows. A locked invoice can only be cancelled (the number stays used) or adjusted with a credit or debit note.',
  },
  oneInvoicePerMonth: {
    term: 'One invoice per contract per month',
    text: 'A contract can have only one live invoice for a period. To correct one, cancel it in Receivables, or issue a credit or debit note, then issue again.',
  },
  tds: {
    term: 'TDS',
    text: 'Tax deducted at source by the customer. It counts towards settling the invoice, so Paid + TDS is what reduces the balance due.',
  },
  creditDebitNote: {
    term: 'Credit / debit note',
    text: 'A correction to an issued invoice without changing it. A credit note lowers what the customer owes; a debit note raises it.',
  },
  kmGap: {
    term: 'Odometer (KM) gap',
    text: 'The day’s starting km does not match the previous day’s closing km by more than the vehicle’s threshold (15 km unless changed in Fleet). It usually means a run that was not logged, a wrong reading or private use. Check it, then acknowledge it, before invoicing.',
  },
  internalFlag: {
    term: 'Internal flag',
    text: 'A staff-only caution note on a customer, driver, vehicle or vendor. Flags are never printed on invoices, quotes or anything a customer sees.',
  },
  attendanceStatus: {
    term: 'Attendance status',
    text: 'Present = full day, Half day = half pay, Leave and Absent = unpaid for permanent staff, Waiting (no trip) = came in but got no trip. Temporary and vendor drivers are paid only for days worked, and get the waiting bata (if set) for a waiting day instead of the day rate.',
  },
  dayRate: {
    term: 'Day rate',
    text: 'Pay per day worked for temporary or vendor-supplied drivers. Permanent drivers use a monthly salary instead.',
  },
  driverPayPercent: {
    term: 'Percentage pay',
    text: 'A driver can be paid a share (e.g. 20–25%) of each trip’s amount instead of salary or day rate, never less than the minimum per trip. Set it in Fleet → Drivers; the booking list shows the driver’s pay and the month’s settlement adds it up.',
  },
  approveAnyway: {
    term: 'Approve anyway',
    text: 'An administrator can let a temporary or vendor driver work before the documents are cleared. A reason is required and is kept on the driver’s record with the name and date.',
  },
  dailyMinimum: {
    term: 'Daily minimum',
    text: 'For tour packages and vehicle quotes: the vehicle charge is never less than this amount × the number of days. If the kilometres and hours come to less, the difference is added as a “Daily minimum” line.',
  },
  salaryAdvance: {
    term: 'Salary advance',
    text: 'Money paid to a driver ahead of salary. Outstanding advances are deducted when the month is settled, then marked recovered.',
  },
  billingEntity: {
    term: 'Billing entity',
    text: 'The company the invoice is raised by (letterhead, PAN, GSTIN, bank account and number series). Each contract belongs to one entity.',
  },
  oneTimeCustomer: {
    term: 'One-time customer',
    text: 'Someone billed once through Quick invoice. Their name, phone and address are kept on that invoice only, so they are not added to the customer list, contracts or the trip ledger. Pick “New + save to list” if they will come back.',
  },
  quoteSections: {
    term: 'Quote sections',
    text: 'Which parts of a quote appear (vehicle, stay, food, activities, guide) depends on the customer type: a corporate transfer needs only the vehicle, a tour package needs all of them.',
  },
  kmGapAck: {
    term: 'Acknowledged gap',
    text: 'An odometer gap or other ledger warning the office has checked and accepted. Acknowledging it on the ledger page or in month close clears it on both, for every office user, and records who did it.',
  },
  dutySlip: {
    term: 'Duty slip',
    text: 'The record of one booking trip: reporting time and place, vehicle and driver, and the start and close km and time. The driver fills the readings from the driver app; the office sees them on the booking and they go onto its invoice.',
  },
  bookingInvoice: {
    term: 'Booking invoice',
    text: 'A Quick invoice issued from a booking: customer, quote lines, trip readings and toll/parking are filled in for you. Once issued, the booking shows the invoice number and cannot be billed again.',
  },
  driverLink: {
    term: 'Driver sign-in link',
    text: 'The connection between a user’s sign-in (Settings → Users) and a driver record (Fleet). Without it the driver app cannot show the driver’s vehicle, bookings or duties.',
  },
  driverVerification: {
    term: 'Driver verification',
    text: 'A driver can be assigned to trips only after licence and ID checks are marked verified. There are no validity dates: a registered driver can be given duties whenever one is available.',
  },
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;

export const PAGE_HELP: Record<ViewId, PageHelp> = {
  dashboard: {
    title: 'Operational Dashboard',
    menu: 'Home',
    summary: 'Your start page: today’s numbers, contracts in force and the list of things that need attention.',
    who: 'Everyone in the office, every morning.',
    steps: [
      'Read “Needs your attention”: each item links straight to the page that fixes it.',
      'Check the contract cards for rates and validity.',
      'Use Quick invoice for one-off jobs that have no contract.',
    ],
    feedsFrom: ['Invoices and payments', 'Contracts', 'Ledger anomalies', 'Fleet and driver documents', 'Quotes and bookings'],
    feedsInto: ['Every other page, through the attention links'],
    tips: ['The bell at the top right shows the same alerts and remembers which ones you have read.'],
  },
  dailytrips: {
    title: 'Daily Trips (loose / on-call)',
    menu: 'Trip Ledger → Daily Trips (loose)',
    summary: 'Record the loose trips you run every day outside contracts and quotes: who, which vehicle and driver, km, amount, and whether it was paid in cash, UPI or on credit.',
    who: 'Office staff, through the day.',
    steps: [
      'Pick the date (today by default) and press “Add trip”.',
      'Type the customer: pick a saved customer from the list, or type a walk-in name and phone.',
      'Choose the vehicle (type the model, e.g. “Ertiga”, or the number; its regular driver is filled in), the places, times, start and close km, the amount, and any toll and parking paid by the customer.',
      'Under “Our side” enter our cost and any commission paid. Margin = trip amount − cost − commission (toll and parking are left out). These never appear on an invoice.',
      'If the trip looks like one already entered that day (same vehicle and starting km or time, or same customer and route), you are asked before a second one is saved.',
      'Choose Cash, UPI or Credit. Credit needs a saved customer.',
      'To find a trip from any date, type in “Search all dates” (customer, phone, place, vehicle, driver or date). “Upcoming trips” lists trips dated after today. Press a date to open that day.',
      'Cash and UPI: tick “Collected” when the office has the money, or press “Mark collected” for a driver under “Cash & UPI to collect”.',
      'Credit: unbilled trips build up per customer under “Credit trips not yet billed”. Press “Bill these trips” to make one invoice (one line per trip, plus toll & parking). It then appears in Receivables and the trips are marked billed.',
    ],
    feedsFrom: ['Phone and walk-in customers', 'Vehicles and drivers'],
    feedsInto: ['Receivables (credit invoices)', 'Daily cash collection'],
    tips: [
      'Contract customers still go in the Daily Ledger; trips that come through a quote go in Bookings.',
      'A billed trip is locked and cannot be deleted.',
    ],
  },
  ledger: {
    title: 'Daily Trip Ledger',
    menu: 'Trip Ledger',
    summary: 'One row per day per vehicle on a contract: km, times, allowances and charges. Every contract invoice is calculated from these rows.',
    who: 'Office staff, daily or at least weekly.',
    steps: [
      'Pick the contract and the month at the top.',
      'Fill each day: day status, driver, vehicle, start and close km, start and close time, allowances and charges. Days a driver logged from the driver app are already filled in.',
      'Changes save automatically for the whole month. Check the red or amber warnings in Ledger review and acknowledge the ones that are correct.',
      'Send the approval link to the customer’s coordinator, or import last month’s Excel log book.',
    ],
    feedsFrom: ['Contracts (duty hours, rates)', 'Vehicles and drivers', 'Driver app (contract duties)', 'Excel import'],
    feedsInto: ['Month close & invoices', 'Customer sign-off', 'Staff attendance (“Fill from ledger”)', 'Driver app (which contract a vehicle is on)', 'Reports'],
    tips: [
      'A locked row belongs to an issued invoice and cannot be edited.',
      'Acknowledgements are shared with month close and every office user, so a gap cleared here no longer blocks invoicing.',
      'One-off booking trips are not recorded here; they go on the booking’s duty slip.',
    ],
    terms: ['dayStatus', 'dutyHours', 'extraHours', 'nightBata', 'outstationBata', 'airportTax', 'kmGap', 'kmGapAck'],
  },
  invoices: {
    title: 'Invoices & Month Close',
    menu: 'Invoices → Month close',
    summary: 'Four steps that turn a month of ledger rows into a locked, numbered invoice: Check → Review → Issue → Send.',
    who: 'Administrator, at the end of each month.',
    steps: [
      'Choose the month and the contract.',
      'Check: clear everything in the red “Cannot invoice yet” box. Acknowledge odometer gaps (shared with the ledger page) and give an override reason if the contract is waiting for renewal.',
      'Review: open “Why this amount?” and use Preview PDF to see exactly what will be printed.',
      'Issue: set the invoice date and confirm. The number is assigned and the month is locked.',
      'Send: download the PDF (Save as PDF in the print dialog) and share it on WhatsApp.',
    ],
    feedsFrom: ['Daily Trip Ledger', 'Contract terms or rate card', 'Customer and billing entity', 'Invoice template'],
    feedsInto: ['Receivables', 'Reports', 'Customer statement'],
    tips: [
      'If “Proceed” is greyed out, the red box lists every reason.',
      'One-off jobs and non-regular customers: use “+ New Quick Invoice” in the menu. A one-time customer is billed on that invoice only and is not added to the customer list, contracts or the ledger.',
      'Booked trips are billed from Bookings → Issue invoice, which opens Quick Invoice already filled in.',
    ],
    terms: ['formatA', 'formatB', 'contractTerms', 'legacyMode', 'adminOverride', 'customerSignOff', 'invoiceLock', 'oneInvoicePerMonth', 'oneTimeCustomer', 'kmGapAck', 'bookingInvoice'],
  },
  receivables: {
    title: 'Receivables & Payments',
    menu: 'Invoices → Receivables',
    summary: 'Every issued invoice (contract, Quick and booking invoices) and what is still owed: record payments and TDS, issue credit or debit notes, send reminders and print statements.',
    who: 'Accounts and the administrator.',
    steps: [
      'Filter by status to see overdue invoices.',
      'Record a payment (with TDS if deducted) against an invoice. For a booking paid partly in advance, record the advance here as a payment.',
      'Use the printer button to view or download the invoice exactly as it was issued.',
      'Open the Customers tab for ageing and a printable statement. One-time customers have no statement; their invoices are listed by name.',
    ],
    feedsFrom: ['Issued invoices', 'Payments', 'Credit and debit notes'],
    feedsInto: ['Dashboard and bell (overdue alerts)', 'Accounts', 'Reports'],
    terms: ['tds', 'creditDebitNote', 'invoiceLock', 'oneInvoicePerMonth', 'oneTimeCustomer', 'bookingInvoice'],
  },
  customers: {
    title: 'Customers & Contracts',
    menu: 'Customers',
    summary: 'Customer records and their contracts: pricing model, billing format, validity, and dated versions of rates.',
    who: 'Administrator, when a customer signs, renews or changes rates.',
    steps: [
      'Search the list by name, phone, GSTIN, email or city before adding someone new.',
      'For individuals and groups you can mark “Usual travel”: Transfer (simple taxi) or Tourist (Temples, Sightseeing or Both).',
      'Add the customer: legal name, type (including Group), address with state and country, GSTIN/PAN and payment terms (days). If the name, phone, GSTIN or email matches an existing customer, you are asked before a second record is made.',
      'Create the contract: billing entity, monthly (Format A) or per-trip (Format B), and validity dates.',
      'Use Manage contract to renew (new dated terms), revise rates from a date, or close it.',
    ],
    feedsFrom: ['Accepted quotes (long-term)'],
    feedsInto: ['Ledger', 'Month close', 'Receivables', 'Notifications (contract expiry)'],
    tips: ['A month that no terms version covers cannot be invoiced, so renew before the month ends.'],
    terms: ['contractTerms', 'rateCard', 'minimumKm', 'dutyHours', 'billingEntity'],
  },
  referrers: {
    title: 'Referrers & Rewards',
    menu: 'Customers → Referrers & Rewards',
    summary: 'Keep the people who send us guests but are not travel agents (hotel front office, shop staff, friends), and pay them a fixed amount or a percentage once the guest’s trip is done.',
    who: 'Office staff to record; the administrator or accounts to pay.',
    steps: [
      'Press “Add referrer”: name, hotel or company, role, phone, city, where to pay them (UPI or bank), and their usual reward: a fixed amount or a percentage.',
      'On an enquiry or quote, choose “Referred by” (it is separate from Agent). Press “Different for this guest” to give a different reward for that guest only.',
      'When the quote becomes a booking, a reward is created for it. A percentage is worked out on the quote before tax, without toll, parking and permit; you can change the amount later.',
      'The reward stays “Waiting for trip to finish” until the booking is completed: the driver closing the duty slip does this, or press “Mark completed” on the booking. Then it shows “Ready to pay”.',
      'Press “Mark paid” and enter the date, how it was paid and a reference. “Undo paid” reverses a mistake. Cancel a reward that will not be paid.',
      'The tiles show what is ready to pay, what is waiting, what was paid this month, and the total reward expense. A table shows rewards paid by month.',
      'A guest whose trip is not a booking here (for example a loose daily trip) can be rewarded with “Add reward by hand”.',
    ],
    feedsFrom: ['Enquiries and quotes (Referred by)', 'Bookings (trip completed)'],
    feedsInto: ['Reward expense by month'],
    tips: ['Changing a referrer’s usual reward does not change rewards already created.', 'Reward expense is not yet part of the Reports profit figures; use the monthly table here.'],
  },
  enquiries: {
    title: 'Customer Enquiries',
    menu: 'Customers → Enquiries',
    summary: 'Record every incoming request (phone, WhatsApp, agent) before pricing it.',
    who: 'Front office / sales.',
    steps: [
      'Log who asked: name, phone, contact person, email and the region / location, plus the sales source, dates, places and the vehicle needed.',
      'Choose the Service: Taxi / transfer, Day trip, Tour package, Contract or Other. A tour package also asks for nights, adults, children and hotel category. Filter the list by service.',
      'Future work (a group next February, a room booking) goes here first. For rooms, activities or a package choose Service “Tour package”; give adults, rooms and the travel dates.',
      '“Upcoming, by travel date” lists what is still to come, soonest first.',
      'Press “Create quote” to carry the details (including region and contact person) into the Quote Builder. Transport is optional: price only what you are providing.',
    ],
    feedsFrom: ['Phone, WhatsApp, agents and walk-ins'],
    feedsInto: ['Quote Builder', 'Lost-quote report'],
  },
  quotes: {
    title: 'Quote Builder',
    menu: 'Customers → Quotes',
    summary: 'Price a trip or package section by section, preview the document and track its status (sent, viewed, accepted, rejected, expired).',
    who: 'Sales.',
    steps: [
      'Pick the customer type (Individual, Group, Agent, Company, Long-term, Hotel). It decides which sections appear.',
      'Pick the Service. Tour package is handled separately: only a tour package shows stay, food and activities, and its saved quote points you to the day-by-day itinerary. Taxi and day trips are vehicle work only.',
      'For agent quotes, the agent’s contact person, position, phone and email are kept for the office only. They never appear on the quote sent to the customer.',
      'Fill vehicle and tariff. Enter a “Daily minimum ₹” if the vehicle must earn at least that much per day.',
      'For a tour package add stay, food and activities. Under “Tour guide & other items” add a guide, tickets, boat ride or any other priced item.',
      'Save and send. Mark it accepted to create a booking, or a contract for long-term hire.',
    ],
    feedsFrom: ['Enquiries', 'Tariffs and rate cards', 'Activity master'],
    feedsInto: ['Bookings', 'Contracts (long-term)', 'Lost-quote report'],
    terms: ['quoteSections', 'rateCard', 'dailyMinimum'],
  },
  itineraries: {
    title: 'Itinerary Builder',
    menu: 'Customers → Itinerary Builder',
    summary: 'Write a beautiful day-by-day itinerary with Claude: fill in the trip, copy one message to claude.ai, paste the reply back. All your saved itineraries are listed here.',
    who: 'Sales.',
    steps: [
      'The page opens on your saved itineraries. Search by title, number, place or tag. Press Open to edit one, Duplicate to copy it, or Mark as template to keep it as a starting point. Only an admin can Delete.',
      'Press New itinerary and choose how to start: a form, free text, an existing quote, or a copy of an earlier itinerary. On a saved quote you can also press Create itinerary from this quote.',
      'Fill in the trip details. Never type customer phone numbers or emails; the app warns you if you do.',
      'Press Copy for Claude, open claude.ai, paste and press Enter.',
      'When Claude finishes, press Copy on its code box and paste the reply back here. The itinerary is saved.',
      'Check it, click any text to change it, use Edit with AI to let Claude rewrite a part, then press Save changes.',
      'Share it: Print / Save PDF, WhatsApp or Email. Press Mark sent once it has gone to the guest.',
    ],
    feedsFrom: ['Quotes'],
    feedsInto: ['Quotes (linked itineraries)'],
    tips: ['If Claude stops early, use Copy continue prompt and paste the new reply.', 'Prices never belong in an itinerary; use Remove prices if Claude adds any.', 'Press Ctrl+K and type a place, title or number to jump straight to an itinerary.'],
  },
  bookings: {
    title: 'Bookings',
    menu: 'Customers → Bookings',
    summary: 'Confirmed one-off trips: allocate a vehicle and a verified driver, follow the trip as the driver starts and finishes it, then bill it.',
    who: 'Dispatch and accounts.',
    steps: [
      'Press “Assign vehicle” and choose the vehicle and an Active driver. Caution flags warn, avoid flags block unless overridden with a reason.',
      'Optional: issue a duty slip with the reporting time and passenger.',
      'The trip appears in the driver’s app under My bookings (next 3 days). The driver presses Start and Finish; the status moves to running and completed, and the km and hours appear under the status.',
      'Press “Issue invoice”: Quick Invoice opens with the customer, the quote lines, the trip readings and toll/parking filled in. Check, add any extra km, and issue.',
      'The booking then shows its invoice number. Record any advance as a payment in Receivables.',
    ],
    feedsFrom: ['Accepted quotes', 'Fleet (vehicles and verified drivers)', 'Driver app (trip readings)'],
    feedsInto: ['Trip planning & duty slips', 'Driver app (My bookings)', 'Quick invoice → Receivables'],
    tips: [
      'The bell warns about bookings within two days that still have no vehicle.',
      'Billing does not change the trip status, so a trip invoiced in advance still shows on the driver’s phone.',
    ],
    terms: ['driverVerification', 'dutySlip', 'bookingInvoice', 'oneTimeCustomer'],
  },
  tripplanning: {
    title: 'Trip Planning & Dispatch',
    menu: 'Customers → Trip planning',
    summary: 'See upcoming bookings by date with their driver–vehicle pairing and duty slips.',
    who: 'Dispatch.',
    steps: ['Review upcoming bookings by date.', 'Confirm the driver–vehicle pairing (change it in Bookings) and print or share the duty slip.'],
    feedsFrom: ['Bookings', 'Vehicles and drivers'],
    feedsInto: ['Driver app (My bookings)', 'Duty slips'],
    terms: ['driverVerification', 'dutySlip'],
  },
  fleet: {
    title: 'Fleet & Drivers',
    menu: 'Fleet & Drivers',
    summary: 'Vehicles, drivers and vendors: documents, expiry dates, verification, pay and which vehicle each driver drives.',
    who: 'Fleet manager (administrator or staff).',
    steps: [
      'Use the search box to find a vehicle, driver or vendor by number, name, phone, licence or feature.',
      'Maintenance, repairs, tyres and other vehicle bills: Fleet & Drivers → Compliance Calendar → “Add maintenance / repair cost”. The “Maintenance & costs” tab lists them with a total; search a vehicle to see its cost.',
      'Vehicles and vendors are Permanent or On call. Use the All / Permanent / On call switch next to the search box.',
      'Add vehicles with registration, type, seats, fuel (including CNG + Petrol), features (AC / Non-AC, push-back seats, mic, Bluetooth, extra seats…), ownership and document expiry dates, including GPS and speed governor. On-call vehicles skip EMI and service details. A registration number already in the fleet is refused.',
      'Open a saved vehicle to add photos for sales. Photos are made smaller automatically; download them or share them from a phone (WhatsApp etc.).',
      'KM gap warning (default 15 km): the ledger flags a day whose opening km is more than this far from the previous day’s closing km, so missing or private runs are noticed. Change it per vehicle.',
      'Onboard drivers with licence, ID and police clearance, as many phone numbers as needed, and an emergency contact (name, relationship, phone). Give them a vehicle (assigned vehicle for permanent drivers, owned or hired, or vehicle driving for temporary and vendor drivers) and pay (monthly salary, or day rate and a waiting bata for days they come in and get no trip).',
      'Permanent drivers can be paid “minimum salary or % of customer amount, whichever is higher” (e.g. 20–25%). Temporary drivers can be paid a % of each trip with a minimum per trip. Set trip incentives and the usual rate for other work in the same form.',
      'To move a driver from temporary to permanent (or back), open the driver and pick the other type. History, documents and flags stay with the driver.',
      'Press “Documents cleared — activate” once checks are done; only Active drivers can be allocated to trips. A temporary driver can be saved before the checks; an administrator may use “Approve anyway…” with a written reason.',
      'Same phone or licence number as another driver asks before saving a second record.',
      'Each driver card shows the vehicle, pay, licence expiry and whether a driver-app sign-in is set up.',
      'Workshops, tyre shops, insurers and spare-parts suppliers can be vendors too: choose that type. They need contact details and notes only. Pick them by name when you add a maintenance cost (Compliance Calendar) or a vendor bill (Accounts), then press “Bills” on the vendor list to see everything recorded against them.',
      'Add vendors who supply vehicles or drivers, with as many phone numbers as needed. Permanent vendors need contact details only. For on-call vendors record the agreed terms: one rate for the whole job, or a rate plus extras (extra km rate, toll, parking). Every term is optional.',
      'When picking a vendor for a vehicle, type a name or part of a phone number to narrow the list.',
      'Vehicle lists lead with the model: type “Ertiga” (or the number) to pick one.',
      'A vendor can have several areas of operation (city, state, country) and special notes. “Block this vendor” needs a reason; their vehicles and drivers then cannot be picked for new trips or bookings.',
      'Someone who drives their own vehicle: use “Add driver-cum-owner” to create the vendor, vehicle and driver together. Then open the driver to check documents.',
      'A driver’s emergency contact can have two mobile numbers.',
    ],
    feedsFrom: ['Vendor agreements'],
    feedsInto: ['Ledger', 'Bookings', 'Driver app (vehicle shown)', 'Compliance calendar', 'Staff & attendance', 'Fuel expenses'],
    tips: [
      'A driver without a vehicle sees “call the office” in the driver app and cannot log duties.',
      'Giving a vehicle already used by another active driver asks you to confirm.',
      'If a save is refused, the reason is shown in red and nothing is half-saved.',
    ],
    terms: ['driverVerification', 'dayRate', 'driverPayPercent', 'approveAnyway', 'driverLink', 'kmGap'],
  },
  compliance: {
    title: 'Fleet Compliance Calendar',
    menu: 'Fleet → Compliance',
    summary: 'Expiry alerts for RC, insurance, pollution, permit and fitness, plus service schedules.',
    who: 'Fleet manager, weekly.',
    steps: ['Filter by severity and renew anything red first.', 'Enter missing document dates in Fleet & Drivers so they can be tracked.', 'When entering a maintenance or repair cost, type the workshop or tyre shop: pick it from your saved vendors to keep its bills together.'],
    feedsFrom: ['Vehicle and driver documents'],
    feedsInto: ['Dashboard and bell'],
  },
  staff: {
    title: 'Staff & Attendance',
    menu: 'Fleet → Staff & Attendance',
    summary: 'Daily driver attendance, a monthly register, salary advances and the month’s salary settlement.',
    who: 'Office staff daily; the administrator at month end.',
    steps: [
      'Daily: pick the date, press “Fill from ledger” to pre-mark drivers who worked, then correct and save.',
      'Register: check the month grid for gaps.',
      'Advances: record money paid ahead of salary.',
      'Daily: enter any incentive (e.g. guest activity commission) and extra work (washing, errands) for each driver, each with what it was for and the amount. Mark “Waiting (no trip)” for a driver who came in and got no duty.',
      'Settlement: review pay, incentives, commission, other work and deductions per driver, then press “Settle month”. Permanent drivers on percentage pay get the minimum salary or their share of what customers paid, whichever is higher. Temporary drivers on percentage pay get their share of each booking (with the minimum per trip).',
    ],
    feedsFrom: ['Daily Trip Ledger', 'Driver pay settings'],
    feedsInto: ['Accounts (salary paid)'],
    terms: ['attendanceStatus', 'dayRate', 'salaryAdvance'],
  },
  expenses: {
    title: 'Driver Expenses & Fuel',
    menu: 'Fleet → Expenses',
    summary: 'Review fuel and expense entries, including fuel drivers log from their app with a receipt photo; entries outside normal mileage or amount are flagged for checking.',
    who: 'Accounts.',
    steps: ['Open the pending queue.', 'Approve or reject each entry, with a note for rejections.'],
    feedsFrom: ['Driver app', 'Office entry'],
    feedsInto: ['Reports (vehicle costs)', 'Accounts'],
  },
  flags: {
    title: 'Internal Notes & Flags',
    menu: 'More → Flags',
    summary: 'Staff-only caution notes on customers, drivers, vehicles and vendors, never shown to customers.',
    who: 'Everyone in the office.',
    steps: ['Pick the record, choose a severity (info, caution, avoid) and write the instruction.', 'Set a review period so old flags come back up for review.'],
    feedsFrom: ['Staff experience'],
    feedsInto: ['Month close (shown during the Check step)', 'Bookings and allocation'],
    terms: ['internalFlag'],
  },
  accounts: {
    title: 'Accounts & EMI',
    menu: 'More → Accounts',
    summary: 'Cash and bank entries and the vehicle EMI schedule.',
    who: 'Accounts.',
    steps: ['Record cash in and out with a category.', 'Check upcoming EMIs per vehicle.'],
    feedsFrom: ['Payments', 'Expenses', 'Salary settlements'],
    feedsInto: ['Reports'],
  },
  reports: {
    title: 'Financial & Fleet Reports',
    menu: 'More → Reports',
    summary: 'Month-wise revenue, collections, TDS, vehicle profitability, contract margins and utilisation.',
    who: 'Owner and administrator.',
    steps: ['Pick the month.', 'Compare revenue against fuel and EMI costs per vehicle and per contract.'],
    feedsFrom: ['Invoices', 'Payments', 'Ledger km', 'Fuel expenses', 'EMIs'],
    feedsInto: ['Decisions on pricing and renewals'],
    terms: ['tds'],
  },
  suppliers: {
    title: 'Billing Entities',
    menu: 'Settings → Billing entities',
    summary: 'The companies invoices are raised by: letterhead, PAN, GSTIN, bank and UPI details, rounding.',
    who: 'Administrator, once at setup.',
    steps: ['Fill every field printed on invoices.', 'Choose the active entity from the selector at the top of every page.'],
    feedsFrom: [],
    feedsInto: ['Every invoice and quote'],
    terms: ['billingEntity'],
  },
  templates: {
    title: 'Template Builder',
    menu: 'Invoices → Templates',
    summary: 'Columns, formulas and styling of invoice templates. Format A and Format B layouts are fixed to match the paper samples.',
    who: 'Administrator, rarely.',
    steps: ['Clone a template before changing it.', 'Use the formula tester, then preview with real ledger data.'],
    feedsFrom: ['Ledger fields and calculation outputs'],
    feedsInto: ['Month close'],
    terms: ['formatA', 'formatB'],
  },
  driver: {
    title: 'Driver App',
    menu: 'Drivers see only this app after signing in. Office users can preview it from the Daily Trip Ledger.',
    summary: 'The phone app for drivers: start and end each duty with odometer readings, allowances and charges, see bookings the office has given them, and log fuel with a receipt photo. In English or Malayalam, and it keeps working without network.',
    who: 'Drivers (their sign-in opens nothing else). Office users only to preview.',
    steps: [
      'Administrator: in Settings → Users, create the driver’s sign-in and link it to their driver record. In Fleet, give the driver a vehicle.',
      'Driver: check the vehicle and customer at the top, enter the start km and press START. A started duty survives closing the app.',
      'Driver: at the end, enter the close km, tick night or outstation bata, add tolls or parking and press FINISH. It is saved as that day’s ledger row.',
      'Driver: “My bookings” lists trips allocated in Bookings for the next 3 days. At pickup press “Start this trip”, at drop “Finish this trip” with the closing km, toll and parking; the readings go on the booking.',
      'Driver: “Log fuel” sends a fuel entry with a receipt photo to the office review queue.',
      'Office: review and correct the day in the Daily Trip Ledger; review fuel in Fuel & Expenses.',
    ],
    feedsFrom: ['Settings → Users (driver link)', 'Fleet (assigned vehicle)', 'Vehicle’s current contract (from the ledger)', 'Bookings allocated to the driver'],
    terms: ['driverLink', 'dutySlip'],
    feedsInto: ['Daily Trip Ledger (contract duties)', 'Bookings (trip readings on the duty slip)', 'Fuel & Expenses review queue'],
    tips: [
      'Booking trips need network to start and finish; contract duties can be finished offline.',
      'Without network, finished duties wait on the phone (orange bar) and send by themselves when it returns.',
      'Drivers cannot see amounts, customers’ billing details or other drivers’ trips, and cannot change days once the month is invoiced.',
    ],
  },
  settings: {
    title: 'Settings & Module Registry',
    menu: 'More & Settings → Settings',
    summary: 'Rules and thresholds, tags, billing entities, users, number series, taxes, tariffs and modules.',
    who: 'Administrator.',
    steps: [
      'Go-live checklist: finish every item before real billing.',
      'Rules: odometer gap threshold, maximum daily hours, and whether customer sign-off is mandatory.',
      'Users: invite staff and drivers. Every sign-in needs a user record here; a sign-in without one sees “Your account is not set up yet” and cannot open data. A driver sign-in must be linked to the driver’s record (Driver record picker), or the driver app cannot show their work.',
      'Modules: switch whole areas of the app on or off.',
      'The first-run setup wizard can be opened from here at any time; it no longer opens by itself.',
    ],
    feedsFrom: [],
    feedsInto: ['Anomaly checks', 'Month close gates', 'Taxes and numbering', 'Menu', 'Driver app (driver link)'],
    terms: ['customerSignOff', 'kmGap', 'driverLink'],
  },
  approvals: {
    title: 'Customer Logbook Approval',
    menu: 'Link sent to the customer',
    summary: 'The page the customer’s coordinator opens from WhatsApp to review and approve the month’s log.',
    who: 'The customer’s coordinator.',
    steps: ['Review each day.', 'Approve with name and designation, or reply with corrections.'],
    feedsFrom: ['Daily Trip Ledger'],
    feedsInto: ['Month close (sign-off check)'],
    terms: ['customerSignOff'],
  },
};

/** Guided tour of the frame (sidebar and header). Page-specific steps come from PAGE_HELP. */
export interface TourStep {
  selector?: string;
  title: string;
  text: string;
}

export const FRAME_TOUR: TourStep[] = [
  { selector: '[data-guide="sidebar"]', title: 'Menu', text: 'Every area of the app. Groups follow the work: Ledger → Invoices → Customers → Fleet → More.' },
  { selector: '[data-guide="page-title"]', title: 'Where you are', text: 'The page name and what it is for.' },
  { selector: '[data-guide="search"]', title: 'Quick search (Ctrl+K)', text: 'Jump to any page or command by typing its name.' },
  { selector: '[data-guide="entity"]', title: 'Billing entity', text: 'The company new documents are raised by. Contracts keep their own entity.' },
  { selector: '[data-guide="log-trip"]', title: 'Log trip', text: 'Opens the Daily Trip Ledger to enter today’s duty.' },
  { selector: '[data-guide="month-close"]', title: 'Month close', text: 'Starts the four-step invoicing for last month.' },
  { selector: '[data-guide="bell"]', title: 'Notifications', text: 'Overdue invoices, expiring contracts and documents, odometer gaps and more. Each alert links to the fix.' },
  { selector: '[data-guide="help"]', title: 'Help', text: 'Opens this page’s guide, the glossary and the downloadable Help & About document. Guide mode shows hints on every page.' },
];

/** End-to-end flow, used in the help panel and the document. */
export const APP_FLOW: Array<{ stage: string; pages: ViewId[]; text: string }> = [
  { stage: '1. Set up', pages: ['settings', 'suppliers', 'fleet'], text: 'Billing entities, rules, taxes and number series; vehicles, drivers and vendors with their documents.' },
  { stage: '2. Win the work', pages: ['enquiries', 'quotes', 'customers', 'referrers'], text: 'An enquiry becomes a quote. An accepted quote becomes a booking (one-off) or a contract with dated terms (long-term).' },
  { stage: '3. Run the trips', pages: ['bookings', 'tripplanning', 'driver', 'ledger', 'dailytrips'], text: 'Loose daily trips (walk-in, on-call) go in Daily Trips: cash or UPI collected on the spot, credit billed together. Contract duty: the driver’s vehicle decides the contract, and each day is a Daily Trip Ledger row (from the driver app, the office grid or an Excel import). Booked trips: allocate a verified driver and vehicle; the driver starts and finishes the trip in the app and the readings go on the booking’s duty slip.' },
  { stage: '4. Get it approved', pages: ['approvals'], text: 'The customer’s coordinator approves the month’s ledger from a WhatsApp link.' },
  { stage: '5. Invoice', pages: ['invoices', 'bookings'], text: 'Contracts: month close prices the ledger with the terms in force (Format A) or the rate card (Format B) and issues one locked, numbered invoice per contract per month. Bookings: “Issue invoice” opens Quick Invoice filled in from the booking. Anything else: “+ New Quick Invoice”, with a one-time customer if needed.' },
  { stage: '6. Get paid', pages: ['receivables'], text: 'Record payments and TDS, adjust with credit or debit notes, chase with reminders and statements.' },
  { stage: '7. Pay and control', pages: ['staff', 'expenses', 'compliance', 'accounts', 'reports', 'flags'], text: 'Attendance and salaries, fuel review, document expiries, cash and EMIs, profitability reports, and internal caution flags.' },
];

export const ROLES: Array<{ role: string; access: string }> = [
  { role: 'Administrator', access: 'Everything, including month close, issuing and cancelling invoices, settings and salary settlement.' },
  { role: 'Staff', access: 'Ledger, customers, quotes, bookings, fleet (add and edit vehicles and drivers), attendance, expenses and receivables. Month close, invoice cancellation, users and settings are for administrators.' },
  { role: 'Driver', access: 'Only the driver app, whatever link they open: their own vehicle, duties, assigned bookings (without amounts) and fuel entries.' },
  { role: 'Customer viewer', access: 'Only their own invoices and the ledger approval page.' },
];

export const DATA_RULES: string[] = [
  'Contract invoices are calculated from Daily Trip Ledger rows; nothing on them is typed by hand except the date and an override reason. Quick invoices (one-off jobs) are typed line by line and need no contract, ledger or saved customer.',
  'Rates are dated versions. A month is priced with the version in force that month, and a month with none cannot be invoiced.',
  'A contract can have only one live invoice per month. Corrections use cancellation (the number stays used) or credit and debit notes.',
  'Invoice numbers are gap-free per billing entity and assigned only at the moment of issue.',
  'An issued invoice stores a frozen copy. Its PDF is always printed from that copy, so it always matches the amount in the books.',
  'Issuing locks the month’s ledger rows; locked rows cannot be edited.',
  'Hours are stored in minutes (9:45 = 585 minutes), so 9:45 is never billed as 9.45 hours.',
  'Internal flags never appear on any customer-facing document.',
  'Acknowledged ledger warnings are stored centrally and shared by the ledger page, month close and every office user.',
  'A booking can be invoiced once; billing it does not change the trip’s status. Booking trips are recorded on the booking’s duty slip, not in the contract ledger.',
  'Drivers see only the driver app and only their own vehicle, duties and allocated bookings, without amounts.',
  'Saves that the database refuses are shown with the reason; nothing is kept only in one browser.',
];
