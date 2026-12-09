import { describe, it, expect, afterAll } from 'vitest';
import { Client } from 'pg';
import { InvoiceService } from '../services/invoiceService';
import { storedInvoiceHtml, buildQuickInvoiceHtml } from '../services/invoiceHtml';
import { createTestClient, withTestTransaction } from './testDbHelper';

// Regression tests for docs/invoice_bug_report.md
const VTL = 'b0000000-0000-0000-0000-000000000001';
const SCHOOL = 'b0000000-0000-0000-0000-000000000002';

describe('Invoice flow fixes', () => {
  it('blocks a month outside every contract term version instead of billing ₹0 (bug 2)', () => {
    // VTL terms end 30 Sep 2026
    expect(InvoiceService.resolvePricing(VTL, '2026-10').blocker).toMatch(/No contract terms are in force for 2026-10/);
    expect(InvoiceService.resolvePricing(VTL, '2026-08').blocker).toBeUndefined();
  });

  it('blocks a month with nothing logged (bug 4)', () => {
    const r = InvoiceService.checkMonthReadiness(SCHOOL, '2026-03', 'n/a');
    expect(r.canProceed).toBe(false);
    expect(r.blockers.join(' ')).toMatch(/No working days are logged/);
  });

  it('blocks a second invoice for the same contract and month (bug 3)', () => {
    const r = InvoiceService.checkMonthReadiness(VTL, '2026-08', 'renewal in progress', '108190');
    expect(r.canProceed).toBe(false);
    expect(r.blockers.join(' ')).toMatch(/Invoice 108190 has already been issued/);
  });

  it('warns about days with no ledger row instead of always saying 100%', () => {
    const r = InvoiceService.checkMonthReadiness(SCHOOL, '2026-08');
    expect(r.loggedDaysCount).toBeLessThan(r.totalDaysInMonth);
    expect(r.warnings.join(' ')).toMatch(/day\(s\) of 2026-08 have no ledger row/);
  });

  it('prints the stored snapshot with the same total and the log-book annexure (bugs 1 and 12)', () => {
    const review = InvoiceService.getReviewDetails(VTL, '2026-08', { legacyMode: true, invoiceNumber: '108190', invoiceDateIso: '2026-08-31' });
    const snapshot = { ...review.rendered, annexureEntries: review.annexure.entries, ledgerMeta: review.annexure.ledgerMeta };
    const html = storedInvoiceHtml({ invoice_number: '108190', total_amount: 68617, snapshot_json: snapshot });
    expect(review.rendered.totalAmount).toBe(68617);
    expect(html).toContain('Total Amount: 68617/-');
    expect(html).toContain('Invoice No- 108190');
    expect(review.annexure.entries.length).toBe(31);
    expect(review.annexure.ledgerMeta.includedMinutesPerDay).toBe(720);
  });

  it('prints Quick invoices from their stored line items (bug 7)', () => {
    const inv = {
      invoice_number: '106565',
      issue_date: '2026-11-25',
      due_date: '2026-12-25',
      total_amount: 1200,
      snapshot_json: {
        invoiceType: 'tax_invoice',
        customer: { name: 'Test Customer', billingAddress: 'Trivandrum' },
        supplier: { legalName: 'City Tours & Travels', phones: ['9447000000'] },
        items: [{ description: 'Airport Transfer', quantity: 1, unit: 'trip', rate: 1200, netTotal: 1200 }],
        totals: { subtotal: 1200, grandTotal: 1200, inWords: 'One Thousand Two Hundred Only' },
      },
    };
    const html = buildQuickInvoiceHtml(inv);
    expect(html).toContain('TAX INVOICE');
    expect(html).toContain('106565');
    expect(html).toContain('25/12/2026');
    expect(html).toContain('1,200.00');
    expect(storedInvoiceHtml(inv)).toBe(html);
  });
});

