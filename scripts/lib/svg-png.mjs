/** Rasterize an SVG file to PNG with Playwright's Chromium (no ImageMagick SVG delegate needed). */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

export async function svgToPngs(jobs) {
  // jobs: [{ svg, out, width, height?, background? }]
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const j of jobs) {
    const svg = readFileSync(j.svg, 'utf8');
    const h = j.height ?? j.width;
    await page.setViewportSize({ width: j.width, height: h });
    await page.setContent(`<html><body style="margin:0;background:${j.background ?? 'transparent'}"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" style="display:block;width:${j.width}px;height:${h}px;object-fit:contain"></body></html>`);
    await page.waitForFunction(() => document.images[0].complete);
    await page.screenshot({ path: j.out, omitBackground: !j.background });
  }
  await browser.close();
}
