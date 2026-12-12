-- Client feedback round 6 (Dec 2026):
--  * Referrers: people who are not travel agents (hotel front office, drivers' friends, ...) and send us guests.
--    They get a fixed amount or a percentage once the guest's trip is done. Rewards are recorded per booking.
--  * Vendors: workshops, tyre shops, insurance and spare-parts suppliers can be vendors too, and a
--    maintenance bill or payable can point at the vendor it was paid to.

-- ---------------------------------------------------------------------------
-- 1. Referrers
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS referrers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (length(btrim(name)) > 0),
  organisation TEXT,
  role TEXT,
  phone TEXT,
  alt_phone TEXT,
  email TEXT,
  city TEXT,
  -- the usual reward; can be changed for one booking
  reward_type TEXT NOT NULL DEFAULT 'fixed' CHECK (reward_type IN ('fixed', 'percent')),
  reward_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (reward_value >= 0),
  payout_details TEXT,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT referrers_percent_check CHECK (reward_type <> 'percent' OR reward_value <= 100)
);
CREATE INDEX IF NOT EXISTS referrers_name_idx ON referrers (lower(name));

-- ---------------------------------------------------------------------------
-- 2. Rewards: one per booking (or added by hand for a trip that is not a booking)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS referral_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES referrers(id) ON DELETE RESTRICT,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  booking_number TEXT,
  guest_name TEXT,
  trip_date DATE,
  reward_type TEXT NOT NULL CHECK (reward_type IN ('fixed', 'percent')),
  reward_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (reward_value >= 0),
  -- what a percentage is worked out on (the trip amount before tax, without toll and parking)
  base_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (base_amount >= 0),
  amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  paid_on DATE,
  paid_mode TEXT CHECK (paid_mode IS NULL OR paid_mode IN ('cash', 'upi', 'bank')),
  paid_ref TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT referral_rewards_paid_check CHECK (status <> 'paid' OR paid_on IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS referral_rewards_referrer_idx ON referral_rewards (referrer_id);
CREATE INDEX IF NOT EXISTS referral_rewards_status_idx ON referral_rewards (status);
-- A booking earns its referrer one reward (a cancelled one can be replaced).
CREATE UNIQUE INDEX IF NOT EXISTS referral_rewards_one_per_booking
  ON referral_rewards (booking_id) WHERE booking_id IS NOT NULL AND status <> 'cancelled';

CREATE OR REPLACE FUNCTION referrals_touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS referrers_touch ON referrers;
CREATE TRIGGER referrers_touch BEFORE UPDATE ON referrers FOR EACH ROW EXECUTE FUNCTION referrals_touch();
DROP TRIGGER IF EXISTS referral_rewards_touch ON referral_rewards;
CREATE TRIGGER referral_rewards_touch BEFORE UPDATE ON referral_rewards FOR EACH ROW EXECUTE FUNCTION referrals_touch();

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['referrers', 'referral_rewards'] LOOP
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
-- 3. Vendors: workshops, tyre shops, insurance, spare parts
-- ---------------------------------------------------------------------------
ALTER TABLE vendors DROP CONSTRAINT IF EXISTS vendors_vendor_type_check;
ALTER TABLE vendors ADD CONSTRAINT vendors_vendor_type_check
  CHECK (vendor_type IN ('vehicle', 'hotel', 'activity', 'food', 'guide', 'workshop', 'tyres', 'insurance', 'spares', 'other'));

ALTER TABLE vendor_payables DROP CONSTRAINT IF EXISTS vendor_payables_vendor_type_check;
ALTER TABLE vendor_payables ADD CONSTRAINT vendor_payables_vendor_type_check
  CHECK (vendor_type IN ('attached_vehicle', 'workshop_service', 'fuel_station_credit', 'spare_parts', 'rto_permit', 'tyres', 'insurance', 'other'));

ALTER TABLE vendor_payables ADD COLUMN IF NOT EXISTS vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL;
ALTER TABLE vehicle_service_logs ADD COLUMN IF NOT EXISTS vendor_id UUID REFERENCES vendors(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS vendor_payables_vendor_idx ON vendor_payables (vendor_id);
CREATE INDEX IF NOT EXISTS vehicle_service_logs_vendor_idx ON vehicle_service_logs (vendor_id);

NOTIFY pgrst, 'reload schema';
