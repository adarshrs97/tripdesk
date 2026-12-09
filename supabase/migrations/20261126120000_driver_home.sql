-- Driver app: one call gives a signed-in driver their vehicle, current contract and assigned bookings,
-- without letting drivers read the customer, contract or booking tables (amounts stay hidden).
CREATE OR REPLACE FUNCTION public.driver_home(p_from date DEFAULT current_date, p_days int DEFAULT 3)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_driver uuid := get_current_app_driver_id();
  v_vehicle uuid;
  v_contract uuid;
  r jsonb;
BEGIN
  IF v_driver IS NULL THEN
    RAISE EXCEPTION 'This sign-in is not linked to a driver. Ask the office to link your user to your driver record.';
  END IF;

  SELECT coalesce(assigned_vehicle_id, current_vehicle_id) INTO v_vehicle FROM drivers WHERE id = v_driver;

  -- Current contract: the latest ledger day for this driver or their vehicle
  SELECT t.contract_id INTO v_contract
  FROM trip_ledger t JOIN contracts c ON c.id = t.contract_id
  WHERE (t.driver_id = v_driver OR (v_vehicle IS NOT NULL AND t.vehicle_id = v_vehicle))
    AND c.status <> 'terminated'
  ORDER BY t.trip_date DESC LIMIT 1;

  SELECT jsonb_build_object(
    'driver', (SELECT jsonb_build_object('id', d.id, 'name', d.name, 'phone', d.phone) FROM drivers d WHERE d.id = v_driver),
    'vehicle', (SELECT jsonb_build_object('id', v.id, 'regNo', v.reg_no, 'displayRegNo', v.display_reg_no, 'makeModel', v.make_model,
                                          'vehicleType', v.vehicle_type, 'currentOdometer', v.current_odometer)
                FROM vehicles v WHERE v.id = v_vehicle),
    'contract', (SELECT jsonb_build_object('id', c.id, 'agreementNo', c.agreement_no, 'customerName', cu.name)
                 FROM contracts c JOIN customers cu ON cu.id = c.customer_id WHERE c.id = v_contract),
    'lastCloseKm', (SELECT t.close_km FROM trip_ledger t
                    WHERE v_vehicle IS NOT NULL AND t.vehicle_id = v_vehicle AND t.close_km IS NOT NULL
                    ORDER BY t.trip_date DESC LIMIT 1),
    'bookings', coalesce((SELECT jsonb_agg(jsonb_build_object(
                    'id', b.id, 'bookingNumber', b.booking_number, 'customerName', b.customer_name, 'customerPhone', b.customer_phone,
                    'pickupDateTime', b.pickup_datetime, 'returnDateTime', b.return_datetime, 'pickupAddress', b.pickup_address,
                    'destination', b.destination, 'specialInstructions', b.special_instructions, 'status', b.status,
                    'vehicleName', b.allocated_vehicle_name) ORDER BY b.pickup_datetime)
                  FROM bookings b
                  WHERE b.allocated_driver_id = v_driver
                    AND coalesce(b.status, '') NOT IN ('cancelled', 'completed', 'invoiced')
                    AND b.pickup_datetime::date BETWEEN p_from AND p_from + p_days), '[]'::jsonb)
  ) INTO r;
  RETURN r;
END;
$$;

REVOKE ALL ON FUNCTION public.driver_home(date, int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.driver_home(date, int) TO authenticated;

-- Locked (invoiced) ledger days are already protected by the trip-lock trigger, which raises a clear error.
-- Restore the driver update policy in case an earlier version of this migration added a lock filter.
DROP POLICY IF EXISTS driver_trip_ledger_update ON trip_ledger;
CREATE POLICY driver_trip_ledger_update ON trip_ledger FOR UPDATE
  USING (get_current_app_role() = 'driver' AND driver_id = get_current_app_driver_id())
  WITH CHECK (get_current_app_role() = 'driver' AND driver_id = get_current_app_driver_id());
