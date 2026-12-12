/**
 * Builds the downloadable "Help & About" document from helpContent, as Markdown and as a printable
 * HTML page (open it and choose Print → Save as PDF).
 */
import { APP_FLOW, DATA_RULES, GLOSSARY, PAGE_HELP, ROLES } from './helpContent';
import { DRIVER_HELP, DRIVER_RELATIONS } from './driverHelp';
import { APP_BUILD_DATE, APP_NAME, APP_VERSION } from '../config/version';
import type { ViewId } from '../types';

/** Page order in the document follows the work flow. */
export const DOC_PAGE_ORDER: ViewId[] = [
  'dashboard', 'ledger', 'dailytrips', 'driver', 'approvals', 'invoices', 'receivables', 'templates',
  'customers', 'referrers', 'enquiries', 'quotes', 'itineraries', 'bookings', 'tripplanning',
  'fleet', 'compliance', 'staff', 'expenses',
  'flags', 'accounts', 'reports', 'settings', 'suppliers',
];

const RELATIONS: Array<[string, string, string]> = [
  ['Billing entity', 'has many', 'Contracts, invoices, invoice number series'],
  ['Customer', 'has many', 'Contracts, invoices, payments, internal flags'],
  ['Contract', 'has many', 'Dated terms versions (monthly) or rate cards (per trip)'],
  ['Contract', 'has many', 'Daily Trip Ledger rows (one per day per vehicle)'],
  ['Ledger row', 'references', 'Vehicle, driver; locked to one invoice once issued'],
  ['Invoice', 'is one per', 'Contract per month (or a Quick invoice with no contract)'],
  ['Invoice', 'has many', 'Payments (with TDS), credit/debit notes, reminders'],
  ['Enquiry', 'becomes', 'Quote → Booking (one-off) or Contract (long-term)'],
  ['Booking', 'is allocated', 'A vehicle and a verified driver; produces duty slips'],
  ['Driver', 'has many', 'Attendance days, salary advances, monthly settlements'],
  ['Vehicle', 'has', 'Document expiries, fuel entries, EMI schedule'],
  ['Vendor', 'supplies', 'Vehicles and/or drivers'],
];

