# AI Itinerary Builder (Claude web bridge) — Design

Date: 2026-12-05 · Status: draft for approval

## Intent

Star Citi staff (non-technical) need to produce impressive, catchy day-by-day
tour itineraries quickly, to send guests on WhatsApp, email or print. They will
use Claude on the web (claude.ai) by hand instead of an API: no API key, no
server AI code, no per-use bill. The app does the structuring; Claude does the
writing; staff copy and paste between them, guided at every step.

## Goals

- Collect trip inputs in a structured form, or accept a free-text request.
- One click copies a complete prompt (instructions + trip data) for claude.ai.
- Paste Claude's whole reply back; the app turns it into a beautiful, editable itinerary.
- Output: print / Save as PDF, email (text + PDF), WhatsApp-formatted text.
- Save itineraries in a library; reuse, duplicate, edit.
- "Edit with AI": change one day/section or the whole thing via a text instruction, through the same bridge.
- A wizard with a guide box at every step telling the user exactly what to do next.
- Itineraries stand alone; optionally linked to any quote.

## Non-goals

- No Claude API / server-side AI calls (possible later; the data format is designed so an API could slot in).
- No live maps, distances or bookings.
- No pricing from the AI.

## Anti-goals (failure even if it "works")

- Staff get stuck on a paste error with no clear next step.
- The AI invents prices, or guest phone numbers/names are sent to Claude without need.
- A cut-off reply silently loses days.
- Output looks plain or generic — it must look premium.

## Constraints

- React/TS/Vite/Tailwind front end, self-hosted Supabase (Postgres + RLS). Same patterns as existing services (`src/services/*Service.ts`) and views.
- Migration file under `supabase/migrations/`, DB backed up before applying, applied to live and test DBs.
- Staff and admin can use it; drivers cannot (same RLS approach as quotes).
- Works offline-of-AI: everything except the claude.ai step happens in the app.
- Clipboard needs a secure context (https tunnel / localhost); provide a "select all" text box fallback.

## Approaches considered

- **A. JSON reply** — exact, but brittle on truncated/altered pastes.
- **B. Tagged plain text** — forgiving, but more guessing and drift.
- **C. JSON in a code block with a tolerant reader (chosen)** — exact when it works; the app repairs common paste faults, keeps complete days from a cut-off reply, and offers a ready "continue" prompt. Supports partial (one-day) edits cleanly.

## Design

### Where it lives
- New sidebar item **Itineraries** (view id `itineraries`), under the sales group near Quotes. Also in Ctrl+K search and Help.
- Quote Builder gets a small "Itinerary" box: link existing / create from this quote / open linked.

### Data (new table `itineraries`)
id, number (e.g. IT-2026-001), title, status (draft | ready | sent), supplier_id,
inputs jsonb (form or raw text), content jsonb (the itinerary — schema below),
quote_id (nullable FK to quotes), duplicated_from (nullable), tags text[],
is_template boolean, created_by, created_at, updated_at, and a small
`history jsonb[]` of previous `content` versions (last 10) so an AI edit can be undone.

### Itinerary content schema (what Claude returns)
```
{ "title", "tagline", "summary",
  "trip": { "start", "end", "days", "nights", "groupSize", "vehicle" },
  "highlights": [string],
  "days": [ { "day": 1, "date"?, "title", "theme"?, "overnight"?,
              "items": [ { "time"?, "title", "detail"?, "type": "travel|sight|meal|activity|stay|free" } ],
              "driveNote"?, "tip"? } ],
  "inclusions": [string], "exclusions": [string],
  "packingTips": [string], "notes": [string] }
```
Partial edit reply: `{ "replace": "day" , "day": 3, "data": {…day…} }` or
`{ "replace": "section", "section": "inclusions", "data": [...] }` or a full object.
A `schemaVersion` field is included for future change.

