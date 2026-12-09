-- Drivers start and finish their allocated bookings from the driver app.
-- Readings go on the booking's duty slip (payload.dutySlip), which the office sees in Bookings and on the invoice.
CREATE OR REPLACE FUNCTION public.driver_booking_trip(
  p_booking uuid, p_action text, p_km int, p_time text,
  p_toll numeric DEFAULT 0, p_parking numeric DEFAULT 0, p_notes text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_driver uuid := get_current_app_driver_id();
  b bookings%ROWTYPE;
  slip jsonb;
  open_min int; close_min int; mins int;
BEGIN
  IF v_driver IS NULL THEN
    RAISE EXCEPTION 'This sign-in is not linked to a driver.';
  END IF;
  SELECT * INTO b FROM bookings WHERE id = p_booking FOR UPDATE;
  IF NOT FOUND OR b.allocated_driver_id IS DISTINCT FROM v_driver THEN
    RAISE EXCEPTION 'This booking is not allocated to you.';
  END IF;
  IF p_time !~ '^\d{1,2}:\d{2}$' THEN
    RAISE EXCEPTION 'Time must be HH:MM.';
  END IF;
  slip := coalesce(b.payload->'dutySlip', jsonb_build_object('bookingId', b.id, 'status', 'dispatched'));

  IF p_action = 'start' THEN
    IF b.status NOT IN ('confirmed', 'dispatched') THEN
      RAISE EXCEPTION 'This trip has already been started or closed.';
    END IF;
    IF p_km IS NULL OR p_km <= 0 THEN RAISE EXCEPTION 'Enter the starting odometer.'; END IF;
    slip := slip || jsonb_build_object('openingKm', p_km, 'openingTime', p_time, 'startedByDriver', true);
    UPDATE bookings SET status = 'running', payload = jsonb_set(coalesce(payload, '{}'::jsonb), '{dutySlip}', slip), updated_at = now()
      WHERE id = p_booking;
  ELSIF p_action = 'finish' THEN
    IF b.status <> 'running' THEN
      RAISE EXCEPTION 'Start the trip before finishing it.';
    END IF;
    IF p_km IS NULL OR p_km < coalesce((slip->>'openingKm')::int, 0) THEN
      RAISE EXCEPTION 'Closing km cannot be less than the starting km.';
    END IF;
    open_min := split_part(slip->>'openingTime', ':', 1)::int * 60 + split_part(slip->>'openingTime', ':', 2)::int;
    close_min := split_part(p_time, ':', 1)::int * 60 + split_part(p_time, ':', 2)::int;
    mins := close_min - open_min;
    IF mins < 0 THEN mins := mins + 1440; END IF;
    slip := slip || jsonb_build_object(
      'closingKm', p_km, 'closingTime', p_time,
      'totalKmRun', p_km - coalesce((slip->>'openingKm')::int, 0),
      'totalHours', round(mins / 60.0, 2),
      'tollAmount', coalesce(p_toll, 0), 'parkingAmount', coalesce(p_parking, 0),
      'customerNotes', p_notes, 'status', 'closed', 'closedByDriver', true);
    UPDATE bookings SET status = 'completed', payload = jsonb_set(coalesce(payload, '{}'::jsonb), '{dutySlip}', slip), updated_at = now()
      WHERE id = p_booking;
  ELSE
    RAISE EXCEPTION 'Unknown action %', p_action;
  END IF;
  RETURN slip;
END;
$$;
REVOKE ALL ON FUNCTION public.driver_booking_trip(uuid, text, int, text, numeric, numeric, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.driver_booking_trip(uuid, text, int, text, numeric, numeric, text) TO authenticated;

-- driver_home now also returns running trips (even from an earlier day) and their opening reading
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
                    'vehicleName', b.allocated_vehicle_name,
                    'openingKm', b.payload->'dutySlip'->'openingKm', 'openingTime', b.payload->'dutySlip'->>'openingTime') ORDER BY b.pickup_datetime)
                  FROM bookings b
                  WHERE b.allocated_driver_id = v_driver
                    AND coalesce(b.status, '') NOT IN ('cancelled', 'completed', 'invoiced')
                    AND (b.status = 'running' OR b.pickup_datetime::date BETWEEN p_from AND p_from + p_days)), '[]'::jsonb)
  ) INTO r;
  RETURN r;
END;
$$;

