import path from 'node:path';
import { readFileSync, mkdirSync } from 'node:fs';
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

// 3. Per-page OG cards
const PAGES = [
  ['services', 'Services', 'Websites and English–Spanish translation', 'For small businesses · fixed prices · written updates'],
  ['nyc311', 'QA project · API tests', 'A robot that calls New York’s complaints line every morning', '44 automated checks · runs daily at 06:00 Colombia time'],
  ['secop', 'Data project · Bolívar, Colombia', 'The number hidden in the fine print', 'Official label: 2.1% of contracts grow in price. The paperwork: 13.7%.'],
  ['secop-sql', 'SQL playground · Bolívar, Colombia', 'Run the SQL behind the findings', '102,146 public contracts in a database that runs in your browser'],
  ['minoscreto', 'Try it in your browser', 'Minoscreto', 'Hide names in Word and PDF documents before using AI, then put them back'],
  ['ingresos', 'Project · local AI bookkeeping', 'Ingresos App', 'On 103 real September receipts, missed receipts fell from 13 to 5'],
  ['ingresos-demo', 'Demo · invented restaurant', 'Ingresos App: see it working', 'From the day’s papers to a balanced ledger and an Excel workbook'],
  ['formato-medico', 'Project · React + Android', 'Formato Médico', 'Six document types and 10,726 ICD-10 codes searchable offline'],
  ['cat-gacha', 'Game', 'Whisker Gacha', 'A capsule machine where you pull for cats with powers'],
];
mkdirSync(path.join(root, 'assets/images/og'), { recursive: true });
for (const [slug, kicker, title, sub] of PAGES) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 627 } });
  const url = pathToFileURL(path.join(here, 'og-page.html')).href +
    `?kicker=${encodeURIComponent(kicker)}&title=${encodeURIComponent(title)}&sub=${encodeURIComponent(sub)}`;
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const r = await page.evaluate(() => {
    const lh = (el) => parseFloat(getComputedStyle(el).lineHeight);
    const t = document.querySelector('.title'), s = document.querySelector('.sub'), c = document.querySelector('.content');
    return { th: t.getBoundingClientRect().height, tl: lh(t), sh: s.getBoundingClientRect().height, sl: lh(s), sc: c.scrollHeight, ch: c.clientHeight };
  });
  console.log(slug, JSON.stringify(r));
  if (r.th > 3 * r.tl + 2) throw new Error(`og card ${slug}: title too tall`);
  if (r.sh > 2 * r.sl + 2) throw new Error(`og card ${slug}: sub too tall`);
  if (r.sc > r.ch) throw new Error(`og card ${slug}: content overflows`);
  await page.screenshot({ path: path.join(root, 'assets/images/og', slug + '.png'), clip: { x: 0, y: 0, width: 1200, height: 627 } });
  await page.close();
}

await browser.close();
