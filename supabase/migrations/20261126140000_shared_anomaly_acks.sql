-- Acknowledged ledger anomalies are shared by the ledger page and month close, for every office user.
-- The old policy read a session setting that sign-ins never set, so nobody could save an acknowledgement.
DROP POLICY IF EXISTS admin_staff_anomaly_acks ON anomaly_acks;
CREATE POLICY admin_staff_anomaly_acks ON anomaly_acks FOR ALL
  USING (get_current_app_role() IN ('admin', 'staff'))
  WITH CHECK (get_current_app_role() IN ('admin', 'staff'));
ALTER TABLE anomaly_acks ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS anomaly_acks_anomaly_id_key ON anomaly_acks (anomaly_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON anomaly_acks TO authenticated;
