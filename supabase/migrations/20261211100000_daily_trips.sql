-- Daily Trips register: loose / on-call trips run every day outside contracts and quotes.
-- Paid by cash or UPI on the spot, or on credit and billed later on one invoice.

CREATE TABLE IF NOT EXISTS daily_trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_date date NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text,
  vehicle_id uuid REFERENCES vehicles(id) ON DELETE SET NULL,
  driver_id uuid REFERENCES drivers(id) ON DELETE SET NULL,
  from_place text,
  to_place text,
  start_time text,
  end_time text,
  start_km integer,
  close_km integer,
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0),
  toll_parking numeric NOT NULL DEFAULT 0 CHECK (toll_parking >= 0),
  payment_mode text NOT NULL DEFAULT 'cash' CHECK (payment_mode IN ('cash', 'upi', 'credit')),
  -- Cash / UPI: has the office received the money (from the driver)?
  collected boolean NOT NULL DEFAULT false,
  invoice_id uuid,
  invoice_number text,
  notes text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_trips_km_check CHECK (start_km IS NULL OR close_km IS NULL OR close_km >= start_km)
);
CREATE INDEX IF NOT EXISTS daily_trips_date_idx ON daily_trips (trip_date);
CREATE INDEX IF NOT EXISTS daily_trips_credit_idx ON daily_trips (customer_id) WHERE payment_mode = 'credit' AND invoice_id IS NULL;

CREATE OR REPLACE FUNCTION daily_trips_touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS daily_trips_touch ON daily_trips;
CREATE TRIGGER daily_trips_touch BEFORE UPDATE ON daily_trips FOR EACH ROW EXECUTE FUNCTION daily_trips_touch();

ALTER TABLE daily_trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_trips FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS daily_trips_staff_select ON daily_trips;
CREATE POLICY daily_trips_staff_select ON daily_trips FOR SELECT TO authenticated, starciti_app
  USING (get_current_app_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS daily_trips_staff_insert ON daily_trips;
CREATE POLICY daily_trips_staff_insert ON daily_trips FOR INSERT TO authenticated, starciti_app
  WITH CHECK (get_current_app_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS daily_trips_staff_update ON daily_trips;
CREATE POLICY daily_trips_staff_update ON daily_trips FOR UPDATE TO authenticated, starciti_app
  USING (get_current_app_role() IN ('admin', 'staff'))
  WITH CHECK (get_current_app_role() IN ('admin', 'staff'));
-- A billed trip is part of an invoice: it cannot be deleted.
DROP POLICY IF EXISTS daily_trips_staff_delete ON daily_trips;
CREATE POLICY daily_trips_staff_delete ON daily_trips FOR DELETE TO authenticated, starciti_app
  USING (get_current_app_role() IN ('admin', 'staff') AND invoice_id IS NULL);

GRANT SELECT, INSERT, UPDATE, DELETE ON daily_trips TO authenticated, starciti_app;

NOTIFY pgrst, 'reload schema';
