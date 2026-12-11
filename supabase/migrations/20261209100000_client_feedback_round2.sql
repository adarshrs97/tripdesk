-- Client feedback round 2 (Dec 2026):
--  * Vendors and vehicles are Permanent or On call. On-call vendors keep the terms agreed for the job.
--  * More than one phone number for drivers, vendors and customers (agents are customers).
--  * Driver emergency contact (name, relationship, phone) and a rate for other work.
--  * Vehicle GPS and speed governor certificate dates, and vehicle photos for sales use.

-- Vendors -----------------------------------------------------------------
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS engagement text NOT NULL DEFAULT 'permanent';
ALTER TABLE vendors DROP CONSTRAINT IF EXISTS vendors_engagement_check;
ALTER TABLE vendors ADD CONSTRAINT vendors_engagement_check CHECK (engagement IN ('permanent', 'on_call'));
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS on_call_rate_mode text;
ALTER TABLE vendors DROP CONSTRAINT IF EXISTS vendors_on_call_rate_mode_check;
ALTER TABLE vendors ADD CONSTRAINT vendors_on_call_rate_mode_check
  CHECK (on_call_rate_mode IS NULL OR on_call_rate_mode IN ('lump_sum', 'rate_plus_extras'));
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS on_call_rate numeric;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS toll_extra boolean NOT NULL DEFAULT false;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS parking_extra boolean NOT NULL DEFAULT false;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS other_extras text;
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS extra_phones text[] NOT NULL DEFAULT '{}';

-- Vehicles ----------------------------------------------------------------
-- Existing hired vehicles count as on call; owned and attached ones stay permanent.
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS engagement text;
UPDATE vehicles SET engagement = CASE WHEN ownership = 'hired' THEN 'on_call' ELSE 'permanent' END WHERE engagement IS NULL;
ALTER TABLE vehicles ALTER COLUMN engagement SET DEFAULT 'permanent';
ALTER TABLE vehicles ALTER COLUMN engagement SET NOT NULL;
ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS vehicles_engagement_check;
ALTER TABLE vehicles ADD CONSTRAINT vehicles_engagement_check CHECK (engagement IN ('permanent', 'on_call'));
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS gps_expiry date;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS speed_governor_expiry date;

-- Drivers and customers -----------------------------------------------------
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS extra_phones text[] NOT NULL DEFAULT '{}';
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS emergency_contact_name text;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS emergency_contact_relation text;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS emergency_contact_phone text;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS other_work_rate numeric;
-- Extra pay for other work (washing, errands, standby…), per driver-day.
ALTER TABLE driver_attendance ADD COLUMN IF NOT EXISTS other_work_amount numeric NOT NULL DEFAULT 0;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS extra_phones text[] NOT NULL DEFAULT '{}';

-- Vehicle photos (kept apart so the vehicle list stays light) -------------------
CREATE TABLE IF NOT EXISTS vehicle_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
  image text NOT NULL,
  caption text,
  sort_order integer NOT NULL DEFAULT 0,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT vehicle_photos_image_check CHECK (image LIKE 'data:image/%' AND length(image) < 3000000)
);
CREATE INDEX IF NOT EXISTS vehicle_photos_vehicle_idx ON vehicle_photos (vehicle_id, sort_order);

ALTER TABLE vehicle_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_photos FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vehicle_photos_staff_select ON vehicle_photos;
CREATE POLICY vehicle_photos_staff_select ON vehicle_photos FOR SELECT TO authenticated, starciti_app
  USING (get_current_app_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS vehicle_photos_staff_insert ON vehicle_photos;
CREATE POLICY vehicle_photos_staff_insert ON vehicle_photos FOR INSERT TO authenticated, starciti_app
  WITH CHECK (get_current_app_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS vehicle_photos_staff_update ON vehicle_photos;
CREATE POLICY vehicle_photos_staff_update ON vehicle_photos FOR UPDATE TO authenticated, starciti_app
  USING (get_current_app_role() IN ('admin', 'staff'))
  WITH CHECK (get_current_app_role() IN ('admin', 'staff'));
DROP POLICY IF EXISTS vehicle_photos_staff_delete ON vehicle_photos;
CREATE POLICY vehicle_photos_staff_delete ON vehicle_photos FOR DELETE TO authenticated, starciti_app
  USING (get_current_app_role() IN ('admin', 'staff'));

GRANT SELECT, INSERT, UPDATE, DELETE ON vehicle_photos TO authenticated, starciti_app;

NOTIFY pgrst, 'reload schema';
