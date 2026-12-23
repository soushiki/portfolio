import path from 'node:path';
import http from 'node:http';
import { readFileSync, mkdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const testsDir = path.resolve(here, '..');
const root = path.resolve(testsDir, '..');
process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(testsDir, '.pw-browsers');

// Default: home card + page cards. cat-gacha and icons only when named.
const ONLY = process.argv.slice(2);
const MAX_BYTES = 300 * 1024;
const SIZE = { width: 1200, height: 627 };
const CLIP = { x: 0, y: 0, ...SIZE };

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
const ROOT_PAGES = ['services', 'nyc311', 'secop', 'secop-sql'];

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    if (!file.startsWith(root + path.sep)) throw new Error('outside root');
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const origin = `http://127.0.0.1:${server.address().port}`;

// Shared look of the cards: page background, faint stars, the header's cyan-violet line.
const CARD_CSS = `
  body > * { visibility: hidden !important; }
  body > .og { visibility: visible !important; position: fixed !important; inset: 0; z-index: 9999; width: 1200px; height: 627px; min-height: 0 !important; margin: 0 !important; padding: 0 !important; overflow: hidden; background: var(--bg); display: block !important; text-align: left; }
  .og::before { content: ""; position: absolute; inset: 0; background: url(/assets/images/lanterns/e-stars.webp) center / cover; opacity: .09; }
  .og::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 6px; background: linear-gradient(90deg, transparent, var(--cyan) 12%, #8F86E8 50%, var(--cyan) 88%, transparent); }
  .og p, .og .og-title { position: static; margin: 0; max-width: none; text-shadow: none; }
  .og .og-foot { position: absolute; left: 72px; bottom: 40px; font: 600 28px/1.2 'Barlow', sans-serif; color: var(--muted); }
`;

const HOME_CSS = `
  .og .hero-grid, .og .hero-text, .og .hero-art, .og .hero-art-in { display: contents; }
  .og .hero-text > :not(h1):not(.og-add), .og #top { display: none !important; }
  .og h1#intro-h { position: absolute; left: 72px; top: 76px; margin: 0; font-size: 120px; line-height: 1.08; }
  .og .og-text { position: absolute; left: 72px; top: 356px; }
  .og .og-role { font: 600 42px/1.3 'Barlow', sans-serif; color: var(--text); white-space: nowrap; }
  .og .og-fact { font: 400 34px/1.3 'Barlow', sans-serif; color: var(--cyan); margin-top: 12px !important; white-space: nowrap; }
  .og .og-foot { font-size: 30px; }
  .og .fly-cat { display: none !important; }
  .og svg.hero-cat { position: absolute; right: 40px; top: -6px; width: 489px; height: 502px; }
`;

const PAGE_CSS = `
  .og .og-text { position: absolute; left: 72px; top: 48px; bottom: 100px; width: 730px; display: flex; flex-direction: column; justify-content: center; gap: 20px; }
  .og .og-kicker { font: 600 32px/1.25 'Barlow', sans-serif; color: var(--cyan); }
  .og .og-title { font-family: 'Tektur', sans-serif; font-weight: 700; line-height: 1.12; color: var(--text); text-wrap: balance; }
  .og .og-sub { font: 400 34px/1.3 'Barlow', sans-serif; color: var(--text); text-wrap: pretty; }
  .og .pg-kit { position: absolute !important; left: auto !important; right: 48px !important; top: auto !important; bottom: 100px !important; width: 305px !important; margin: 0 !important; }
`;

async function settle(page) {
  await page.evaluate(async () => {
    await Promise.all(['500 40px Tektur', '700 80px Tektur', '400 34px Barlow', '600 34px Barlow'].map((f) => document.fonts.load(f)));
    await document.fonts.ready;
    const urls = [...document.querySelectorAll('.og image')].map((i) => i.href.baseVal);
    urls.push('/assets/images/lanterns/e-stars.webp');
    await Promise.all([...urls.map((u) => { const i = new Image(); i.src = u; return i.decode(); }), ...[...document.querySelectorAll('.og img')].map((i) => i.decode())]);
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
  });
}

// Bounding box of what an element really paints (SVG masks make its layout box useless).
async function paintedBox(page, selector) {
  const withIt = (await page.screenshot({ clip: CLIP })).toString('base64');
  const hide = await page.addStyleTag({ content: `${selector}, ${selector} * { visibility: hidden !important; }` });
  const without = (await page.screenshot({ clip: CLIP })).toString('base64');
  await hide.evaluate((el) => el.remove());
  return page.evaluate(async (shots) => {
    const [a, b] = await Promise.all(shots.map(async (s) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type: 'image/png' }));
      const ctx = new OffscreenCanvas(1200, 627).getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      return ctx.getImageData(0, 0, 1200, 627).data;
    }));
    let left = 1200, top = 627, right = 0, bottom = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) < 24) continue;
      const x = (i / 4) % 1200, y = Math.floor(i / 4 / 1200);
      left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
    }
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }, [withIt, without]);
}

