-- Itinerary builder: itineraries table, number sequence/function, updated_at trigger, RLS (same as quotes).

CREATE SEQUENCE IF NOT EXISTS itinerary_seq START 1;

CREATE OR REPLACE FUNCTION next_itinerary_number() RETURNS text
LANGUAGE sql VOLATILE AS $$
  SELECT 'IT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('itinerary_seq')::text, 3, '0')
$$;

CREATE TABLE IF NOT EXISTS itineraries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number          text NOT NULL UNIQUE DEFAULT next_itinerary_number(),
  title           text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'sent')),
  supplier_id     text NOT NULL,
  inputs          jsonb NOT NULL DEFAULT '{}'::jsonb,
  content         jsonb,
  quote_id        uuid REFERENCES quotes(id) ON DELETE SET NULL,
  duplicated_from uuid REFERENCES itineraries(id) ON DELETE SET NULL,
  tags            text[] NOT NULL DEFAULT '{}',
  is_template     boolean NOT NULL DEFAULT false,
  history         jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by      text DEFAULT get_current_app_role(),
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_itineraries_quote ON itineraries (quote_id);
CREATE INDEX IF NOT EXISTS idx_itineraries_supplier ON itineraries (supplier_id);

CREATE OR REPLACE FUNCTION itineraries_touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_itineraries_updated_at ON itineraries;
CREATE TRIGGER trg_itineraries_updated_at BEFORE UPDATE ON itineraries
  FOR EACH ROW EXECUTE FUNCTION itineraries_touch_updated_at();

ALTER TABLE itineraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE itineraries FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS itineraries_staff_select ON itineraries;
CREATE POLICY itineraries_staff_select ON itineraries FOR SELECT TO authenticated, starciti_app
  USING (get_current_app_role() IN ('admin', 'staff'));

DROP POLICY IF EXISTS itineraries_staff_insert ON itineraries;
CREATE POLICY itineraries_staff_insert ON itineraries FOR INSERT TO authenticated, starciti_app
  WITH CHECK (get_current_app_role() IN ('admin', 'staff'));

DROP POLICY IF EXISTS itineraries_staff_update ON itineraries;
CREATE POLICY itineraries_staff_update ON itineraries FOR UPDATE TO authenticated, starciti_app
  USING (get_current_app_role() IN ('admin', 'staff'))
  WITH CHECK (get_current_app_role() IN ('admin', 'staff'));

DROP POLICY IF EXISTS itineraries_admin_delete ON itineraries;
CREATE POLICY itineraries_admin_delete ON itineraries FOR DELETE TO authenticated, starciti_app
  USING (get_current_app_role() = 'admin');

GRANT SELECT, INSERT, UPDATE, DELETE ON itineraries TO authenticated, starciti_app;
GRANT USAGE ON SEQUENCE itinerary_seq TO authenticated, starciti_app;
GRANT EXECUTE ON FUNCTION next_itinerary_number() TO authenticated, starciti_app;
