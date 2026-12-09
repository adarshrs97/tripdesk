-- v1.6.0 client feedback: vendor alternate contact / profit % / no km limit, CNG + Petrol,
-- vehicle features, Group customers, driver pay %, admin "approve anyway" for temporary drivers.

ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS alt_contact_person text,
  ADD COLUMN IF NOT EXISTS alt_phone text,
  ADD COLUMN IF NOT EXISTS profit_percent numeric(5,2),
  ADD COLUMN IF NOT EXISTS no_km_limit boolean NOT NULL DEFAULT false;

ALTER TABLE public.vehicles DROP CONSTRAINT IF EXISTS vehicles_fuel_type_check;
ALTER TABLE public.vehicles ADD CONSTRAINT vehicles_fuel_type_check
  CHECK (fuel_type = ANY (ARRAY['petrol','diesel','cng','cng_petrol','electric','other']));
ALTER TABLE public.vehicles
  ADD COLUMN IF NOT EXISTS features text[] NOT NULL DEFAULT '{}';

ALTER TABLE public.customers DROP CONSTRAINT IF EXISTS customers_customer_type_check;
ALTER TABLE public.customers ADD CONSTRAINT customers_customer_type_check
  CHECK (customer_type = ANY (ARRAY['individual','agent','corporate','school','hotel','long_term','group']));

ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS pay_mode text NOT NULL DEFAULT 'fixed',
  ADD COLUMN IF NOT EXISTS pay_percent numeric(5,2),
  ADD COLUMN IF NOT EXISTS pay_min_amount numeric(10,2),
  ADD COLUMN IF NOT EXISTS approval_override_reason text,
  ADD COLUMN IF NOT EXISTS approval_override_by text,
  ADD COLUMN IF NOT EXISTS approval_override_at timestamptz;
ALTER TABLE public.drivers DROP CONSTRAINT IF EXISTS drivers_pay_mode_check;
ALTER TABLE public.drivers ADD CONSTRAINT drivers_pay_mode_check CHECK (pay_mode IN ('fixed','percent'));
ALTER TABLE public.drivers DROP CONSTRAINT IF EXISTS drivers_pay_percent_check;
ALTER TABLE public.drivers ADD CONSTRAINT drivers_pay_percent_check CHECK (pay_percent IS NULL OR (pay_percent > 0 AND pay_percent <= 100));