// Text lines and the cat: inside the card, not touching each other.
async function assertLayout(page, slug, catSelector, gap) {
  const cat = await paintedBox(page, catSelector);
  console.log(slug, 'cat', JSON.stringify(cat));
  // Painted art that reaches an edge of the card is cut off.
  const errors = await page.evaluate(({ cat, gap }) => {
    const card = document.querySelector('.og');
    // One box per rendered line, so a short line beside the art is not counted as the widest one.
    const texts = [...card.querySelectorAll('[data-og]')].flatMap((el) => {
      if (el.matches('h1')) return [{ name: el.dataset.og, el, r: el.getBoundingClientRect() }];
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].map((r) => ({ name: el.dataset.og, el, r }));
    });
    const boxes = [...texts, { name: 'cat', r: cat }];
    const fly = card.querySelector('.fly-name');
    if (fly) boxes.push({ name: 'butterfly', r: fly.getBoundingClientRect() });
    const out = [];
    for (const { name, r, el } of boxes) {
      if (!r.width || !r.height) out.push(`${name} is empty`);
      if (r.left <= 0 || r.top <= 0 || r.right >= 1200 || r.bottom >= 627) out.push(`${name} is cut off ${JSON.stringify(r)}`);
      if (el && name !== 'title' && el.scrollWidth > el.clientWidth + 1) out.push(`${name} overflows`);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.name === b.name || (a.name === 'title' && b.name === 'butterfly')) continue;
        const g = a.name === 'cat' || b.name === 'cat' ? gap : 0;
        if (a.r.left < b.r.right + g && b.r.left < a.r.right + g && a.r.top < b.r.bottom && b.r.top < a.r.bottom) out.push(`${a.name} overlaps ${b.name}`);
      }
    }
    return out;
  }, { cat, gap });
  if (errors.length) throw new Error(`og card ${slug}: ${errors.join('; ')}`);
}

// WhatsApp wants less than 300 KB.
function shrink(file) {
  if (statSync(file).size < MAX_BYTES) return;
  // The first python on PATH may not have Pillow, so try python3 too.
  const pythons = process.env.PYTHON ? [process.env.PYTHON] : ['python', 'python3'];
  const done = pythons.some((python) => spawnSync(python, ['-I', path.join(here, 'quantize.py'), file], { encoding: 'utf8' }).status === 0);
  if (!done) throw new Error(`could not shrink ${file}: needs Python with Pillow (tried ${pythons.join(', ')}; set PYTHON to override).`);
  if (statSync(file).size >= MAX_BYTES) throw new Error(`${file} is still over 300 KB`);
}

