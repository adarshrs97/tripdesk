-- Drivers, vehicles and holidays could be read but not saved by anyone (no write policy), so every edit was refused.
DROP POLICY IF EXISTS rls_write_drivers ON drivers;
CREATE POLICY rls_write_drivers ON drivers FOR ALL
  USING (get_current_app_role() IN ('admin', 'staff'))
  WITH CHECK (get_current_app_role() IN ('admin', 'staff'));

DROP POLICY IF EXISTS rls_write_vehicles ON vehicles;
CREATE POLICY rls_write_vehicles ON vehicles FOR ALL
  USING (get_current_app_role() IN ('admin', 'staff'))
  WITH CHECK (get_current_app_role() IN ('admin', 'staff'));

DROP POLICY IF EXISTS rls_write_holidays ON holidays;
CREATE POLICY rls_write_holidays ON holidays FOR ALL
  USING (get_current_app_role() = 'admin')
  WITH CHECK (get_current_app_role() = 'admin');
