import { test, expect } from './fixtures.js';
import { load, openMenu, raf2 } from './helpers.js';

// Small bugs, round 2 (2026-12-23): cut words, rotating the phone (200 % text: text-size.spec.js).
const CUT = '.ck-name, .id-card dd, .log-prompt';

const cutWords = (page) =>
  page.evaluate((sel) => [...document.querySelectorAll(sel)]
    .filter((e) => e.getClientRects().length && (e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).whiteSpace === 'nowrap'))
    .map((e) => `${e.className || e.tagName} "${e.textContent.trim().slice(0, 40)}"`), CUT);

for (const lang of ['en', 'es']) {
  test(`live names, hero facts and log prompt wrap, never cut: ${lang}`, async ({ page }) => {
    for (const w of [320, 360, 375]) {
      await load(page, `/index.html?lang=${lang}`, { w, h: 800 });
      await page.locator('#now').scrollIntoViewIfNeeded();
      await expect(page.locator('.checks li .ck-status').first()).toContainText(lang === 'en' ? 'Passed' : 'Correcto');
      expect(await cutWords(page), `${w}px`).toEqual([]);
    }
  });
}

test.describe('rotate to short landscape', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  for (const url of ['/index.html', '/secop.html']) {
    test(`keeps the place and the header still scrolls away: ${url}`, async ({ page }) => {
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => scrollTo({ top: 2000, behavior: 'instant' }));
      await page.waitForTimeout(500);
      await page.setViewportSize({ width: 812, height: 375 });
      await page.waitForTimeout(1000);
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
      const nav = () => page.evaluate(() => {
        const n = document.querySelector('.nav');
        return { pos: getComputedStyle(n).position, bottom: n.getBoundingClientRect().bottom };
      });
      expect((await nav()).pos).toBe('sticky');
      expect((await nav()).bottom).toBeLessThanOrEqual(0.5);

      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await raf2(page);
      expect((await nav()).bottom).toBeGreaterThan(40);
    });
  }

  test('short landscape phone: the menu opens and an in-page link lands on its section', async ({ page }) => {
    await load(page, '/index.html?lang=en&motion=calm', { w: 568, h: 320 });
    expect(await openMenu(page)).toBe(true);
    await expect(page.locator('#nav-links')).toBeVisible();
    await page.locator('#nav-links a[href="#contact"]').click();
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const el = document.getElementById('contact');
      return {
        top: el.getBoundingClientRect().top,
        pad: parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0,
        sm: parseFloat(getComputedStyle(el).scrollMarginTop) || 0,
        end: scrollY >= document.documentElement.scrollHeight - innerHeight - 2,
      };
    });
    expect(r.end || Math.abs(r.top - r.pad - r.sm) <= 4, JSON.stringify(r)).toBe(true);
  });
});
