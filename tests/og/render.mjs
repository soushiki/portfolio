import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const testsDir = path.resolve(here, '..');
const root = path.resolve(testsDir, '..');
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(testsDir, '.pw-browsers');

const { chromium } = await import('@playwright/test');
const browser = await chromium.launch();

// 1. OG card
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 627 } });
  await page.goto(pathToFileURL(path.join(here, 'og-card.html')).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(root, 'assets/images/og-card.png'), clip: { x: 0, y: 0, width: 1200, height: 627 } });
  await page.close();
}

// 2. Icons from the SVG
const svgUrl = 'data:image/svg+xml;base64,' + readFileSync(path.join(root, 'assets/icons/favicon.svg')).toString('base64');
for (const [size, file, bg] of [[32, 'favicon-32.png', null], [180, 'apple-touch-icon.png', '#33335A']]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<!doctype html><html><body style="margin:0;${bg ? `background:${bg};` : ''}"><img src="${svgUrl}" style="display:block;width:${size}px;height:${size}px"></body></html>`);
  await page.waitForFunction(() => document.images[0].complete);
  await page.screenshot({ path: path.join(root, 'assets/icons', file), omitBackground: !bg, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
}

await browser.close();