describe('issue_invoice_atomic guards (database)', () => {
  let client: Client;
  afterAll(async () => {
    await client?.end();
  });

  const call = (c: Client, contractId: string | null, total: number, due: string | null = null) =>
    c.query(
      `SELECT issue_invoice_atomic(
         'a0000000-0000-0000-0000-000000000002'::uuid, 'c0000000-0000-0000-0000-000000000001'::uuid, $1::uuid,
         '2031-01-01'::date, '2031-01-31'::date, $2::numeric, '{}'::jsonb, 'tpl', 1, 'test', NULL, NULL,
         '2031-01-31'::date, '', $3::date) AS r`,
      [contractId, total, due]
    );

  it('refuses a duplicate invoice for the same contract and period, and a zero total', async () => {
    client = await createTestClient();
    await withTestTransaction(client, async (tx) => {
      await call(tx, VTL, 1000);
      await tx.query('SAVEPOINT s1');
      await expect(call(tx, VTL, 1000)).rejects.toThrow(/already covers this contract and period/);
      await tx.query('ROLLBACK TO SAVEPOINT s1');
      await expect(call(tx, null, 0)).rejects.toThrow(/greater than zero/);
    });
  });

  it('uses an explicit due date when given', async () => {
    client = client || (await createTestClient());
    await withTestTransaction(client, async (tx) => {
      const res = await call(tx, null, 500, '2031-03-15');
      const id = res.rows[0].r.invoice_id;
      const row = await tx.query('SELECT due_date::text AS d FROM invoices WHERE id = $1', [id]);
      expect(row.rows[0].d).toBe('2031-03-15');
    });
  });
});

describe('Quick invoice for a one-time customer (not in the customer list)', () => {
  it('issues with no customer record and accepts a payment against it', async () => {
    const c = await createTestClient();
    try {
      await withTestTransaction(c, async (tx) => {
        const snap = { invoiceType: 'tax_invoice', customer: { name: 'Walk-in Guest', phone: '9000000000', oneTime: true }, items: [{ description: 'Airport drop', quantity: 1, rate: 1500, netTotal: 1500 }], totals: { grandTotal: 1500 } };
        const res = await tx.query(
          `SELECT issue_invoice_atomic('a0000000-0000-0000-0000-000000000001'::uuid, NULL, NULL, '2031-02-01'::date, '2031-02-01'::date,
             1500, $1::jsonb, 'quick_tax_invoice', 1, 'test', NULL, NULL, '2031-02-01'::date, '', '2031-02-01'::date) AS r`,
          [JSON.stringify(snap)]
        );
        const id = res.rows[0].r.invoice_id;
        const row = await tx.query(`SELECT customer_id, snapshot_json->'customer'->>'name' AS name FROM invoices WHERE id = $1`, [id]);
        expect(row.rows[0].customer_id).toBeNull();
        expect(row.rows[0].name).toBe('Walk-in Guest');
        await tx.query(
          `INSERT INTO payments (invoice_id, customer_id, payment_date, amount_received, tds_deducted, mode) VALUES ($1, NULL, '2031-02-01', 1500, 0, 'cash')`,
          [id]
        );
        const paid = await tx.query('SELECT count(*)::int AS n FROM payments WHERE invoice_id = $1', [id]);
        expect(paid.rows[0].n).toBe(1);
      });
    } finally {
      await c.end();
    }
  });
});

describe('Anomaly acknowledgements are shared between the ledger page and month close', () => {
  it('uses one id per contract and day, so acknowledging on either page clears it on both', async () => {
    const { ledgerService } = await import('../services/ledgerService');
    const key = ledgerService.anomalyKey(VTL, 'anomaly-2026-08-12-km-gap');
    expect(key).toBe(`${VTL}:anomaly-2026-08-12-km-gap`);
    expect(ledgerService.anomalyKey(VTL, key)).toBe(key);
    await ledgerService.acknowledgeAnomaly(key, 'test');
    const r = InvoiceService.checkMonthReadiness(VTL, '2026-08');
    for (const a of r.anomalies.filter((x) => x.id === key)) expect(a.acknowledged).toBe(true);
    await ledgerService.unacknowledgeAnomaly(key);
    expect(ledgerService.isAnomalyAcknowledged(key)).toBe(false);
  });
});
