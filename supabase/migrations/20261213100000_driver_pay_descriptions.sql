-- Client feedback (drivers, Dec 2026): say what each incentive and extra-work amount was for.
-- Waiting bata needs no change: it uses the existing drivers.daily_bata_rate.
ALTER TABLE driver_attendance ADD COLUMN IF NOT EXISTS commission_note text;
ALTER TABLE driver_attendance ADD COLUMN IF NOT EXISTS other_work_note text;
NOTIFY pgrst, 'reload schema';
