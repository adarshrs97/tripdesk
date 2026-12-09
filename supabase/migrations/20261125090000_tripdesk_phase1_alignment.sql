-- ==============================================================================
-- TripDesk Phase 1 alignment (Implementation Plan & Application Flow, revised)
--
--  * Enquiries, Quotations (Quote Builder 4.1a) and Bookings were held only in
--    browser memory and were lost on refresh. They are now real tables.
--  * Guest / traveller records for prefill (4.1a "Traveller / guest data").
--  * Activity Master (4.1a / 4.3).
--  * Vendors for outsourced vehicles & vendor-supplied drivers (4.2b).
--  * Driver onboarding fields + verification lifecycle (4.2a / 4.2b).
--  * Long-term contract rate card + billing style (4.1a / 4.4a / 4.4b).
--  * Issuing-company contact person + rounding rule (4.4b).
-- All statements are idempotent.
-- ==============================================================================

-- ---------------------------------------------------------------------------
-- 1. Issuing company profiles (4.4b common block)
-- ---------------------------------------------------------------------------
ALTER TABLE supplier_profiles ADD COLUMN IF NOT EXISTS contact_person TEXT;
ALTER TABLE supplier_profiles ADD COLUMN IF NOT EXISTS rounding_mode TEXT NOT NULL DEFAULT 'down'
  CHECK (rounding_mode IN ('down', 'nearest', 'none'));

-- Values printed on the reference invoices (VTL Aug 2026 / StarCiti photo)
UPDATE supplier_profiles SET contact_person = 'Mr. M. Ratnaraj'
  WHERE id IN ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002')
    AND contact_person IS NULL;

-- ---------------------------------------------------------------------------
-- 2. Customers: entity type printed under the recipient name on Format A
-- ---------------------------------------------------------------------------
ALTER TABLE customers ADD COLUMN IF NOT EXISTS entity_type TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS position TEXT;          -- hotel-contract contact position
ALTER TABLE customers ADD COLUMN IF NOT EXISTS is_not_good_customer BOOLEAN NOT NULL DEFAULT FALSE;

-- The VTL invoice prints the name and the entity type on separate lines.
UPDATE customers
   SET name = 'M/s Vindhya Telelinks Limited',
       entity_type = COALESCE(entity_type, 'Public Limited Company')
 WHERE id = 'c0000000-0000-0000-0000-000000000001'
   AND name = 'M/s Vindhya Telelinks Limited (Public Limited Company)';

-- ---------------------------------------------------------------------------
-- 3. Vendors (outsourced vehicles, hotels, activity / food suppliers)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS vendors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  vendor_type TEXT NOT NULL DEFAULT 'vehicle'
    CHECK (vendor_type IN ('vehicle', 'hotel', 'activity', 'food', 'guide', 'other')),
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  pan TEXT,
  gstin TEXT,
  -- contract terms for hired vehicles (4.2 / 4.5)
  monthly_rent NUMERIC(12, 2),
  km_limit INT,
  additional_km_rate NUMERIC(10, 2),
  maintenance_terms TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'vehicles' AND constraint_name = 'vehicles_vendor_id_fkey'
  ) THEN
    ALTER TABLE vehicles
      ADD CONSTRAINT vehicles_vendor_id_fkey FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Drivers: onboarding & verification (4.2a / 4.2b / 4.6)
-- ---------------------------------------------------------------------------
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS residential_address TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS location_of_operation TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS alt_phone_1 TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS alt_phone_2 TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS license_class TEXT
  CHECK (license_class IS NULL OR license_class IN ('LMV', 'HEAVY'));
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS id_proof_type TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS id_proof_no TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS id_proof_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS license_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS police_clearance_status TEXT NOT NULL DEFAULT 'not_provided'
  CHECK (police_clearance_status IN ('cleared', 'pending_review', 'not_provided'));
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'pending_verification'
  CHECK (verification_status IN ('pending_verification', 'active', 'inactive'));
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS verified_by TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
-- temporary driver validity window (days or one specific trip)
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS valid_from DATE;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS valid_to DATE;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS valid_for_booking_id UUID;
-- vendor-supplied drivers
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS current_vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS assigned_vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL;
-- salary / incentive eligibility (office / transfer / night / normal trip rates)
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS monthly_salary NUMERIC(10, 2);
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS incentive_rates JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Existing drivers have been driving the contract vehicle already; keep them assignable.
UPDATE drivers SET verification_status = 'active'
 WHERE verification_status = 'pending_verification'
   AND id IN ('d0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
              'd0000000-0000-0000-0000-000000000003', 'd0000000-0000-0000-0000-000000000004');

