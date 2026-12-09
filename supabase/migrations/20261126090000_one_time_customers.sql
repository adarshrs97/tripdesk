-- Quick invoices for one-time customers who are not saved in the customer list.
-- The invoice row then has no customer_id; the bill-to details are kept in its locked snapshot
-- (snapshot_json->'customer'). Payments and credit/debit notes on such an invoice inherit no customer.
ALTER TABLE payments ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE credit_debit_notes ALTER COLUMN customer_id DROP NOT NULL;