### The wizard (each step has a guide box: what this step is, what to do, what comes next)
1. **Start** — New from form · New from free text · From a quote · Duplicate existing.
2. **Trip details** — form: start/end place, dates or days, group (adults/kids), vehicle, places to cover, interests (chips: nature, temples, adventure, honeymoon, family, food…), pace (relaxed/balanced/packed), hotel category, meals, must-include / avoid, language/tone. Or one large free-text box. Quote prefill where linked. Guest name optional and **not** included in the prompt unless ticked.
3. **Copy for Claude** — big button copies the prompt; shows "Open claude.ai" link; fallback text box. Guide: "Paste into a new Claude chat and press Enter. When it finishes, press Copy on its code box."
4. **Paste reply** — large paste box; reads on paste. Outcomes: ✓ read OK → step 5; ⚠ partly read (e.g. 4 of 6 days) → shows what was kept + "Copy continue prompt"; ✗ not readable → plain reason + "Copy fix prompt" that asks Claude to resend in the correct format.
5. **Review & edit** — the beautiful preview, every text editable in place; add/remove/reorder days and items; "Edit with AI" on each day/section and on the whole itinerary.
6. **Share** — Print/Save PDF, Email, WhatsApp (copy formatted text and open WhatsApp), Save, mark Sent, link to quote.

### Edit with AI
User picks scope (one day, one section, whole) and types an instruction ("make day 3 more relaxed, add a boat ride"). App copies a prompt containing the current part (or whole itinerary for context, with only the part to return), then the same paste step; result replaces just that part. Previous version saved to history with Undo.

### Tolerant reader
Extracts the JSON from code fences or surrounding chat text; fixes smart quotes, trailing commas, unclosed brackets/strings at the end; validates against the schema; keeps every complete day; reports missing ones. Pure function, unit-tested with real-world messy samples.

### Prompt
Stored in code as a versioned template: role (premium Kerala/South India tour writer for the company), tone (catchy, warm, vivid but honest), rules (no prices, realistic drive times, flag uncertain timings/closures as "check locally", keep it concise to avoid cut-offs), the exact schema, output "only one ```json code block". Company name/branding taken from the supplier profile.

### Look
- Print/PDF: cover band with title, tagline and company brand; highlights row; day cards with a day badge, icons per item type, timeline line; inclusions/exclusions two-column; footer with contact. A4, page-break per few days.
- WhatsApp text: bold headings with *asterisks*, emojis per item type, short lines, ends with company contact.
- Email: subject from title, body = WhatsApp-style text, PDF attached by the user (Save as PDF), or mailto with text.

### Library
List with search (title, places, tags), filter (status, templates, linked quote), actions: open, duplicate, mark as template, delete (admin, with confirm).

## Decisions after review (author's calls — check these)

1. **Visibility:** same as quotes — all staff and admins of the company see and edit every itinerary; filtered by the active supplier like the quote list. Linking only offers quotes of the same supplier. Delete is admin-only.
2. **What goes to Claude:** only trip facts — places, dates/days, group size (counts), vehicle type, interests, pace, hotel category, meals, must-include/avoid, tone. Never customer phone, email, GSTIN, notes or any price. Guest name only if ticked. Free text is scanned for phone numbers and emails before copying; if found, a warning offers to remove them.
3. **Checking Claude's reply:** warn, never block. Warnings for: day count different from requested, dates not matching, start/end place changed, any ₹/Rs/price-looking amount in the text (offer "remove prices"). Staff can save anyway.
4. **Edits:** every day and item gets a hidden stable id (not sent to Claude; the app re-attaches it). Partial AI edits match by that id, with the day number shown to Claude only as a label. A whole-itinerary AI edit may change the number of days. Both hand edits (on Save) and AI edits go into history; Undo restores the previous saved version.
5. **Numbers:** simple global sequence IT-YYYY-NNN from a DB sequence/function; gaps allowed; duplicates and templates get their own number. Not tied to the invoice series system.
6. **Quote link:** many itineraries can link to one quote; one itinerary links to at most one quote. If the quote is deleted the link is cleared (on delete set null). No automatic refresh when the quote changes; the Quote Builder box lists linked itineraries with "Open" and "Create new from this quote".

## Left to the builder
Exact component split, icon choice, colour palette within the existing brand, number format, how the print layout is rendered (reuse `lib/printInvoice.ts` hidden-frame approach), tests beyond the reader and service.