async function openSite(url) {
  const context = await browser.newContext({ viewport: SIZE, colorScheme: 'dark', reducedMotion: 'reduce' });
  await context.route('**/*', (route) => (route.request().url().startsWith(origin + '/') ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/${url}?lang=en`, { waitUntil: 'load' });
  await page.addStyleTag({ content: CARD_CSS });
  return page;
}

async function shoot(page, file) {
  await page.screenshot({ path: file, clip: CLIP });
  await page.context().close();
  shrink(file);
  console.log(path.relative(root, file), statSync(file).size, 'bytes');
}

async function homeCard() {
  const page = await openSite('index.html');
  await page.addStyleTag({ content: HOME_CSS });
  await page.evaluate(() => {
    const intro = document.getElementById('intro');
    intro.classList.add('og');
    document.body.append(intro);
    const h1 = document.getElementById('intro-h');
    h1.dataset.og = 'title';
    h1.insertAdjacentHTML('afterend', '<div class="og-add og-text"><p class="og-role" data-og="role">Junior QA · Data · Web developer</p><p class="og-fact" data-og="fact">Tested tools and web apps · Colombia</p></div>');
    intro.insertAdjacentHTML('beforeend', '<p class="og-foot" data-og="foot">sebherr.netlify.app</p>');
  });
  await settle(page);
  await assertLayout(page, 'home', '.og svg.hero-cat', 24);
  await shoot(page, path.join(root, 'assets/images/og-card.png'));
}

async function pageCard([slug, kicker, title, sub]) {
  const page = await openSite(ROOT_PAGES.includes(slug) ? `${slug}.html` : `public/html/${slug}.html`);
  await page.addStyleTag({ content: PAGE_CSS });
  await page.evaluate(({ kicker, title, sub }) => {
    const card = document.createElement('div');
    card.className = 'og';
    card.innerHTML = '<div class="og-text"><p class="og-kicker" data-og="kicker"></p><h2 class="og-title" data-og="title"></h2><p class="og-sub" data-og="sub"></p></div><p class="og-foot" data-og="foot">Sebastian Herrera · sebherr.netlify.app</p>';
    card.querySelector('.og-kicker').textContent = kicker;
    card.querySelector('.og-title').textContent = title;
    card.querySelector('.og-sub').textContent = sub;
    card.append(document.querySelector('.pg-kit'));
    document.body.append(card);
  }, { kicker, title, sub });
  await settle(page);
  // Largest title size that fits in 3 lines without reaching the kitty; narrowest column first.
  // The kitties have different poses: at most 290px high, lowest painted pixel on the bottom line.
  const place = (css) => page.evaluate((css) => {
    const el = document.querySelector('.og .pg-kit');
    for (const [prop, value] of Object.entries(css)) el.style.setProperty(prop, value, 'important');
  }, css);
  let kit = await paintedBox(page, '.og .pg-kit');
  if (kit.height > 290) await place({ width: `${Math.floor((305 * 290) / kit.height)}px` });
  kit = await paintedBox(page, '.og .pg-kit');
  await place({ bottom: `${100 - (621 - kit.bottom)}px` });
  kit = await paintedBox(page, '.og .pg-kit');
  const size = await page.evaluate((kit) => {
    const el = document.querySelector('.og-title');
    for (let px = 84; px >= 68; px -= 2) {
      for (const width of [730, 880, 1056]) {
        Object.assign(el.style, { fontSize: px + 'px', width: width + 'px' });
        const range = document.createRange();
        range.selectNodeContents(el);
        const clear = [...range.getClientRects()].every((r) => r.right + 24 <= kit.left || r.bottom <= kit.top);
        if (clear && el.getBoundingClientRect().height <= 3 * px * 1.12 + 2 && el.scrollWidth <= el.clientWidth) return px;
      }
    }
    return 0;
  }, kit);
  if (!size) throw new Error(`og card ${slug}: title does not fit`);
  const subTooTall = await page.evaluate(() => document.querySelector('.og-sub').getBoundingClientRect().height > 3 * 34 * 1.3 + 2);
  if (subTooTall) throw new Error(`og card ${slug}: sub too tall`);
  await assertLayout(page, slug, '.og .pg-kit', 24);
  await shoot(page, path.join(root, 'assets/images/og', slug + '.png'));
}

// cat-gacha keeps the old template.
async function gachaCard([slug, kicker, title, sub]) {
  const page = await browser.newPage({ viewport: SIZE });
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
  await page.screenshot({ path: path.join(root, 'assets/images/og', slug + '.png'), clip: CLIP });
  await page.close();
}

async function icons() {
  const svgUrl = 'data:image/svg+xml;base64,' + readFileSync(path.join(root, 'assets/icons/favicon.svg')).toString('base64');
  for (const [size, file, bg] of [[32, 'favicon-32.png', null], [180, 'apple-touch-icon.png', '#33335A']]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<!doctype html><html><body style="margin:0;${bg ? `background:${bg};` : ''}"><img src="${svgUrl}" style="display:block;width:${size}px;height:${size}px"></body></html>`);
    await page.waitForFunction(() => document.images[0].complete);
    await page.screenshot({ path: path.join(root, 'assets/icons', file), omitBackground: !bg, clip: { x: 0, y: 0, width: size, height: size } });
    await page.close();
  }
}

const { chromium } = await import('@playwright/test');
const browser = await chromium.launch();
try {
  mkdirSync(path.join(root, 'assets/images/og'), { recursive: true });
  const wanted = ONLY.length ? ONLY : ['home', ...PAGES.map((p) => p[0]).filter((s) => s !== 'cat-gacha')];
  for (const name of wanted) {
    const entry = PAGES.find((p) => p[0] === name);
    if (name === 'home') await homeCard();
    else if (name === 'icons') await icons();
    else if (name === 'cat-gacha') await gachaCard(entry);
    else if (entry) await pageCard(entry);
    else throw new Error(`unknown card: ${name}`);
  }
} finally {
  await browser.close();
  server.close();
}
