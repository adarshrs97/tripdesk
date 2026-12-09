// Tiny registry of "unsaved work" flags so app-level navigation can warn before leaving.
const flags = new Map<string, boolean>();

export function setUnsaved(key: string, value: boolean): void {
  if (value) flags.set(key, true);
  else flags.delete(key);
}

export function hasUnsaved(): boolean {
  return flags.size > 0;
}

export const UNSAVED_LEAVE_MESSAGE = 'You have unsaved itinerary changes. Leave without saving?';

/** True when it is fine to navigate away (nothing unsaved, or the user confirmed). */
export function confirmLeave(confirmFn: (msg: string) => boolean = (m) => window.confirm(m)): boolean {
  return !hasUnsaved() || confirmFn(UNSAVED_LEAVE_MESSAGE);
}
