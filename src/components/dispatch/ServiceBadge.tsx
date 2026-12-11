import React from 'react';
import { ServiceType, SERVICE_TYPE_LABELS } from '../../engine/dispatch/types';

const STYLES: Record<ServiceType, string> = {
  tour_package: 'bg-violet-100 text-violet-800 border-violet-200',
  day_trip: 'bg-sky-50 text-sky-800 border-sky-200',
  taxi: 'bg-paper text-ink-soft border-line',
  contract: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  other: 'bg-paper text-ink-soft border-line',
};

/** Small pill showing what kind of service an enquiry, quote or booking is. */
export const ServiceBadge: React.FC<{ type: ServiceType }> = ({ type }) => (
  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border whitespace-nowrap ${STYLES[type]}`}>{SERVICE_TYPE_LABELS[type].replace(' (monthly / long-term)', '')}</span>
);
