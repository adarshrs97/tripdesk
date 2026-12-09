import { chromium } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import { RenderedInvoice } from '../engine';
import { DayLedgerEntry } from '../engine/types';
import { generateInvoiceHtml, LogbookAnnexureMeta } from './invoiceHtml';
export { generateInvoiceHtml, buildLogbookAnnexureHtml } from './invoiceHtml';
export type { LogbookAnnexureMeta } from './invoiceHtml';

export interface PdfGenerationOptions {
  outputPath?: string;
  screenshotPath?: string;
  annexureEntries?: DayLedgerEntry[];
  ledgerMeta?: LogbookAnnexureMeta;
}

/**
 * Server-side Playwright PDF & Screenshot Generator
 */
export async function generateInvoicePdf(
  invoice: RenderedInvoice,
  options: PdfGenerationOptions = {}
): Promise<{ pdfPath?: string; screenshotPath?: string; pdfBuffer?: Buffer }> {
  const html = generateInvoiceHtml(invoice, options.annexureEntries, options.ledgerMeta);
  const landscape = invoice.layoutData?.layout === 'format_a_monthly';

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } });

  await page.setContent(html, { waitUntil: 'load' });

  let pdfBuffer: Buffer | undefined;

  if (options.outputPath) {
    const dir = path.dirname(options.outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    await page.pdf({
      path: options.outputPath,
      format: 'A4',
      landscape,
      preferCSSPageSize: Boolean(invoice.layoutHtml),
      printBackground: true,
      margin: {
        top: '10mm',
        bottom: '10mm',
        left: '10mm',
        right: '10mm',
      },
    });
    pdfBuffer = fs.readFileSync(options.outputPath);
  }

  if (options.screenshotPath) {
    const sDir = path.dirname(options.screenshotPath);
    if (!fs.existsSync(sDir)) {
      fs.mkdirSync(sDir, { recursive: true });
    }
    // Screenshot page 1
    const invoiceCard = await page.$('.invoice-card');
    if (invoiceCard) {
      await invoiceCard.screenshot({ path: options.screenshotPath });
    } else {
      await page.screenshot({ path: options.screenshotPath, fullPage: false });
    }
  }

  await browser.close();

  return {
    pdfPath: options.outputPath,
    screenshotPath: options.screenshotPath,
    pdfBuffer,
  };
}
