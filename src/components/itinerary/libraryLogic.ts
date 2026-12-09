import type { Itinerary } from '../../engine/itinerary/types';

export interface LibraryFilter {
  query: string;
  status?: Itinerary['status'];
  templatesOnly?: boolean;
  linked?: boolean;
}

/** Everything a person might type to find an itinerary: title, number, tags and places in the days. */
export function searchText(it: Itinerary): string {
  const days = it.content?.days ?? [];
  return [
    it.title, it.number, ...it.tags,
    ...days.flatMap((d) => [d.title, d.overnight, ...d.items.map((i) => i.title)]),
  ].filter(Boolean).join(' ').toLowerCase();
}

export function filterLibrary(list: Itinerary[], f: LibraryFilter): Itinerary[] {
  const q = f.query.trim().toLowerCase();
  return list.filter((it) =>
    (!f.status || it.status === f.status) &&
    (!f.templatesOnly || it.isTemplate) &&
    (!f.linked || !!it.quoteId) &&
    (!q || searchText(it).includes(q)));
}

/** Only admins delete; the database also enforces this. */
export const canDelete = (role: string | undefined): boolean => role === 'admin';

/** Query parameters after the `?` in a location hash such as `#itineraries?open=<id>`. */
export const hashParams = (hash: string): URLSearchParams => new URLSearchParams(hash.split('?')[1] || '');

export type DeepLinkDecision = 'wrong-company' | 'confirm' | 'go';

/** What to do with a deep link: refuse another company's record, ask before losing edits, or go. */
export function deepLinkDecision(a: { supplierId: string; activeSupplierId: string; dirty: boolean }): DeepLinkDecision {
  if (a.supplierId !== a.activeSupplierId) return 'wrong-company';
  return a.dirty ? 'confirm' : 'go';
}