-- Same individual re-appearing under another vendor is matched by phone (4.2b)
CREATE UNIQUE INDEX IF NOT EXISTS uq_drivers_phone_digits
  ON drivers ((regexp_replace(phone, '[^0-9]', '', 'g')))
  WHERE phone IS NOT NULL AND phone <> '';

-- ---------------------------------------------------------------------------
-- 5. Contracts: long-term rate card & recurrence (4.1a / 4.4a / 4.4b)
-- ---------------------------------------------------------------------------
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS billing_style TEXT NOT NULL DEFAULT 'format_a'
  CHECK (billing_style IN ('format_a', 'format_b'));
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS recurrence TEXT NOT NULL DEFAULT 'monthly'
  CHECK (recurrence IN ('daily', 'weekly', 'monthly'));
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS open_ended BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS vehicle_type_needed TEXT;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS driver_facilities TEXT;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS payment_terms TEXT;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS service_description TEXT;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS place_of_supply TEXT;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS airport_tax_at_actuals BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS toll_permit_at_actuals BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS renewal_alert_days INT NOT NULL DEFAULT 30;
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS quote_id UUID;

-- VTL invoice wording (reference/Invoice VTL August 2026- Monthly.pdf)
UPDATE contracts
   SET service_description = COALESCE(service_description, 'Supply and maintanance of 7 seat AC car with driver'),
       place_of_supply = COALESCE(place_of_supply, 'Trivandrum, Kerala.'),
       vehicle_type_needed = COALESCE(vehicle_type_needed, '7 seat AC car'),
       billing_style = 'format_a'
 WHERE id = 'b0000000-0000-0000-0000-000000000001';

UPDATE contracts SET billing_style = 'format_b'
 WHERE id = 'b0000000-0000-0000-0000-000000000002';

-- Daily Trip Ledger (4.4a) has an Airport tax column on the log book; it had no column here.
ALTER TABLE trip_ledger ADD COLUMN IF NOT EXISTS airport_tax NUMERIC(10, 2) DEFAULT 0;

