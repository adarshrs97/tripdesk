-- Client feedback round 3 (Dec 2026):
--  * Daily trips: separate parking, our cost, commission paid (margin is worked out from these).
--  * Vendors: areas of operation, blocked with a reason. (vendors.notes already exists.)
--  * Drivers: second emergency number, driver-cum-owner marker.
--  * Customers: country, and an optional tourist / transfer tag.

-- toll_parking stays the total the customer pays; parking is the part of it that was parking.
ALTER TABLE daily_trips ADD COLUMN IF NOT EXISTS parking numeric NOT NULL DEFAULT 0;
ALTER TABLE daily_trips ADD COLUMN IF NOT EXISTS cost_amount numeric;
ALTER TABLE daily_trips ADD COLUMN IF NOT EXISTS commission_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE daily_trips ADD COLUMN IF NOT EXISTS commission_to text;
ALTER TABLE daily_trips DROP CONSTRAINT IF EXISTS daily_trips_money_check;
ALTER TABLE daily_trips ADD CONSTRAINT daily_trips_money_check
  CHECK (parking >= 0 AND parking <= toll_parking AND commission_amount >= 0 AND (cost_amount IS NULL OR cost_amount >= 0));

ALTER TABLE vendors ADD COLUMN IF NOT EXISTS operating_areas jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS is_blocked boolean NOT NULL DEFAULT false;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS block_reason text;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS blocked_by text;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS blocked_at timestamptz;
ALTER TABLE vendors DROP CONSTRAINT IF EXISTS vendors_block_reason_check;
ALTER TABLE vendors ADD CONSTRAINT vendors_block_reason_check
  CHECK (NOT is_blocked OR length(btrim(coalesce(block_reason, ''))) > 0);

ALTER TABLE drivers ADD COLUMN IF NOT EXISTS emergency_contact_phone_2 text;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS owner_driver boolean NOT NULL DEFAULT false;

ALTER TABLE customers ADD COLUMN IF NOT EXISTS country text NOT NULL DEFAULT 'India';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS travel_segment text;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS tour_interest text;
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_travel_segment_check;
ALTER TABLE customers ADD CONSTRAINT customers_travel_segment_check
  CHECK (travel_segment IS NULL OR travel_segment IN ('tourist', 'transfer'));
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_tour_interest_check;
ALTER TABLE customers ADD CONSTRAINT customers_tour_interest_check
  CHECK (tour_interest IS NULL OR tour_interest IN ('temples', 'sightseeing', 'both'));

NOTIFY pgrst, 'reload schema';
