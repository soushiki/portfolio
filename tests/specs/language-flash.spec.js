import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';

// A Spanish page must never show its English markup first.
const PAGES = [
  'index.html',
  'services.html',
  'secop.html',
  'secop-sql.html',
  'nyc311.html',
  'public/html/cat-gacha.html',
  'public/html/formato-medico.html',
  'public/html/ingresos.html',
  'public/html/ingresos-demo.html',
  'public/html/minoscreto.html',
];

// Record what every animation frame would show.
async function record(page) {
  await page.addInitScript(() => {
    window.__frames = [];
    (function tick() {
      if (document.body) window.__frames.push([getComputedStyle(document.body).visibility, document.documentElement.lang]);
      requestAnimationFrame(tick);
    })();
  });
}

const saveEs = (page) => page.addInitScript(() => localStorage.setItem('lang', 'es'));

const slowI18n = (page) =>
  page.route('**/js/i18n.js', async (route) => {
    await new Promise((r) => setTimeout(r, 500));
    await route.continue();
  });

async function expectNoEnglishFrame(page, url) {
  await record(page);
  await slowI18n(page);
  await page.goto('/' + url, { waitUntil: 'load' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page.locator('html')).not.toHaveClass(/i18n-wait/);
  await expect(page.locator('body')).toBeVisible();
  const frames = await page.evaluate(() => window.__frames);
  expect(frames.length).toBeGreaterThan(0);
  expect(frames.filter(([v, l]) => v === 'visible' && l !== 'es')).toEqual([]);
}

test.describe('saved es', () => {
  test.use({ locale: 'en-US' });
  for (const url of PAGES) {
    test(`no English frame on ${url}`, async ({ page }) => {
      await saveEs(page);
      await expectNoEnglishFrame(page, url);
    });
  }

  for (const url of ['index.html', 'secop.html']) {
    test(`?lang=en is never hidden on ${url}`, async ({ page }) => {
      await saveEs(page);
      await record(page);
      await slowI18n(page);
      await page.goto(`/${url}?lang=en`, { waitUntil: 'load' });
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      const frames = await page.evaluate(() => window.__frames);
      expect(frames.length).toBeGreaterThan(0);
      expect(frames.filter(([v]) => v !== 'visible')).toEqual([]);
    });
  }

  test('shows the page when i18n.js never arrives', async ({ page }) => {
    await saveEs(page);
    await record(page);
    await page.route('**/js/i18n.js', (route) => route.abort());
    await page.goto('/index.html', { waitUntil: 'load' });
    await expect.poll(() => page.evaluate(() => window.__frames[0]?.[0])).toBe('hidden');
    await expect(page.locator('body')).toBeVisible({ timeout: 4000 });
  });

  test('cat-gacha keeps the meows and translates once', async ({ page }) => {
    await saveEs(page);
    await page.goto('/public/html/cat-gacha.html', { waitUntil: 'load' });
    expect(await page.evaluate(() => Array.isArray(window.MEOW_CLIPS) && window.MEOW_CLIPS.length)).toBe(12);
    await expect(page.locator('#bannerTitle')).toHaveText('Jardín Real');
    await expect(page.locator('.lang-toggle')).toHaveCount(1);
    await page.locator('.lang-toggle').click();
    await expect(page.locator('#bannerTitle')).toHaveText('Royal Garden');
  });
});

test.describe('Spanish browser, nothing saved', () => {
  test.use({ locale: 'es-CO' });
  test('no English frame on the home page', async ({ page }) => {
    await expectNoEnglishFrame(page, 'index.html');
  });
});

test.describe('Spanish by page default, nothing saved', () => {
  test.use({ locale: 'en-US' });
  test('no English frame on secop', async ({ page }) => {
    await expectNoEnglishFrame(page, 'secop.html');
  });
});

test.describe('no JavaScript', () => {
  test.use({ locale: 'es-CO', javaScriptEnabled: false });
  test('the English page is visible', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('body')).toBeVisible();
    await expect(page.locator('#proj-h')).toBeVisible();
    await expect(page.locator('#proj-h')).toHaveText('Projects');
  });
});

test('the head snippet is the same on every page', () => {
  const snippets = PAGES.map((p) => {
    const html = readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
    const m = html.match(/<style>html\.i18n-wait[\s\S]*?\}\)\(\);<\/script>/);
    expect(m, p).not.toBeNull();
    return m[0].replace(/\r?\n[ \t]*/g, '\n');
  });
  expect(new Set(snippets).size).toBe(1);
});