export function buildHelpMarkdown(): string {
  const out: string[] = [];
  out.push(`# ${APP_NAME} — Help & About`, '', `Version ${APP_VERSION} · ${APP_BUILD_DATE}`, '');
  out.push('## About', '',
    `${APP_NAME} runs a vehicle-hire business end to end: enquiries and quotes, bookings and dispatch, the Daily Trip Ledger, month-end invoicing in the customers' own formats, receivables, driver attendance and pay, fleet compliance, and reports.`, '');
  out.push('## How the work flows', '');
  for (const f of APP_FLOW) out.push(`**${f.stage}** — ${f.text} _(Pages: ${f.pages.map((p) => PAGE_HELP[p].title).join(', ')})_`, '');
  out.push('```', 'Enquiry → Quote → Booking ─┐', '                Contract ──┼→ Daily Trip Ledger → Customer sign-off → Month close → Invoice → Receivables', '   Vehicles / Drivers ─────┘              │                                                   │', '                          Staff attendance & salary            Reports & Accounts ◄───────────┘', '```', '');
  out.push('## How the records relate', '', '| Record | Relation | To |', '|---|---|---|');
  for (const [a, r, b] of RELATIONS) out.push(`| ${a} | ${r} | ${b} |`);
  out.push('', '## Rules the app always follows', '');
  for (const r of DATA_RULES) out.push(`- ${r}`);
  out.push('', '## Who can do what', '', '| Role | Access |', '|---|---|');
  for (const r of ROLES) out.push(`| ${r.role} | ${r.access} |`);
  out.push('', '## Pages', '');
  for (const id of DOC_PAGE_ORDER) {
    const h = PAGE_HELP[id];
    out.push(`### ${h.title}`, '', `_Menu: ${h.menu} · Used by: ${h.who}_`, '', h.summary, '');
    out.push('Steps:', '');
    h.steps.forEach((s, i) => out.push(`${i + 1}. ${s}`));
    out.push('');
    if (h.feedsFrom.length) out.push(`Takes data from: ${h.feedsFrom.join(', ')}.`, '');
    if (h.feedsInto.length) out.push(`Feeds into: ${h.feedsInto.join(', ')}.`, '');
    if (h.tips?.length) {
      for (const t of h.tips) out.push(`> Tip: ${t}`);
      out.push('');
    }
  }
  out.push('## Driver app guide', '', DRIVER_HELP.en.intro, '', '### How the driver app connects to the office', '');
  for (const rel of DRIVER_RELATIONS) out.push(`- ${rel}`);
  out.push('');
  for (const sec of DRIVER_HELP.en.sections) {
    out.push(`### Driver: ${sec.title}`, '');
    for (const pt of sec.points) out.push(`- ${pt}`);
    out.push('');
  }
  out.push('The same guide is in Malayalam inside the driver app (Help button).', '');
  out.push('## Glossary', '');
  for (const g of Object.values(GLOSSARY)) out.push(`- **${g.term}** — ${g.text}`);
  out.push('', '## Getting help in the app', '',
    '- Hover over or tab to an ⓘ icon to read what a field means.',
    '- The ? button at the top right opens this page’s guide, the glossary and this document.',
    '- Turn on **Guide mode** to show a guide at the top of every page and highlight the ⓘ icons.',
    '- **Take the tour** walks through the menu, header and the current page.', '');
  return out.join('\n');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Minimal Markdown → HTML for the constructs buildHelpMarkdown emits. */
function mdToHtml(md: string): string {
  const lines = md.split('\n');
  const html: string[] = [];
  let i = 0;
  const inline = (t: string) =>
    esc(t)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|\s)_(.+?)_(?=\s|$|[.,)])/g, '$1<em>$2</em>');
  while (i < lines.length) {
    const l = lines[i];
    if (l.startsWith('```')) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      html.push(`<pre>${esc(buf.join('\n'))}</pre>`);
      i++;
      continue;
    }
    if (l.startsWith('|')) {
      const rows: string[] = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      const cells = (r: string) => r.split('|').slice(1, -1).map((c) => c.trim());
      const [head, , ...body] = rows;
      html.push(
        `<table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`
      );
      continue;
    }
    if (/^\d+\. /.test(l)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\. /.test(lines[i])) items.push(lines[i++].replace(/^\d+\. /, ''));
      html.push(`<ol>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</ol>`);
      continue;
    }
    if (l.startsWith('- ')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith('- ')) items.push(lines[i++].slice(2));
      html.push(`<ul>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</ul>`);
      continue;
    }
    const h = /^(#{1,3}) (.*)$/.exec(l);
    if (h) html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
    else if (l.startsWith('> ')) html.push(`<p class="tip">${inline(l.slice(2))}</p>`);
    else if (l.trim()) html.push(`<p>${inline(l)}</p>`);
    i++;
  }
  return html.join('\n');
}

export function buildHelpHtml(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(APP_NAME)} – Help and About v${APP_VERSION}</title>
<style>
  @page { size: A4; margin: 16mm 14mm; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #1a1f1d; line-height: 1.5; max-width: 860px; margin: 24px auto; padding: 0 16px; font-size: 14px; }
  h1 { color: #0B6E63; font-size: 26px; margin-bottom: 0; } h2 { color: #0B6E63; border-bottom: 2px solid #0B6E63; padding-bottom: 4px; margin-top: 32px; }
  h3 { margin-top: 24px; margin-bottom: 4px; page-break-after: avoid; }
  table { border-collapse: collapse; width: 100%; margin: 8px 0; font-size: 13px; } th, td { border: 1px solid #9aa5a1; padding: 5px 8px; text-align: left; vertical-align: top; } th { background: #e6efed; }
  pre { background: #f2f5f4; border: 1px solid #c9d2cf; padding: 10px; font-size: 11.5px; overflow-x: auto; }
  .tip { background: #fff7e6; border-left: 4px solid #9A5B12; padding: 6px 10px; }
  em { color: #3d4744; }
</style></head><body>
${mdToHtml(buildHelpMarkdown())}
</body></html>`;
}

function downloadBlob(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export const HELP_DOC_BASENAME = `StarCiti_Help_and_About_v${APP_VERSION}`;

export function downloadHelpDocument(kind: 'html' | 'md'): void {
  if (kind === 'md') downloadBlob(buildHelpMarkdown(), `${HELP_DOC_BASENAME}.md`, 'text/markdown;charset=utf-8');
  else downloadBlob(buildHelpHtml(), `${HELP_DOC_BASENAME}.html`, 'text/html;charset=utf-8');
}
