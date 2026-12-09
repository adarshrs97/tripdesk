# AI Itinerary Builder (Claude web bridge) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A standalone Itineraries module where staff build itineraries through a wizard, round-trip with claude.ai by copy/paste, edit, save, share, and optionally link to a quote.

**Architecture:** Pure engine modules (schema/types, prompt builder, tolerant reader, checks, renderers) under `src/engine/itinerary/`, fully unit-tested; a service `src/services/itineraryService.ts` following the `dispatchService` dbSelect/dbUpsert pattern; UI under `src/components/itinerary/`. One migration adds the `itineraries` table with quote-style RLS.

**Tech Stack:** React + TypeScript + Vite + Tailwind, Supabase (Postgres, RLS), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-05-itinerary-builder-design.md`

## Global Constraints

- No Claude API calls anywhere; the only AI step is the user's manual paste in claude.ai.
- Prompt never contains customer phone, email, GSTIN, notes or any price; guest name only when `includeGuestName` is true.
- Reply checks warn, never block saving.
- RLS: select/insert/update for `get_current_app_role() in ('admin','staff')`; delete admin only (copy of `quotes_*` policies).
- Numbers `IT-YYYY-NNN` from a DB function; gaps allowed; duplicates/templates get their own number.
- `quote_id` FK → `quotes(id) on delete set null`; linking offers only quotes with the same `supplier_id`.
- History keeps the last 10 previous `content` versions.
- Back up both DBs before the migration (`backups/pre_itinerary_*.dump`); apply to live (`supabase_db_starcity`) and test (`starciti_postgres`, db `test`).
- Don't touch `pnpm-lock.yaml`. Don't commit unless the user asks (commit steps below are for when committing is approved).
- Dev server shares the live DB: no test records through the UI; stub `supabase` in tests.

## Review Focus

1. Reply pasted with Claude's chat text before/after the code block → reader still extracts the JSON.
2. Reply cut off mid-day → complete days kept, missing days listed, continue-prompt offered.
3. Partial edit reply for a day the user has since deleted → clear error "That day no longer exists", nothing replaced.
4. Clipboard API unavailable (http LAN address) → fallback text box with Select all, no crash.
5. Very long itinerary (14 days) → print layout breaks pages cleanly; WhatsApp text stays under 4,000 chars per message part (split with "(1/2)").

---

### Task 1: Types and content schema

**Files:**
- Create: `src/engine/itinerary/types.ts`
- Test: `src/test/itineraryEngine.test.ts`

**Interfaces:**
- Produces:
  - `type ItemType = 'travel'|'sight'|'meal'|'activity'|'stay'|'free'`
  - `interface ItineraryItem { id: string; time?: string; title: string; detail?: string; type: ItemType }`
  - `interface ItineraryDay { id: string; day: number; date?: string; title: string; theme?: string; overnight?: string; items: ItineraryItem[]; driveNote?: string; tip?: string }`
  - `interface ItineraryContent { schemaVersion: 1; title: string; tagline: string; summary: string; trip: { start: string; end: string; days: number; nights: number; groupSize?: number; vehicle?: string }; highlights: string[]; days: ItineraryDay[]; inclusions: string[]; exclusions: string[]; packingTips: string[]; notes: string[] }`
  - `type SectionKey = 'highlights'|'inclusions'|'exclusions'|'packingTips'|'notes'|'summary'`
  - `interface ItineraryInputs { mode: 'form'|'text'; rawText?: string; start?: string; end?: string; startDate?: string; days?: number; adults?: number; kids?: number; vehicle?: string; places?: string; interests: string[]; pace?: 'relaxed'|'balanced'|'packed'; hotelCategory?: string; meals?: string; mustInclude?: string; avoid?: string; tone?: string; guestName?: string; includeGuestName: boolean }`
  - `interface Itinerary { id; number; title; status: 'draft'|'ready'|'sent'; supplierId; inputs: ItineraryInputs; content: ItineraryContent | null; quoteId?: string; duplicatedFrom?: string; tags: string[]; isTemplate: boolean; history: ItineraryContent[]; createdBy?: string; createdAt; updatedAt }`
  - `INTEREST_OPTIONS: string[]` = nature, temples, adventure, honeymoon, family, food, backwaters, wildlife, beaches, shopping, culture
  - `withIds(c: ItineraryContent): ItineraryContent` (adds uuid ids where missing) and `stripIds(c)` (removes ids for prompts)

- [ ] **Step 1:** test `withIds` gives every day/item an id and keeps existing ids; `stripIds(withIds(x))` deep-equals `x` for a sample without ids.
- [ ] **Step 2:** run `npx vitest run src/test/itineraryEngine.test.ts` → FAIL.
- [ ] **Step 3:** implement in `types.ts` (use `crypto.randomUUID`).
- [ ] **Step 4:** run → PASS. **Step 5:** commit `feat(itinerary): content types`.

### Task 2: Tolerant reader

**Files:** Create `src/engine/itinerary/reader.ts`; Test `src/test/itineraryEngine.test.ts`

**Interfaces:**
- Consumes: Task 1 types.
- Produces:
  - `type ReadResult = { ok: 'full'; content: ItineraryContent } | { ok: 'partial'; content: ItineraryContent; missingDays: number[]; expectedDays: number } | { ok: 'patch'; patch: ItineraryPatch } | { ok: 'none'; reason: string }`
  - `type ItineraryPatch = { replace: 'day'; day: number; data: ItineraryDay } | { replace: 'section'; section: SectionKey; data: unknown }`
  - `readClaudeReply(text: string, expectedDays?: number): ReadResult`

Approach: take the last ```json fence (or first `{` to last `}` if no fence); normalise smart quotes; remove trailing commas; if parse fails, close open strings/brackets by scanning a stack, drop the last incomplete day, retry. Validate required fields; fill missing arrays with `[]`. `reason` is plain English ("No itinerary found in what you pasted.").