-- ---------------------------------------------------------------------------
-- 6. Activity Master (4.1a / 4.3) — no seeded prices, names only
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS activity_master (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  default_rate_per_person NUMERIC(10, 2),
  vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO activity_master (name) VALUES
  ('Scuba diving'), ('Paragliding'), ('Hiking'), ('Boating'), ('Zip-line'), ('Cable car')
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 7. Guests / travellers (fetch-or-enter, saved for future prefill)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS guests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_guests_phone ON guests (phone);
CREATE INDEX IF NOT EXISTS idx_guests_name ON guests (lower(name));

-- ---------------------------------------------------------------------------
-- 8. Enquiries, Quotes, Bookings (4.1 / 4.1a / 3)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  customer_type TEXT NOT NULL,
  sales_source TEXT NOT NULL DEFAULT 'direct' CHECK (sales_source IN ('direct', 'internal_sales', 'agent')),
  agent_name TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  customer_email TEXT,
  requirement TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'quoted', 'converted', 'lost')),
  quote_id UUID,
  created_by TEXT DEFAULT get_current_app_role(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_number TEXT NOT NULL UNIQUE,
  enquiry_id UUID REFERENCES enquiries(id) ON DELETE SET NULL,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  customer_type TEXT NOT NULL,
  sales_source TEXT NOT NULL DEFAULT 'direct' CHECK (sales_source IN ('direct', 'internal_sales', 'agent')),
  agent_name TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  customer_email TEXT,
  quote_date DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until DATE,
  status TEXT NOT NULL DEFAULT 'sent'
    CHECK (status IN ('draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired', 'converted_to_booking')),
  rejection_reason TEXT,
  competitor_details TEXT,
  win_back_notes TEXT,
  -- Every section of the Quote Builder (pickup/drop, stay, food, activities,
  -- corporate, hotel contract, long-term contract, travellers, pricing) lives here.
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  grand_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  booking_id UUID,
  created_by TEXT DEFAULT get_current_app_role(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_quotes_customer ON quotes (lower(customer_name));
CREATE INDEX IF NOT EXISTS idx_quotes_phone ON quotes (customer_phone);

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_number TEXT NOT NULL UNIQUE,
  quote_id UUID REFERENCES quotes(id) ON DELETE SET NULL,
  supplier_id TEXT NOT NULL,
  supplier_name TEXT NOT NULL,
  customer_type TEXT NOT NULL,
  sales_source TEXT NOT NULL DEFAULT 'direct',
  agent_name TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  pickup_datetime TIMESTAMPTZ,
  return_datetime TIMESTAMPTZ,
  pickup_address TEXT,
  destination TEXT,
  vehicle_category TEXT,
  allocated_vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  allocated_vehicle_name TEXT,      -- Bookings list "Vehicle Name" (vendor vehicle name/number for hired)
  allocated_driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
  allocated_driver_name TEXT,
  allocated_driver_phone TEXT,
  advance_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  advance_payment_mode TEXT,
  advance_payment_ref TEXT,
  agreed_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('confirmed', 'dispatched', 'running', 'completed', 'cancelled')),
  special_instructions TEXT,
  override_reason TEXT,
  invoice_id UUID,
  travellers JSONB NOT NULL DEFAULT '[]'::jsonb,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by TEXT DEFAULT get_current_app_role(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bookings_pickup ON bookings (pickup_datetime);
CREATE INDEX IF NOT EXISTS idx_bookings_vehicle_name ON bookings (allocated_vehicle_name);

-- ---------------------------------------------------------------------------
-- 9. RLS: admin + staff only (Section 8). Drivers never see sales data.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['vendors', 'activity_master', 'guests', 'enquiries', 'quotes', 'bookings'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_staff_select', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR SELECT TO authenticated, starciti_app USING (get_current_app_role() IN (''admin'', ''staff''))', t || '_staff_select', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_staff_insert', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR INSERT TO authenticated, starciti_app WITH CHECK (get_current_app_role() IN (''admin'', ''staff''))', t || '_staff_insert', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_staff_update', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR UPDATE TO authenticated, starciti_app USING (get_current_app_role() IN (''admin'', ''staff'')) WITH CHECK (get_current_app_role() IN (''admin'', ''staff''))', t || '_staff_update', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_admin_delete', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR DELETE TO authenticated, starciti_app USING (get_current_app_role() = ''admin'')', t || '_admin_delete', t);
    EXECUTE format('GRANT ALL ON TABLE %I TO starciti_app, authenticated', t);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 10. Invoice issuing: real number in the stored snapshot + due date from payment terms
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION issue_invoice_atomic(
  p_supplier_id UUID,
  p_customer_id UUID,
  p_contract_id UUID,
  p_period_from DATE,
  p_period_to DATE,
  p_total_amount NUMERIC(12, 2),
  p_snapshot_json JSONB,
  p_template_id TEXT,
  p_template_version INT,
  p_issued_by TEXT,
  p_admin_override_reason TEXT DEFAULT NULL,
  p_breakup_json JSONB DEFAULT NULL,
  p_issue_date DATE DEFAULT CURRENT_DATE,
  p_series_prefix TEXT DEFAULT ''
)
RETURNS JSONB AS $$
DECLARE
  v_series RECORD;
  v_next_num INT;
  v_inv_no TEXT;
  v_invoice_id UUID;
  v_locked_count INT;
  v_target_prefix TEXT := COALESCE(p_series_prefix, '');
  v_conflict_found BOOLEAN := TRUE;
  v_terms_days INT;
  v_snapshot JSONB;
BEGIN
  -- 1. Exclusively row-lock the invoice series record for this supplier & prefix
  SELECT * INTO v_series
  FROM invoice_series
  WHERE supplier_id = p_supplier_id
    AND prefix = v_target_prefix
  ORDER BY created_at ASC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO invoice_series (supplier_id, prefix, financial_year, current_number)
    VALUES (p_supplier_id, v_target_prefix, '2026-2027', 1000)
    RETURNING * INTO v_series;
  END IF;

  -- 2. Increment gap-free sequence (skipping any cancelled numbers if conflict exists)
  v_next_num := v_series.current_number + 1;
  WHILE v_conflict_found LOOP
    IF v_series.prefix IS NOT NULL AND LENGTH(TRIM(v_series.prefix)) > 0 THEN
      IF RIGHT(TRIM(v_series.prefix), 1) = '-' THEN
        v_inv_no := TRIM(v_series.prefix) || v_next_num::TEXT;
      ELSE
        v_inv_no := TRIM(v_series.prefix) || '-' || v_next_num::TEXT;
      END IF;
    ELSE
      v_inv_no := v_next_num::TEXT;
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM invoices WHERE invoice_number = v_inv_no
    ) INTO v_conflict_found;

    IF v_conflict_found THEN
      v_next_num := v_next_num + 1;
    END IF;
  END LOOP;

  UPDATE invoice_series
  SET current_number = v_next_num, updated_at = NOW()
  WHERE id = v_series.id;

  -- 2b. The client renders the snapshot before the number exists; stamp the issued number into it
  --     so the stored (immutable) invoice prints its real number instead of a placeholder.
  v_snapshot := replace(p_snapshot_json::text, '__INVOICE_NO__', v_inv_no)::jsonb;

  -- 2c. Due date from the customer's payment terms (the StarCiti sample is due on the issue date)
  SELECT payment_terms_days INTO v_terms_days FROM customers WHERE id = p_customer_id;

  -- 3. Insert permanently locked invoice
  INSERT INTO invoices (
    invoice_number,
    supplier_id,
    customer_id,
    contract_id,
    period_from,
    period_to,
    issue_date,
    due_date,
    total_amount,
    status,
    snapshot_json,
    template_id,
    template_version,
    issued_by,
    locked_at,
    admin_override_reason,
    breakup_json
  ) VALUES (
    v_inv_no,
    p_supplier_id,
    p_customer_id,
    p_contract_id,
    p_period_from,
    p_period_to,
    COALESCE(p_issue_date, CURRENT_DATE),
    COALESCE(p_issue_date, CURRENT_DATE) + make_interval(days => COALESCE(v_terms_days, 30)),
    p_total_amount,
    'locked',
    v_snapshot,
    p_template_id,
    p_template_version,
    p_issued_by,
    NOW(),
    p_admin_override_reason,
    p_breakup_json
  )
  RETURNING id INTO v_invoice_id;

  -- 4. Lock ledger rows for this contract and billing period if contract_id is provided
  IF p_contract_id IS NOT NULL THEN
    UPDATE trip_ledger
    SET is_locked = TRUE,
        invoice_id = v_invoice_id,
        updated_at = NOW()
    WHERE contract_id = p_contract_id
      AND trip_date >= p_period_from
      AND trip_date <= p_period_to
      AND is_locked = FALSE;

    GET DIAGNOSTICS v_locked_count = ROW_COUNT;
  ELSE
    v_locked_count := 0;
  END IF;

  RETURN jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_inv_no,
    'status', 'locked',
    'total_amount', p_total_amount,
    'locked_trips_count', v_locked_count,
    'locked_at', NOW()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION issue_invoice_atomic TO starciti_app;
