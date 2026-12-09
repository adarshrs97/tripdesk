// Format 1: Per-Trip Package Pricing Model (e.g. Global Public School)

import { DayLedgerEntry, PerTripPackageParams, Format1RowResult, Format1InvoiceResult, LineExplanation } from '../types';
import { applyRounding, inrWords, toPaise, toRupees } from '../currency';
import { formatMinutesToHM } from '../duration';
import { describeUsageLine } from '../invoiceFormats';

export function calculateFormat1Row(
  entry: DayLedgerEntry,
  params: PerTripPackageParams
): Format1RowResult {
  const vehicleType = entry.vehicleType || 'Sedan';
  const totalMinutes = entry.durationMinutes || 0;
  const totalKm = entry.usedKm || 0;

  const includedMinutes = params.includedHours * 60;
  const additionalMinutes = Math.max(0, totalMinutes - includedMinutes);
  const additionalKm = Math.max(0, totalKm - params.includedKm);

  // Pro-rata by minute for extra hours: (mins / 60) * extraHourRate
  const additionalHoursAmount = Math.round((additionalMinutes / 60) * params.extraHourRate * 100) / 100;
  const additionalKmAmount = additionalKm * params.extraKmRate;

  // Extras billed at actuals on the itemised invoice (Format B "Extras" column)
  const toll = entry.toll || 0;
  const parking = entry.parking || 0;
  const permit = entry.permit || 0;
  const others = (entry.otherCharges || 0) + (entry.airportTax || 0);
  const extrasAmount = toRupees(toPaise(toll) + toPaise(parking) + toPaise(permit) + toPaise(others));
  const extrasParts = [
    toll ? `Toll ${toll}` : '',
    parking ? `Parking ${parking}` : '',
    permit ? `Permit ${permit}` : '',
    others ? `Others ${others}` : '',
  ].filter(Boolean);

  const lineTotalPaise =
    toPaise(params.baseAmount) + toPaise(additionalHoursAmount) + toPaise(additionalKmAmount) + toPaise(extrasAmount);
  const lineTotal = toRupees(lineTotalPaise);

  const explanations: LineExplanation[] = [
    {
      field: 'base_amount',
      label: `Base Package (${params.includedHours}h / ${params.includedKm}km)`,
      calculation: `Fixed package rate`,
      rate: params.baseAmount,
      quantity: 1,
      unit: 'day',
      amount: params.baseAmount,
    },
  ];

  if (additionalMinutes > 0) {
    explanations.push({
      field: 'additional_hours',
      label: `Additional Hours (${formatMinutesToHM(additionalMinutes)})`,
      calculation: `(${additionalMinutes} min / 60) * ₹${params.extraHourRate}/hr`,
      rate: params.extraHourRate,
      quantity: Math.round((additionalMinutes / 60) * 100) / 100,
      unit: 'hours',
      amount: additionalHoursAmount,
    });
  }

  if (additionalKm > 0) {
    explanations.push({
      field: 'additional_km',
      label: `Additional KM (${additionalKm} km)`,
      calculation: `${additionalKm} km * ₹${params.extraKmRate}/km`,
      rate: params.extraKmRate,
      quantity: additionalKm,
      unit: 'km',
      amount: additionalKmAmount,
    });
  }

  if (extrasAmount > 0) {
    explanations.push({
      field: 'extras',
      label: `Extras (${extrasParts.join(', ')})`,
      calculation: 'Toll / parking / permit / others at actuals',
      quantity: 1,
      unit: 'actuals',
      amount: extrasAmount,
    });
  }

  return {
    date: entry.date,
    vehicleType,
    vehicleName: entry.vehiclePlate || '',
    vehicleSlot: entry.vehicleSlot || undefined,
    extrasAmount,
    extrasLabel: extrasParts.join(', '),
    description: describeUsageLine({
      usageLabel: params.usageLabel,
      vehicleType,
      totalMinutes,
      totalKm,
      includedMinutes,
      includedKm: params.includedKm,
    }),
    totalMinutes,
    durationMinutes: totalMinutes,
    durationFormatted: formatMinutesToHM(totalMinutes),
    totalKm,
    usedKm: totalKm,
    baseAmount: params.baseAmount,
    additionalMinutes,
    extraMinutes: additionalMinutes,
    extraHoursFormatted: formatMinutesToHM(additionalMinutes),
    additionalKm,
    extraKm: additionalKm,
    additionalHoursAmount,
    additionalKmAmount,
    lineTotal,
    explanations,
  };
}

export function calculateFormat1Invoice(
  entries: DayLedgerEntry[],
  params: PerTripPackageParams
): Format1InvoiceResult {
  const rows: Format1RowResult[] = [];
  let subtotalPaise = 0;

  for (const entry of entries) {
    // Non-working days (Sunday / Holiday / Leave / No-run) appear in the ledger but are never billed.
    // A row with no KM and no duty time (e.g. an untouched day) is never billed either.
    const hasUsage = (entry.usedKm || 0) > 0 || (entry.durationMinutes || 0) > 0;
    const isNonWorking = ['SUNDAY', 'HOLIDAY', 'NO_RUN', 'LEAVE', 'BREAKDOWN'].includes(entry.dayStatus);
    if (!hasUsage && (isNonWorking || entry.dayStatus === 'RUN' || entry.dayStatus === 'SUBSTITUTE')) {
      continue;
    }
    const rowRes = calculateFormat1Row(entry, params);
    rows.push(rowRes);
    subtotalPaise += toPaise(rowRes.lineTotal);
  }

  const subtotal = toRupees(subtotalPaise);
  const { rounded: totalAmount, roundOff } = applyRounding(subtotal, params.roundingMode || 'down');
  const amountInWords = inrWords(totalAmount);

  const explanations: LineExplanation[] = [
    {
      field: 'subtotal',
      label: 'Subtotal of Vehicle-Days',
      calculation: `Sum of ${rows.length} vehicle-day package rows`,
      quantity: rows.length,
      unit: 'vehicle-days',
      amount: subtotal,
    },
  ];

  return {
    rows,
    subtotal,
    roundOff,
    totalAmount,
    amountInWords,
    explanations,
  };
}
