// Itinerary builder: renderers for print/PDF HTML, WhatsApp text and email.
import type { ItemType, ItineraryContent, ItineraryDay } from './types';

export interface RenderBrand {
  name: string;
  phone?: string;
  email?: string;
  logoUrl?: string;
}

export const ITEM_EMOJI: Record<ItemType, string> = {
  travel: '🚐',
  sight: '📍',
  meal: '🍽️',
  activity: '🎯',
  stay: '🏨',
  free: '🌿',
};

export const WHATSAPP_LIMIT = 4000;

function esc(s: string | number | undefined | null): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeLogo(url?: string): string | null {
  if (!url) return null;
  const u = url.trim();
  return /^(https?:\/\/|data:image\/)/i.test(u) ? u : null;
}

function tripFacts(c: ItineraryContent): string[] {
  const t = c.trip;
  const facts = [`${t.days} Days / ${t.nights} Nights`];
  if (t.start && t.end) facts.push(`${t.start} → ${t.end}`);
  if (t.groupSize) facts.push(`${t.groupSize} Travellers`);
  if (t.vehicle) facts.push(t.vehicle);
  return facts;
}

function contactLine(brand: RenderBrand): string[] {
  return [brand.phone, brand.email].filter((x): x is string => !!x);
}

// ---------- Print HTML ----------

const CSS = `
@page { size: A4; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Arial, sans-serif; color: #1f2937; background: #fff; font-size: 12.5px; line-height: 1.5; }
.wrap { max-width: 186mm; margin: 0 auto; }
.cover { position: relative; overflow: hidden; border-radius: 18px; padding: 34px 32px 30px; color: #fff;
  background: linear-gradient(135deg, #0f766e 0%, #0e7490 45%, #1e3a8a 100%); }
.cover::before { content: ""; position: absolute; right: -60px; top: -60px; width: 240px; height: 240px; border-radius: 50%; background: rgba(255,255,255,.09); }
.cover::after { content: ""; position: absolute; right: 60px; bottom: -90px; width: 200px; height: 200px; border-radius: 50%; background: rgba(251,191,36,.18); }
.brand { display: flex; align-items: center; gap: 10px; font-size: 12px; letter-spacing: .18em; text-transform: uppercase; opacity: .92; position: relative; z-index: 1; }
.brand img { height: 34px; max-width: 120px; object-fit: contain; background: #fff; border-radius: 8px; padding: 3px; }
.cover h1 { position: relative; z-index: 1; margin: 18px 0 6px; font-family: Georgia, "Times New Roman", serif; font-size: 34px; line-height: 1.12; font-weight: 700; }
.tagline { position: relative; z-index: 1; font-size: 15px; font-style: italic; color: #fde68a; margin: 0 0 16px; }
.facts { position: relative; z-index: 1; display: flex; flex-wrap: wrap; gap: 8px; }
.fact { background: rgba(255,255,255,.16); border: 1px solid rgba(255,255,255,.28); border-radius: 999px; padding: 4px 12px; font-size: 11.5px; font-weight: 600; }
.summary { margin: 18px 4px 6px; font-size: 13.5px; color: #374151; }
h2 { font-family: Georgia, "Times New Roman", serif; color: #0f766e; font-size: 18px; margin: 22px 0 10px; display: flex; align-items: center; gap: 8px; }
h2::after { content: ""; flex: 1; height: 2px; background: linear-gradient(90deg, #fbbf24, transparent); }
.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chip { background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; border-radius: 999px; padding: 5px 13px; font-weight: 600; font-size: 12px; }
.day-card { page-break-inside: avoid; break-inside: avoid; border: 1px solid #e5e7eb; border-radius: 16px; margin: 0 0 14px; overflow: hidden; box-shadow: 0 1px 0 rgba(0,0,0,.03); }
.day-head { display: flex; align-items: center; gap: 14px; padding: 12px 16px; background: linear-gradient(90deg, #ecfeff, #f0fdfa); border-bottom: 1px solid #e5e7eb; }
.badge { flex: none; width: 54px; height: 54px; border-radius: 14px; background: linear-gradient(135deg, #f59e0b, #ea580c); color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; }
.badge small { font-size: 9px; letter-spacing: .14em; text-transform: uppercase; }
.badge b { font-size: 22px; }
.day-title { font-size: 16px; font-weight: 700; color: #134e4a; }
.day-meta { font-size: 11.5px; color: #0e7490; }
.timeline { position: relative; margin: 0; padding: 12px 16px 6px 22px; list-style: none; }
.timeline::before { content: ""; position: absolute; left: 39px; top: 18px; bottom: 18px; width: 2px; background: repeating-linear-gradient(#99f6e4 0 6px, transparent 6px 10px); }
.item { position: relative; display: flex; gap: 12px; padding: 5px 0; }
.dot { flex: none; position: relative; z-index: 1; width: 36px; height: 36px; border-radius: 50%; background: #fff; border: 2px solid #5eead4; display: flex; align-items: center; justify-content: center; font-size: 17px; }
.item-body { padding-top: 2px; }
.time { display: inline-block; font-size: 10.5px; font-weight: 700; color: #b45309; background: #fef3c7; border-radius: 6px; padding: 1px 6px; margin-right: 6px; }
.item-title { font-weight: 650; color: #111827; }
.item-detail { color: #4b5563; font-size: 12px; }
.callouts { display: flex; flex-wrap: wrap; gap: 8px; padding: 4px 16px 14px; }
.callout { flex: 1 1 160px; border-radius: 10px; padding: 7px 11px; font-size: 11.5px; }
.callout.stay { background: #eef2ff; color: #3730a3; }
.callout.drive { background: #f0fdf4; color: #166534; }
.callout.tip { background: #fff7ed; color: #9a3412; }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; page-break-inside: avoid; break-inside: avoid; }
.box { border-radius: 14px; padding: 12px 16px; }
.box.inc { background: #f0fdf4; border: 1px solid #bbf7d0; }
.box.exc { background: #fef2f2; border: 1px solid #fecaca; }
.box h3 { margin: 0 0 6px; font-size: 14px; }
.box ul, .plain { margin: 0; padding: 0; list-style: none; }
.box li, .plain li { padding: 3px 0 3px 22px; position: relative; }
.inc li::before { content: "✔"; position: absolute; left: 2px; color: #16a34a; }
.exc li::before { content: "✖"; position: absolute; left: 2px; color: #dc2626; }
.plain li::before { content: "◆"; position: absolute; left: 4px; color: #f59e0b; font-size: 10px; top: 5px; }
.footer { margin-top: 24px; border-radius: 14px; padding: 16px 20px; background: #134e4a; color: #ccfbf1; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; page-break-inside: avoid; break-inside: avoid; }
.footer b { color: #fff; font-size: 15px; }
.footer .contact span { margin-left: 14px; }
`;

