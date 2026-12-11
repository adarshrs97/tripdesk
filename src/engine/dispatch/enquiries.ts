import type { CustomerEnquiry } from './types';

/** Days covered by a trip, counting both ends (5th to 7th is 3). */
export const enquiryDays = (start: string, end: string): number => {
  const n = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  return n > 0 ? n : 1;
};

/** Enquiries whose trip has not finished yet, soonest first. Lost ones are left out. */
export const upcomingEnquiries = (list: CustomerEnquiry[], today: string): CustomerEnquiry[] =>
  list.filter((e) => e.status !== 'lost' && (e.endDate || e.startDate) >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
