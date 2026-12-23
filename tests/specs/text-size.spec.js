import { test, expect } from './fixtures.js';
import { load, resOverlaps } from './helpers.js';

// Small bugs, round 2 (2026-12-23): 200 % text. A 32 px default font is what the browser's "very large text"
// setting does; only Chromium can be told that here, so WebKit skips this file.
const PAGES = ['/index.html', '/services.html', '/secop.html', '/secop-sql.html', '/nyc311.html',
  ...['minoscreto', 'ingresos', 'ingresos-demo', 'formato-medico'].map((n) => `/public/html/${n}.html`)];
const CUT = '.ck-name';

const cutWords = (page) =>
  page.evaluate((sel) => [...document.querySelectorAll(sel)]
    .filter((e) => e.getClientRects().length && (e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).whiteSpace === 'nowrap'))
    .map((e) => `${e.className || e.tagName} "${e.textContent.trim().slice(0, 40)}"`), CUT);

test.use({
  launchOptions: async ({ browserName }, use) =>
    use(browserName === 'chromium' ? { args: ['--blink-settings=defaultFontSize=32'] } : {}),
  contextOptions: { reducedMotion: 'reduce' },
});
test.skip(({ browserName }) => browserName !== 'chromium', 'default font size is a Chromium switch');

for (const url of PAGES) {
  for (const lang of ['en', 'es']) {
    test(`no sideways scroll, header controls fit: ${url} ${lang}`, async ({ page }) => {
      for (const w of [320, 375, 768, 1280]) {
        await load(page, `${url}?lang=${lang}`, { w, h: 800 });
        await page.waitForTimeout(300);
        const r = await page.evaluate(() => {
          const W = document.documentElement.clientWidth;
          const small = [...document.querySelectorAll('.nav-brand, .nav .lang-toggle, .nav-toggle')]
            .filter((e) => e.getClientRects().length)
            .map((e) => [e.className, e.getBoundingClientRect()])
            .filter(([, b]) => b.left < 0 || b.right > W + 0.5 || b.height < 43.5 || b.width < 43.5)
            .map(([n]) => n);
          const shown = ['.nav-brand', '.nav .lang-toggle', '.nav-toggle'].filter((s) => document.querySelector(s)?.getClientRects().length).length;
          return { fs: getComputedStyle(document.documentElement).fontSize, side: document.documentElement.scrollWidth - W, small, shown };
        });
        expect(r.fs).toBe('32px');
        expect(r.side, `${w}px sideways`).toBeLessThanOrEqual(0);
        expect(r.small, `${w}px header`).toEqual([]);
        if (w <= 375) expect(r.shown, `${w}px brand, language, menu`).toBe(3);
      }
    });
  }
}

test('live names wrap at 320, 360 and 375', async ({ page }) => {
  for (const w of [320, 360, 375]) {
    await load(page, '/index.html?lang=es', { w, h: 800 });
    await page.locator('.tile-checks').scrollIntoViewIfNeeded();
    await expect(page.locator('.checks li .ck-status').first()).toContainText('Correcto');
    expect(await cutWords(page), `${w}px`).toEqual([]);
  }
});

for (const lang of ['en', 'es']) {
  test(`shelf result lines overlap nothing: ${lang}`, async ({ page }) => {
    for (const w of [320, 375, 768, 1280]) {
      await load(page, `/index.html?lang=${lang}`, { w, h: 800 });
      expect(await resOverlaps(page), `${w}px`).toEqual([]);
    }
  });
}
