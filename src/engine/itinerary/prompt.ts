// Prompt builders for the claude.ai copy/paste bridge. Prompts never carry prices,
// customer phone/email, or (unless ticked) the guest name.
import { ItineraryContent, ItineraryInputs, SectionKey, StrippedContent, stripIds } from './types';

export const PROMPT_VERSION = 1;

const PHONE_RE = /\+?\d[\d\s\-().]{8,}\d/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const digitCount = (s: string) => s.replace(/\D/g, '').length;
const isPhone = (s: string) => { const n = digitCount(s); return n >= 10 && n <= 13; };

export function findPersonalData(text: string): { phones: string[]; emails: string[] } {
  return {
    phones: (text.match(PHONE_RE) ?? []).filter(isPhone),
    emails: text.match(EMAIL_RE) ?? [],
  };
}

export function removePersonalData(text: string): string {
  return text
    .replace(EMAIL_RE, '')
    .replace(PHONE_RE, (m) => (isPhone(m) ? '' : m))
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const SCHEMA = `{
  "schemaVersion": 1,
  "title": "string",
  "tagline": "string, one catchy line",
  "summary": "string, 2-3 warm sentences",
  "trip": { "start": "string", "end": "string", "days": 0, "nights": 0, "groupSize": 0, "vehicle": "string" },
  "highlights": ["string"],
  "days": [
    {
      "day": 1,
      "date": "YYYY-MM-DD (optional)",
      "title": "string",
      "theme": "string (optional)",
      "overnight": "string, place of stay (optional)",
      "items": [
        { "time": "HH:MM (optional)", "title": "string", "detail": "string (optional)", "type": "travel | sight | meal | activity | stay | free" }
      ],
      "driveNote": "string, e.g. 'About 4h drive' (optional)",
      "tip": "string (optional)"
    }
  ],
  "inclusions": ["string"],
  "exclusions": ["string"],
  "packingTips": ["string"],
  "notes": ["string"]
}`;

const RULES = `Rules:
- Tone: catchy, warm and vivid, but honest. No exaggeration.
- Never mention prices, costs, rates or currency.
- Use realistic drive times and distances for Kerala and South India roads.
- If a timing, opening hour or closure is uncertain, write "check locally".
- Keep it concise so the reply is not cut off: short details, a few items per day.
- Do not include any phone numbers or email addresses.`;

const OUTPUT = 'Reply with only one ```json code block and nothing else.';

const clean = (s?: string) => (s ? removePersonalData(s) : '');

function line(label: string, v: string | number | undefined): string {
  return v === undefined || v === '' ? '' : `- ${label}: ${v}\n`;
}

function describeInputs(i: ItineraryInputs): string {
  if (i.mode === 'text' && i.rawText) {
    let out = `Trip request, in the customer's own words:\n${clean(i.rawText)}\n`;
    if (i.includeGuestName && i.guestName) out += `Guest name: ${clean(i.guestName)}\n`;
    return out;
  }
  const group = [
    i.adults ? `${i.adults} adult${i.adults === 1 ? '' : 's'}` : '',
    i.kids ? `${i.kids} child${i.kids === 1 ? '' : 'ren'}` : '',
  ].filter(Boolean).join(', ');
  let out = 'Trip details:\n';
  out += line('Start', clean(i.start));
  out += line('End', clean(i.end));
  out += line('Start date', i.startDate);
  out += line('Number of days', i.days);
  out += line('Group', group);
  out += line('Vehicle', clean(i.vehicle));
  out += line('Places to cover', clean(i.places));
  out += line('Interests', i.interests.join(', '));
  out += line('Pace', i.pace);
  out += line('Hotel category', clean(i.hotelCategory));
  out += line('Meals', clean(i.meals));
  out += line('Must include', clean(i.mustInclude));
  out += line('Avoid', clean(i.avoid));
  out += line('Language/tone', clean(i.tone));
  if (i.includeGuestName && i.guestName) out += line('Guest name', clean(i.guestName));
  return out;
}

export function buildCreatePrompt(inputs: ItineraryInputs, company: { name: string; phone?: string }): string {
  // company.phone is intentionally not used: prompts carry no phone numbers.
  return `You are a premium Kerala and South India tour writer at ${removePersonalData(company.name)}. Write a day-by-day itinerary for a customer.

${describeInputs(inputs)}
${RULES}

Return the itinerary as JSON in exactly this shape (every day listed in order, day numbers starting at 1):
${SCHEMA}

${OUTPUT}`;
}

const SECTION_SHAPES: Record<SectionKey, string> = {
  highlights: '["string"]',
  inclusions: '["string"]',
  exclusions: '["string"]',
  packingTips: '["string"]',
  notes: '["string"]',
  summary: '"string"',
};

export function buildEditPrompt(
  content: ItineraryContent,
  scope: { kind: 'whole' } | { kind: 'day'; dayId: string } | { kind: 'section'; section: SectionKey },
  instruction: string,
): string {
  const stripped: StrippedContent = stripIds(content);
  const ask = removePersonalData(instruction);
  const head = 'You are a premium Kerala and South India tour writer. Below is an existing itinerary as JSON, followed by a change request.';
  const json = JSON.stringify(stripped, null, 2);

  if (scope.kind === 'day') {
    const day = content.days.find((d) => d.id === scope.dayId);
    const n = day ? day.day : 1;
    return `${head}

Current itinerary (for context):
\`\`\`json
${json}
\`\`\`

Change request for Day ${n} only: ${ask}

${RULES}

Return only Day ${n}, rewritten, in exactly this shape. Keep "day": ${n}:
{
  "replace": "day",
  "day": ${n},
  "data": { "day": ${n}, "title": "string", "theme": "string (optional)", "overnight": "string (optional)", "items": [ { "time": "HH:MM (optional)", "title": "string", "detail": "string (optional)", "type": "travel | sight | meal | activity | stay | free" } ], "driveNote": "string (optional)", "tip": "string (optional)" }
}

${OUTPUT}`;
  }

  if (scope.kind === 'section') {
    return `${head}

Current itinerary (for context):
\`\`\`json
${json}
\`\`\`

Change request for the "${scope.section}" section only: ${ask}

${RULES}

Return only that section, in exactly this shape:
{
  "replace": "section",
  "section": "${scope.section}",
  "data": ${SECTION_SHAPES[scope.section]}
}

${OUTPUT}`;
  }

  return `${head}

Current itinerary:
\`\`\`json
${json}
\`\`\`

Change request: ${ask}

${RULES}

Return the complete updated itinerary in exactly this shape:
${SCHEMA}

${OUTPUT}`;
}

export function buildContinuePrompt(content: ItineraryContent, missingDays: number[]): string {
  const stripped = stripIds(content);
  const list = missingDays.join(', ');
  return `Your last reply was cut off. Here is the itinerary so far as JSON:
\`\`\`json
${JSON.stringify(stripped, null, 2)}
\`\`\`

Days still missing: ${list}.

${RULES}

Send the complete itinerary again, keeping the existing days exactly as they are and adding the missing days (${list}), in this shape:
${SCHEMA}

Keep each day short so the reply is not cut off.

${OUTPUT}`;
}

export function buildFixPrompt(): string {
  return `I could not read your last reply. Please send the itinerary again in the correct format: valid JSON matching the schema below, with straight double quotes and no trailing commas.

${SCHEMA}

${OUTPUT}`;
}