- [ ] **Step 1: failing tests** `reader extracts from fenced block with chat text around` (ok 'full', title equals sample); `reader repairs smart quotes and trailing commas`; `reader keeps complete days from cut-off reply` (6-day sample cut in day 5 → ok 'partial', days.length 4, missingDays [5,6]); `reader returns patch for day replace`; `reader returns none for plain prose` (reason contains "No itinerary").
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** run → PASS. **Step 5:** commit.

### Task 3: Prompt builder and privacy scan

**Files:** Create `src/engine/itinerary/prompt.ts`; Test same file.

**Interfaces:**
- Produces:
  - `PROMPT_VERSION = 1`
  - `buildCreatePrompt(inputs: ItineraryInputs, company: { name: string; phone?: string }): string`
  - `buildEditPrompt(content: ItineraryContent, scope: { kind: 'whole' } | { kind: 'day'; dayId: string } | { kind: 'section'; section: SectionKey }, instruction: string): string`
  - `buildContinuePrompt(content: ItineraryContent, missingDays: number[]): string`
  - `buildFixPrompt(): string`
  - `findPersonalData(text: string): { phones: string[]; emails: string[] }` and `removePersonalData(text: string): string`

Prompt text per spec §Prompt: catchy/warm/honest tone, no prices, realistic drive times, mark uncertain timings "check locally", concise, schema shown, "Reply with only one ```json code block". Edit prompts send `stripIds` content and, for day scope, label the day by its current number and ask for the patch shape.

- [ ] **Step 1: failing tests** `create prompt omits guest name unless ticked`; `create prompt contains schema and "only one"`; `create prompt never contains ₹ or digits from a phone in inputs` (inputs.mustInclude has "call 9876543210" → prompt lacks it because builder runs `removePersonalData`); `findPersonalData finds +91 98765 43210 and a@b.com`; `day edit prompt asks for replace:"day"`.
- [ ] Steps 2–5 as usual.

### Task 4: Checks, patch apply, history

**Files:** Create `src/engine/itinerary/checks.ts`; Test same file.

