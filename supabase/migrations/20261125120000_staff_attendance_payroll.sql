-- ==============================================================================
-- Staff, Attendance & Salary (requirements 4.6, 4.2a)
--  * Daily attendance per driver: present / half day / leave / reported but not driving / absent,
--    with trip-type counts for incentives (office, transfer, night, normal) and commission.
--  * Salary advances, recovered from a month's settlement.
--  * Monthly salary settlements (permanent: monthly salary pro-rata; temporary / vendor: per day worked).
-- Idempotent.
-- ==============================================================================

ALTER TABLE drivers ADD COLUMN IF NOT EXISTS day_rate NUMERIC(10, 2);

CREATE TABLE IF NOT EXISTS driver_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  att_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'half_day', 'leave', 'reported_not_driving', 'absent')),
  office_trips INT NOT NULL DEFAULT 0 CHECK (office_trips >= 0),
  transfer_trips INT NOT NULL DEFAULT 0 CHECK (transfer_trips >= 0),
  night_trips INT NOT NULL DEFAULT 0 CHECK (night_trips >= 0),
  normal_trips INT NOT NULL DEFAULT 0 CHECK (normal_trips >= 0),
  commission NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (commission >= 0),
  notes TEXT,
  marked_by TEXT DEFAULT get_current_app_role(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (driver_id, att_date)
);
CREATE INDEX IF NOT EXISTS idx_driver_attendance_date ON driver_attendance (att_date);

CREATE TABLE IF NOT EXISTS salary_advances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  advance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  mode TEXT NOT NULL DEFAULT 'cash' CHECK (mode IN ('cash', 'upi', 'bank_transfer')),
  note TEXT,
  recovered_in_month TEXT,            -- 'YYYY-MM' of the settlement that deducted it
  created_by TEXT DEFAULT get_current_app_role(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_salary_advances_driver ON salary_advances (driver_id, recovered_in_month);

CREATE TABLE IF NOT EXISTS salary_settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
  month TEXT NOT NULL,                -- 'YYYY-MM'
  gross NUMERIC(12, 2) NOT NULL,
  advances_deducted NUMERIC(12, 2) NOT NULL DEFAULT 0,
  net NUMERIC(12, 2) NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  settled_by TEXT DEFAULT get_current_app_role(),
  settled_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (driver_id, month)
);

-- Admin + staff only (Section 8). Drivers see their own attendance and settlements.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['driver_attendance', 'salary_advances', 'salary_settlements'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_staff_all', t);
    EXECUTE format('CREATE POLICY %I ON %I FOR ALL TO authenticated, starciti_app USING (get_current_app_role() IN (''admin'', ''staff'')) WITH CHECK (get_current_app_role() IN (''admin'', ''staff''))', t || '_staff_all', t);
    EXECUTE format('GRANT ALL ON TABLE %I TO starciti_app, authenticated', t);
  END LOOP;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'get_current_app_driver_id') THEN
    EXECUTE 'DROP POLICY IF EXISTS driver_attendance_own_select ON driver_attendance';
    EXECUTE 'CREATE POLICY driver_attendance_own_select ON driver_attendance FOR SELECT TO authenticated, starciti_app USING (get_current_app_role() = ''driver'' AND driver_id = get_current_app_driver_id())';
    EXECUTE 'DROP POLICY IF EXISTS salary_settlements_own_select ON salary_settlements';
    EXECUTE 'CREATE POLICY salary_settlements_own_select ON salary_settlements FOR SELECT TO authenticated, starciti_app USING (get_current_app_role() = ''driver'' AND driver_id = get_current_app_driver_id())';
  END IF;
END $$;
