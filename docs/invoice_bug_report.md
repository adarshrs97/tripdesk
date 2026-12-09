# Invoice flow – bug report (2026-11-25)

Tested against the live database (8 invoices) and the code paths in
`MonthCloseWizard`, `QuickInvoiceModal`, `InvoiceService`, `MastersService` and `issue_invoice_atomic`.

| # | Severity | Bug | Evidence | Status |
|---|----------|-----|----------|--------|
| 1 | Critical | **"Download PDF" serves stale files left over from tests, not the invoice you issued.** The button links to `/invoices/Invoice_<no>.pdf`. Nothing in the browser writes that file; the 127 files in `public/invoices` are created by test runs against the *test* database and were baked into the Docker image. Invoice numbers collide, so `Invoice_108191.pdf` downloads a different invoice with a different amount. New numbers return a 404 or the app page. | `docker exec starciti_production_frontend ls /usr/share/nginx/html/invoices` → 127 files | Fixed: PDF is printed in the browser from the locked snapshot; test PDFs no longer go into `public/` |
| 2 | Critical | **A month with no contract terms is invoiced at ₹0.** VTL's terms end 2026-09-30, so October has no terms. The wizard fell back to empty pricing and issued two ₹0 invoices. | 108191, 108192 = ₹0.00 | Fixed: blocked in Step 1; database refuses totals ≤ 0 |
| 3 | Critical | **The same contract and month can be invoiced more than once.** There is no duplicate check in the app or the database. | 108191 and 108192 are both VTL Oct 2026 | Fixed: blocked in Step 1 and refused by `issue_invoice_atomic` |
| 4 | High | **An invoice can be issued for a month with nothing logged.** The test contract was billed ₹65,000 for October with zero ledger days, before its terms even started (25 Nov 2026). | 106566 | Fixed: blocked when no working days are logged; terms must cover the month |
| 5 | High | **Contracts created in the app use the wrong figures or a blank customer.** The wizard reads customers, terms and rate cards from an in-memory cache that only holds the seeded VTL/School data. A new customer prints as "Customer". Terms saved for a new contract are ignored and it silently falls back to `pricing_params`. A per-trip contract's rate card is never loaded, so it prices at ₹0. | test contract `a609d52e…` | Fixed: wizard loads customer, terms and rate cards from the database first |
| 6 | High | **A failed issue looks successful.** If the database call fails (permissions, validation, network), the service invents an `OFFLINE-xxxxxx` number, reports "Invoice issued and locked" and saves nothing. | `InvoiceService.issueInvoice` fallback | Fixed: database errors are shown, never a fake number |
| 7 | High | **Quick invoices cannot be viewed or printed.** Their snapshot is a different shape (no `totalAmount`, no layout), so no screen or PDF can show them. They are tagged with unrelated template ids (`format1_package_school`). | 106563–106565 `snapshot.totalAmount` = null | Fixed: Quick invoices print from their stored line items |
| 8 | Medium | **The Quick-invoice due date is ignored.** The form's "Due in N days" is not sent; the database uses the customer's terms instead. | 106565: 30 days chosen, due on the issue date | Fixed: due date sent to the database |
| 9 | Medium | **Receivables has no way to open or download an issued invoice.** | ReceivablesDashboard actions | Fixed: print/PDF button on every invoice row |
| 10 | Medium | **"Acknowledge" on an odometer gap is not saved.** The button changed only on-screen state, so the gap came back on reload and in the notification bell. | `handleAcknowledgeAnomaly` | Fixed: acknowledgement saved (per contract) |
| 11 | Medium | **Step 1 always says "(100%)" and ignores missing days.** A month with 3 of 31 days logged showed "3 / 31 Days Logged (100%)", with no warning. | MonthCloseWizard step 1 | Fixed: real percentage plus a missing-days warning |
| 12 | Low | **The issued-invoice PDF (once generated) had no log-book annexure.** Ledger rows were not stored with the snapshot, so a reprint could not include them. | snapshot contents | Fixed: ledger rows stored with the snapshot |
| 13 | Medium | **The Quick-invoice date was ignored.** The date picked in the form was never sent, so every invoice was dated today. | `QuickInvoiceModal` | Fixed |
| 14 | Low | **Contract terms appeared twice.** Seed and database copies of the same term version were both cached. | Step 1 term list | Fixed |

## Not changed (needs your decision)
- **108191 and 108192** (VTL Oct 2026, ₹0, duplicates) and **106566** (test contract, Oct 2026, ₹65,000 with no trips) are locked in the live database. Cancel them from Receivables: the number stays in sequence and a corrected invoice can then be issued.
- **108190 and invoice-106562** were loaded without a stored copy. They are reprinted by rebuilding them from the contract and ledger, and only if the rebuilt total equals the stored one.
- **The live `trip_ledger` table is empty.** The VTL and School August rows exist only as app seed data. Enter or import real months before closing them.
- **The contract's `series_prefix`** (for example "STC" on the test contract) is not yet applied to invoice numbers.