**Interfaces:**
- Produces:
  - `checkAgainstInputs(c: ItineraryContent, inputs: ItineraryInputs): string[]` — warnings: day count ≠ inputs.days; first date ≠ startDate; trip.start/end differ from inputs (case-insensitive contains); price-looking text `/(₹|rs\.?|inr)\s?\d/i`.
  - `stripPrices(c: ItineraryContent): ItineraryContent`
  - `applyPatch(c: ItineraryContent, patch: ItineraryPatch, target: { dayId?: string }): ItineraryContent` — throws `Error('That day no longer exists')` if `dayId` not found; keeps the target day's id; new items get ids.
  - `pushHistory(history: ItineraryContent[], prev: ItineraryContent): ItineraryContent[]` (max 10, newest first)

- [ ] **Step 1: failing tests** `warns on day count mismatch`; `warns on price text`; `applyPatch replaces by id after reorder`; `applyPatch throws for deleted day`; `history capped at 10`.
- [ ] Steps 2–5.

### Task 5: Renderers (print HTML, WhatsApp, email)

**Files:** Create `src/engine/itinerary/render.ts`; Test same file.

**Interfaces:**
- Produces:
  - `renderPrintHtml(c: ItineraryContent, brand: { name: string; phone?: string; email?: string; logoUrl?: string }): string` — full HTML doc, A4, cover band (title, tagline, brand), highlights chips, day cards with timeline and type icons (emoji), inclusions/exclusions two columns, footer contact; `page-break-inside: avoid` per day card.
  - `renderWhatsApp(c, brand): string[]` — *bold* headings, emoji per `ItemType` (travel 🚐, sight 📍, meal 🍽️, activity 🎯, stay 🏨, free 🌿), parts ≤ 4000 chars, suffix "(1/2)" when split.
  - `renderEmail(c, brand): { subject: string; body: string }`
- Print reuses the hidden-frame approach from `src/lib/printInvoice.ts` (add `printHtml(html: string)` export there if not present).

- [ ] **Step 1: failing tests** `whatsapp splits 14-day itinerary into parts ≤ 4000 with (1/n)`; `print html escapes < in titles`; `email subject equals title`.
- [ ] Steps 2–5.

### Task 6: Migration and service

**Files:**
- Create: `supabase/migrations/20261206090000_itineraries.sql`
- Create: `src/services/itineraryService.ts`
- Test: `src/test/itineraryService.test.ts` (uses `testDbHelper.ts` like other DB tests)

Migration: table `itineraries` (columns per spec §Data, `history jsonb not null default '[]'`, `tags text[] default '{}'`), index on `quote_id` and `supplier_id`, function `next_itinerary_number()` returning `'IT-'||year||'-'||lpad(n,3,'0')` from sequence `itinerary_seq` (year from `now()`), default on `number`, `updated_at` trigger, RLS policies copied from `quotes_*`.

**Interfaces:**
- Produces `ItineraryService` static methods: `list(): Promise<Itinerary[]>`, `get(id)`, `create(inputs: ItineraryInputs, opts?: { quoteId?: string; supplierId: string }): Promise<Itinerary>`, `save(it: Itinerary, opts?: { recordHistory?: boolean }): Promise<Itinerary>` (pushes previous content to history when content changed), `duplicate(id): Promise<Itinerary>` (new number, `duplicatedFrom`, status draft, history empty), `undo(id)`, `remove(id)` (admin), `linkQuote(id, quoteId | null)` (rejects different supplier), `listForQuote(quoteId)`, `inputsFromQuote(q: Quote): ItineraryInputs` (only trip facts; never phone/email/prices).

- [ ] **Step 1:** back up DBs (`docker exec supabase_db_starcity pg_dump -U postgres -Fc postgres > backups/pre_itinerary_live.dump`; same for test).
- [ ] **Step 2: failing tests** `create assigns IT-2026-### number`; `duplicate gets new number and duplicatedFrom`; `save records history only when content changes`; `linkQuote rejects other supplier`; `staff cannot delete` (RLS, as in `rls.test.ts`); `inputsFromQuote excludes phone and email`.
- [ ] **Step 3:** apply migration to test DB; run → FAIL on missing service. **Step 4:** implement service. **Step 5:** run → PASS; apply migration to live DB; commit.

