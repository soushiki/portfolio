import { test, expect } from './fixtures.js';

// Side bar: stars only between 601 and 1199 px (no lone rocket); the 3D button and its kitty from 1200 px (2026-12-22).
const open = async (page, w, h, lang = 'en') => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/index.html?lang=' + lang, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
};
const dotsY = (page) => page.evaluate(() => [...document.querySelectorAll('.rail .dots a')].map((a) => Math.round(a.getBoundingClientRect().y)));

for (const lang of ['en', 'es']) {
  for (const [w, h] of [[900, 800], [1100, 700]]) {
    test(`1 compact rail opens to labels, no 3D button and no EN/ES (${lang}) @ ${w}x${h}`, async ({ page }) => {
      await open(page, w, h, lang);
      const rail = page.locator('.rail');
      expect((await rail.boundingBox()).width).toBeLessThan(80);
      await expect(page.locator('.rail-3d')).toBeHidden();
      await expect(page.locator('.rail .lang-toggle')).toHaveCount(0);
      const before = await dotsY(page);
      await page.locator('.rail .dots a').first().focus();
      await page.waitForTimeout(400);
      expect((await rail.boundingBox()).width).toBeGreaterThan(200);
      await expect(page.locator('.rail-3d')).toBeHidden();
      // Nothing in the rail jumps when it opens.
      expect(await dotsY(page)).toEqual(before);
    });
  }
  test(`2 wide rail has the 3D button with its kitty and no EN/ES (${lang}) @ 1280`, async ({ page }) => {
    await open(page, 1280, 800, lang);
    await expect(page.locator('.rail .lang-toggle')).toHaveCount(0);
    const a = page.locator('.rail-3d a');
    await expect(a).toBeVisible();
    await expect(a).toHaveText(lang === 'en' ? '3D version' : 'Versión 3D');
    // the label fits on one line inside the button
    expect((await a.locator('span').boundingBox()).width).toBeLessThan((await a.boundingBox()).width - 24);
    expect((await a.boundingBox()).height).toBeLessThan(50);
    await expect(page.locator('.rail-3d .rail-cat')).toBeVisible();
  });
}
