// Pure helpers for the itinerary wizard (tested in src/test/itineraryUi.test.ts).
import { checkAgainstInputs } from '../../engine/itinerary/checks';
import { findPersonalData, removePersonalData } from '../../engine/itinerary/prompt';
import { readClaudeReply, ItineraryPatch } from '../../engine/itinerary/reader';
import { ItineraryContent, ItineraryInputs } from '../../engine/itinerary/types';

export interface ClipboardLike { writeText: (text: string) => Promise<void> }

/** Tries the clipboard; returns 'fallback' when it is missing or refuses. */
export async function copyWithFallback(text: string, clipboard?: ClipboardLike): Promise<'copied' | 'fallback'> {
  if (!clipboard || typeof clipboard.writeText !== 'function') return 'fallback';
  try {
    await clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'fallback';
  }
}

export interface PasteOutcome {
  kind: 'full' | 'partial' | 'patch' | 'none';
  content?: ItineraryContent;
  patch?: ItineraryPatch;
  missingDays?: number[];
  warnings: string[];
  reason?: string;
}

export function pasteOutcome(text: string, expectedDays?: number, inputs?: ItineraryInputs): PasteOutcome {
  if (!text.trim()) return { kind: 'none', warnings: [], reason: 'Nothing was pasted yet.' };
  const r = readClaudeReply(text, expectedDays);
  if (r.ok === 'none') return { kind: 'none', warnings: [], reason: r.reason };
  if (r.ok === 'patch') return { kind: 'patch', patch: r.patch, warnings: [] };
  const warnings = inputs ? checkAgainstInputs(r.content, inputs) : [];
  if (r.ok === 'partial') {
    // Missing days are already reported; drop the day-count warning to avoid saying it twice.
    return { kind: 'partial', content: r.content, missingDays: r.missingDays, warnings: warnings.filter((w) => !/ days but you asked for /.test(w)) };
  }
  return { kind: 'full', content: r.content, warnings };
}

/** Text fields that go into the prompt. */
function promptTexts(i: ItineraryInputs): string {
  const fields = i.mode === 'text'
    ? [i.rawText]
    : [i.start, i.end, i.places, i.vehicle, i.hotelCategory, i.meals, i.mustInclude, i.avoid, i.tone];
  if (i.includeGuestName) fields.push(i.guestName);
  return fields.filter(Boolean).join('\n');
}

export function personalDataWarning(inputs: ItineraryInputs): string | null {
  const { phones, emails } = findPersonalData(promptTexts(inputs));
  if (!phones.length && !emails.length) return null;
  const parts: string[] = [];
  if (phones.length) parts.push(`${phones.length} phone number${phones.length > 1 ? 's' : ''}`);
  if (emails.length) parts.push(`${emails.length} email address${emails.length > 1 ? 'es' : ''}`);
  return `Your trip details contain ${parts.join(' and ')}. Customer contact details should not be sent to Claude.`;
}

const TEXT_KEYS = ['rawText', 'start', 'end', 'places', 'vehicle', 'hotelCategory', 'meals', 'mustInclude', 'avoid', 'tone', 'guestName'] as const;

/** Copy of the inputs with phone numbers and emails removed from every text field. */
export function scrubInputs(inputs: ItineraryInputs): ItineraryInputs {
  const out: ItineraryInputs = { ...inputs };
  for (const k of TEXT_KEYS) {
    const v = out[k];
    if (typeof v === 'string') out[k] = removePersonalData(v);
  }
  return out;
}