### Task 7: Wizard UI

**Files:**
- Create: `src/components/itinerary/ItineraryWizard.tsx`, `GuideBox.tsx`, `TripInputsStep.tsx`, `CopyPromptStep.tsx`, `PasteReplyStep.tsx`
- Modify: `src/types/index.ts` (add `'itineraries'` to `ViewId`), `src/modules/manifest.ts` (module `mod-itineraries`, navParent `customers`, label `Itinerary Builder`, icon `Map`), `src/App.tsx` (route + allowed views list at line ~53)
- Test: `src/test/itineraryUi.test.tsx`

Steps 1–6 per spec §Wizard; every step shows `GuideBox` with title / what to do / what's next. Copy uses `navigator.clipboard.writeText`, falls back to a read-only textarea with "Select all" when it throws or is undefined. Paste step calls `readClaudeReply` on paste; shows full/partial/none states with Copy continue / Copy fix buttons; shows `checkAgainstInputs` warnings with "Remove prices" when relevant. Personal-data warning before copy when `findPersonalData` finds anything.

- [ ] **Step 1: failing tests** (React Testing Library, supabase stubbed): `copy falls back to textarea when clipboard missing`; `partial paste shows "Day 5, Day 6 missing" and continue button`; `prose paste shows fix button`.
- [ ] Steps 2–5.

### Task 8: Editor, Edit with AI, share

**Files:** Create `src/components/itinerary/ItineraryEditor.tsx`, `ItineraryPreview.tsx`, `EditWithAiDialog.tsx`, `ShareBar.tsx`; Test `src/test/itineraryUi.test.tsx`

Preview = the same visual design as print (Tailwind), with inline editable text (contentEditable or inputs on click), add/remove/reorder days and items (up/down buttons). "Edit with AI" on each day, each section, and whole: dialog with instruction box → copy `buildEditPrompt` → paste → `applyPatch` / replace whole → `save(recordHistory)`; Undo button calls `undo`. ShareBar: Print/Save PDF (`printHtml(renderPrintHtml)`), WhatsApp (copy part 1..n, open `https://wa.me/?text=` for part 1), Email (`mailto:` with subject/body), Save, Mark sent, Link quote (dropdown of same-supplier quotes).

- [ ] **Step 1: failing tests** `edit day with AI replaces only that day`; `undo restores previous content`; `whatsapp button copies part 1 of n`.
- [ ] Steps 2–5.

### Task 9: Library, quote link box, search, help

**Files:**
- Create: `src/components/itinerary/ItineraryLibrary.tsx` (search title/places/tags; filters status/template/linked; actions open, duplicate, mark template, delete for admin with confirm)
- Modify: `src/components/dispatch/QuoteBuilderView.tsx` (small "Itineraries" box: list `listForQuote`, Open, Create from this quote → wizard with `inputsFromQuote`), `src/components/common/CommandPalette.tsx` (add itineraries to record search), `src/help/helpContent.ts` (Itinerary Builder topic with the bridge steps), `docs/USER_HANDBOOK.md`
- Test: `src/test/itineraryUi.test.tsx`, regenerate help doc `WRITE_HELP_DOC=1 npx vitest run src/test/helpGuide.test.ts`

- [ ] **Step 1: failing tests** `library search matches place in days`; `delete hidden for staff`.
- [ ] Steps 2–4. **Step 5:** full suite `npm test` → all pass (then `git checkout -- scratch`); `npx tsc --noEmit` clean; `npm run build` OK.

### Task 10: Release

- [ ] Bump `src/config/version.ts` and `package.json` to 1.7.0; build image `starciti-fleet-frontend:v1.7.0`; swap containers as in previous releases (keep v1.6.0 stopped as rollback); check the public link returns 200; click through the wizard signed in using clipboard-only steps (no saves on live except one itinerary the user approves).
