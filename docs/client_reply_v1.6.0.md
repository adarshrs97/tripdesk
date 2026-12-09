Hi Sajan,

Thanks for the detailed list. We've released a new version (v1.6.0) that covers your points. Link: https://local-teacher-dale-circus.trycloudflare.com
Please close the old tab and open the link again (or press Ctrl+Shift+R once). From now on, the app refreshes itself after an update.

**1, 2, 4, 5 — Login / data not showing / not saving**
Your login was missing a user record on our side. The screen looked normal, but the system treated you as an unknown visitor: lists came up empty and every save was refused. That's fixed, and you're set up as administrator. If a login is ever not set up again, the app will now say "Your account is not set up yet" instead of looking empty.

**3 — Pages not opening after an update**
Fixed. If a page was opened before an update, the app now reloads itself once and picks up the new version.

**6 — Vendor details**
Vendors now have an alternate contact person and phone, address, profit %, and a "No km limit" tick (the km limit and extra-km rate are hidden when it's ticked).

**7 — CNG + Petrol, and the "15 km jump"**
"CNG + Petrol" is now a fuel option.
About the 15 km: it's a check, not a charge. When a day's starting km is more than 15 km away from the previous day's closing km, the ledger flags it so you can see whether a run wasn't logged, a reading was mistyped, or the vehicle was used privately. You can acknowledge the flag, or change the 15 km for any vehicle in Fleet → Edit vehicle → "KM gap warning".

**8 — Group customers and agent details on quotes**
"Group" is now a customer type. For agent bookings you can enter the agent's contact person, position, phone and email. These stay inside the office and are never printed or shared on the quote that goes to the customer.

**9 — Daily minimum rate**
Tour package and vehicle quotes have a "Daily minimum ₹" box. If the km/hours come to less than minimum × days, the difference is added as a "Daily minimum" line.

**10 — Tour guide and other items**
A new "Tour guide & other items" section on the quote. One tap adds a tour guide, entry tickets, boat ride, jeep safari and so on, or any other item, priced per day, per person or per trip. They show on the quote and carry through to the invoice.
(If the Notion page has more items you'd like as one-tap buttons, send me the list and I'll add them.)

**11 — Enquiry details**
Enquiries now record the contact person, email and region / location, and these carry into the quote.

**12 — Vehicle features**
Each vehicle has features you can tick: AC / Non-AC, push-back seats, fixed glass, music system, carrier, LED TV, charging points, first-aid kit. You can also type your own. They show on the vehicle card and can be searched.

**13 — Duplicates**
When you add a customer, driver or vendor that matches an existing one (same name, phone, GSTIN, email or licence number), the app asks before creating a second record. The same vehicle number can't be added twice.

**14 — Search**
Fleet (vehicles, drivers, vendors) and Customers now have search boxes. Ctrl+K also searches records: type a name, phone, vehicle number, quote or booking number and jump straight to it.

**15 — Driver pay as a percentage**
In Fleet → Drivers → Trip pay, choose "Percentage of each trip amount", set the share (e.g. 20 or 25%) and a minimum per trip. The booking list shows the driver's pay for each trip, and Staff → Salary & settlement adds up the month automatically.

**16 — Choosing the vehicle per day or per trip**
This already works, no change needed:
- Regular / contract duty: the vehicle given to the driver in Fleet → Drivers is used every day in the trip ledger. Change it there when the driver switches vehicle.
- Bookings: pick the vehicle and driver on each booking (Trip Planning / Bookings → Allocate). This can differ trip to trip.
- If a different vehicle ran on a particular day, correct that day's row in the Daily Trip Ledger.

**17 — Temporary drivers**
You can save a temporary driver straight away with "Save", before the documents are verified. They stay "Pending" until cleared. If you need them on a trip urgently, an administrator can press "Approve anyway…" and write the reason (e.g. "licence seen, Aadhaar coming tomorrow"). The reason, your name and the date are kept on the driver's record.

The Help (?) button inside the app is updated with all of this. Let me know if anything doesn't behave as expected.