function list(items: string[], cls = 'plain'): string {
  return `<ul class="${cls}">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
}

function dayCard(d: ItineraryDay): string {
  const meta = [d.date, d.theme].filter(Boolean).map(esc).join(' · ');
  const items = d.items
    .map(
      (i) => `<li class="item"><span class="dot">${ITEM_EMOJI[i.type] ?? '•'}</span><div class="item-body">${
        i.time ? `<span class="time">${esc(i.time)}</span>` : ''
      }<span class="item-title">${esc(i.title)}</span>${
        i.detail ? `<div class="item-detail">${esc(i.detail)}</div>` : ''
      }</div></li>`,
    )
    .join('');
  const callouts = [
    d.overnight ? `<div class="callout stay">🌙 <b>Overnight:</b> ${esc(d.overnight)}</div>` : '',
    d.driveNote ? `<div class="callout drive">🛣️ <b>On the road:</b> ${esc(d.driveNote)}</div>` : '',
    d.tip ? `<div class="callout tip">💡 <b>Tip:</b> ${esc(d.tip)}</div>` : '',
  ].join('');
  return `<section class="day-card"><div class="day-head"><div class="badge"><small>Day</small><b>${esc(d.day)}</b></div><div><div class="day-title">${esc(
    d.title,
  )}</div>${meta ? `<div class="day-meta">${meta}</div>` : ''}</div></div><ol class="timeline">${items}</ol>${
    callouts ? `<div class="callouts">${callouts}</div>` : ''
  }</section>`;
}

export function renderPrintHtml(c: ItineraryContent, brand: RenderBrand): string {
  const logo = safeLogo(brand.logoUrl);
  const parts: string[] = [];
  parts.push(
    `<header class="cover"><div class="brand">${logo ? `<img src="${esc(logo)}" alt="">` : ''}<span>${esc(
      brand.name,
    )}</span></div><h1>${esc(c.title)}</h1>${c.tagline ? `<p class="tagline">${esc(c.tagline)}</p>` : ''}<div class="facts">${tripFacts(c)
      .map((f) => `<span class="fact">${esc(f)}</span>`)
      .join('')}</div></header>`,
  );
  if (c.summary) parts.push(`<p class="summary">${esc(c.summary)}</p>`);
  if (c.highlights.length)
    parts.push(`<h2>✨ Trip Highlights</h2><div class="chips">${c.highlights.map((h) => `<span class="chip">${esc(h)}</span>`).join('')}</div>`);
  if (c.days.length) parts.push(`<h2>🗺️ Day by Day</h2>${c.days.map(dayCard).join('')}`);
  if (c.inclusions.length || c.exclusions.length)
    parts.push(
      `<h2>📋 What's Covered</h2><div class="cols"><div class="box inc"><h3>Inclusions</h3>${list(c.inclusions, '')}</div><div class="box exc"><h3>Exclusions</h3>${list(
        c.exclusions,
        '',
      )}</div></div>`,
    );
  if (c.packingTips.length) parts.push(`<h2>🎒 Packing Tips</h2>${list(c.packingTips)}`);
  if (c.notes.length) parts.push(`<h2>📝 Good to Know</h2>${list(c.notes)}`);
  const contact = contactLine(brand).map((x) => `<span>${esc(x)}</span>`).join('');
  parts.push(`<footer class="footer"><div><b>${esc(brand.name)}</b><div>Plan your journey with us</div></div><div class="contact">${contact}</div></footer>`);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(
    c.title,
  )}</title><style>${CSS}</style></head><body><div class="wrap">${parts.join('')}</div></body></html>`;
}

