import { test, expect } from './fixtures.js';

// Compact rail (601-1199 px): when it opens, EN/ES go side by side and the 3D label shows (2026-12-07).
const open = async (page, w, h, lang = 'en') => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/index.html?lang=' + lang, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
};
const measure = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const r = (e) => e.getBoundingClientRect();
  const spans = [...q('.rail .lang-toggle').querySelectorAll('span')].map(r);
  const c3d = q('.rail .corner-3d');
  return {
    railW: r(q('.rail')).width,
    spansSameRow: Math.abs(spans[0].y - spans[1].y) < 1,
    spanMinW: Math.min(...spans.map((s) => s.width)),
    spanMinH: Math.min(...spans.map((s) => s.height)),
    labelW: r(q('.rail .c3d-label')).width,
    c3dCut: c3d.scrollWidth > c3d.clientWidth + 1,
    c3dY: r(c3d).y,
    dotsY: [...document.querySelectorAll('.rail .dots a')].map((a) => Math.round(r(a).y)),
  };
});
const expand = async (page) => {
  await page.locator('.rail .dots a').first().focus();
  await page.waitForTimeout(400);
};

for (const lang of ['en', 'es']) {
  for (const [w, h] of [[900, 800], [1100, 700]]) {
    test(`1 open rail shows EN/ES in a row and the 3D label (${lang}) @ ${w}x${h}`, async ({ page }) => {
      await open(page, w, h, lang);
      const closed = await measure(page);
      expect(closed.railW).toBeLessThan(80);
      expect(closed.spansSameRow).toBe(false);
      expect(closed.labelW).toBe(0);
      await expand(page);
      const opened = await measure(page);
      expect(opened.railW).toBeGreaterThan(200);
      expect(opened.spansSameRow).toBe(true);
      expect(opened.spanMinW).toBeGreaterThanOrEqual(44);
      expect(opened.spanMinH).toBeGreaterThanOrEqual(44);
      expect(opened.labelW).toBeGreaterThan(30);
      expect(opened.c3dCut).toBe(false);
      // Nothing in the rail jumps when it opens.
      expect(opened.dotsY).toEqual(closed.dotsY);
      expect(Math.abs(opened.c3dY - closed.c3dY)).toBeLessThan(1);
    });
  }
}

test('2 wide rail (1280) keeps EN/ES in a row and the label', async ({ page }) => {
  await open(page, 1280, 800);
  const m = await measure(page);
  expect(m.spansSameRow).toBe(true);
  expect(m.labelW).toBeGreaterThan(30);
});
