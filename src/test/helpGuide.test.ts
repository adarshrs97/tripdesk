import { describe, it, expect } from 'vitest';
import { writeFileSync } from 'fs';
import { GLOSSARY, PAGE_HELP, APP_FLOW, FRAME_TOUR } from '../help/helpContent';
import { buildHelpMarkdown, buildHelpHtml, DOC_PAGE_ORDER } from '../help/helpDocument';

describe('Help, guide mode and the Help & About document', () => {
  it('has a guide for every page, and the document covers every page', () => {
    const views = Object.keys(PAGE_HELP);
    expect(new Set(DOC_PAGE_ORDER)).toEqual(new Set(views));
    for (const [id, h] of Object.entries(PAGE_HELP)) {
      expect(h.summary, id).not.toBe('');
      expect(h.steps.length, id).toBeGreaterThan(0);
      for (const t of h.terms || []) expect(GLOSSARY[t], `${id}:${t}`).toBeDefined();
    }
    for (const f of APP_FLOW) for (const p of f.pages) expect(PAGE_HELP[p]).toBeDefined();
    expect(FRAME_TOUR.every((s) => s.selector?.startsWith('[data-guide='))).toBe(true);
  });

  it('builds the document with flow, relations, rules, roles, pages and glossary', () => {
    const md = buildHelpMarkdown();
    for (const heading of ['## How the work flows', '## How the records relate', '## Rules the app always follows', '## Who can do what', '## Pages', '## Glossary']) {
      expect(md).toContain(heading);
    }
    for (const h of Object.values(PAGE_HELP)) expect(md).toContain(`### ${h.title}`);
    for (const g of Object.values(GLOSSARY)) expect(md).toContain(`**${g.term}**`);

    const html = buildHelpHtml();
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<h2>How the work flows</h2>');
    expect(html).toContain('<table>');
    expect(html).not.toMatch(/<script/i);

    // Keep a copy in the repo: WRITE_HELP_DOC=1 npx vitest run src/test/helpGuide.test.ts
    if (process.env.WRITE_HELP_DOC === '1') writeFileSync('docs/StarCiti_Help_and_About.md', md, 'utf-8');
  });
});

describe('Driver app help', () => {
  it('has the same sections in English and Malayalam, and the document includes the driver guide', async () => {
    const { DRIVER_HELP } = await import('../help/driverHelp');
    expect(DRIVER_HELP.ml.sections.length).toBe(DRIVER_HELP.en.sections.length);
    const md = buildHelpMarkdown();
    expect(md).toContain('## Driver app guide');
    expect(md).toContain('### How the driver app connects to the office');
  });
});