// ---------- Plain text (WhatsApp / email) ----------

function textBlocks(c: ItineraryContent, brand: RenderBrand, bold: (s: string) => string, italic: (s: string) => string = (s) => s): string[] {
  const blocks: string[] = [];
  const head = [bold(c.title)];
  if (c.tagline) head.push(italic(c.tagline));
  head.push(tripFacts(c).join(' | '));
  if (c.summary) head.push('', c.summary);
  blocks.push(head.join('\n'));
  if (c.highlights.length) blocks.push([bold('✨ Highlights'), ...c.highlights.map((h) => `• ${h}`)].join('\n'));
  for (const d of c.days) {
    const lines = [bold(`Day ${d.day} · ${d.title}`)];
    if (d.date || d.theme) lines.push([d.date, d.theme].filter(Boolean).join(' · '));
    for (const i of d.items) {
      lines.push(`${ITEM_EMOJI[i.type] ?? '•'} ${i.time ? `${i.time} ` : ''}${i.title}`);
      if (i.detail) lines.push(`   ${i.detail}`);
    }
    if (d.overnight) lines.push(`🌙 Overnight: ${d.overnight}`);
    if (d.driveNote) lines.push(`🛣️ ${d.driveNote}`);
    if (d.tip) lines.push(`💡 Tip: ${d.tip}`);
    blocks.push(lines.join('\n'));
  }
  const sec = (t: string, items: string[], mark: string) => {
    if (items.length) blocks.push([bold(t), ...items.map((x) => `${mark} ${x}`)].join('\n'));
  };
  sec('✅ Inclusions', c.inclusions, '•');
  sec('❌ Exclusions', c.exclusions, '•');
  sec('🎒 Packing Tips', c.packingTips, '•');
  sec('📝 Notes', c.notes, '•');
  blocks.push([bold(brand.name), ...contactLine(brand).map((x) => (x.includes('@') ? `✉️ ${x}` : `📞 ${x}`))].join('\n'));
  return blocks;
}

/** Splits an oversized block on line boundaries into chunks of at most `max` chars. */
function splitLines(block: string, max: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const line of block.split('\n')) {
    const l = line.length > max ? line.slice(0, max) : line; // pathological single line
    if (cur && cur.length + 1 + l.length > max) {
      out.push(cur);
      cur = l;
    } else cur = cur ? `${cur}\n${l}` : l;
  }
  if (cur) out.push(cur);
  return out;
}

export function renderWhatsApp(c: ItineraryContent, brand: RenderBrand, limit = WHATSAPP_LIMIT): string[] {
  const SEP = '\n\n';
  const reserve = 16; // room for "\n\n(99/99)"
  const max = limit - reserve;
  const blocks = textBlocks(c, brand, (s) => `*${s}*`, (s) => `_${s}_`).flatMap((b) => (b.length > max ? splitLines(b, max) : [b]));
  const parts: string[] = [];
  let cur = '';
  for (const b of blocks) {
    if (cur && cur.length + SEP.length + b.length > max) {
      parts.push(cur);
      cur = b;
    } else cur = cur ? cur + SEP + b : b;
  }
  if (cur) parts.push(cur);
  if (parts.length === 1) return parts;
  return parts.map((p, i) => `${p}\n\n(${i + 1}/${parts.length})`);
}

export function renderEmail(c: ItineraryContent, brand: RenderBrand): { subject: string; body: string } {
  return { subject: c.title, body: textBlocks(c, brand, (s) => s).join('\n\n') };
}
