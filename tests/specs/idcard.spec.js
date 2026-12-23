import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';

const setLang = async (page, l) => {
  await page.evaluate((x) => window.I18N.set(x), l);
  await page.waitForTimeout(100);
};
const open = async (page, w, h, lang = 'en') => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/index.html?lang=' + lang, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
};

for (const lang of ['en', 'es']) {
  test(`G hero has 2 buttons ${lang}`, async ({ page }) => {
    await open(page, 1280, 800, lang);
    await expect(page.locator('#intro .hero-actions .btn')).toHaveCount(2);
    await expect(page.locator('#intro .hero-actions .btn').first()).toHaveClass(/btn-primary/);
    await expect(page.locator('#intro .hero-actions .btn').first()).toHaveAttribute('href', /#projects$/);
    await expect(page.locator('#intro .hero-actions .btn').nth(1)).toHaveAttribute('href', new RegExp((lang === 'en' ? 'english' : 'spanish') + '[.]html'));
    await expect(page.locator('#intro .btn-discuss')).toHaveCount(0);
  });

  test(`H hero buttons on one row ${lang}`, async ({ page }) => {
    await open(page, 1280, 800, lang);
    const tops = await page.locator('#intro .hero-actions .btn').evaluateAll((a) => a.map((e) => e.getBoundingClientRect().top));
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2);
  });
}

test('I axe on #intro', async ({ page }) => {
  await open(page, 1280, 800);
  const res = await new AxeBuilder({ page }).include('#intro').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(res.violations.map((v) => v.id)).toEqual([]);
});

test('4 no next links are left, sections in order', async ({ page }) => {
  await open(page, 1280, 800);
  await expect(page.locator('.next-link')).toHaveCount(0);
  const order = await page.evaluate(() => [...document.querySelectorAll('main section[id]')].map((s) => s.id));
  expect(order).toEqual(['intro', 'projects', 'howtest', 'proof', 'about', 'skills', 'more', 'contact']);
});

for (const lang of ['en', 'es']) {
  test(`5 built-for strip ${lang}`, async ({ page }) => {
    await open(page, 1280, 800, lang);
    await page.locator('.project-notes summary').click();
    const s = page.locator('.built-for');
    await expect(s).toBeVisible();
    await expect(s).toContainText('Ingresos App');
    await expect(s).toContainText('Formato Médico');
    const txt = await page.locator('.project-notes').innerText();
    expect(txt).not.toMatch(/client|cliente/i);
  });
}

for (const [w, h] of [[360, 640], [900, 700], [1280, 800]]) {
  test(`hero no shift on language switch @ ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/index.html?lang=en&motion=calm', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const read = () => page.evaluate(() => ['#intro h1', '#intro .who-role', '#intro .who-fact', '#intro .hero-actions']
      .flatMap((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.height]; }));
    const en = await read();
    await page.evaluate(() => window.I18N.set('es'));
    await page.waitForTimeout(100);
    const es = await read();
    en.forEach((v, i) => expect(Math.abs(v - es[i])).toBeLessThanOrEqual(0.5));
    await expect(page.locator('#intro h1')).toHaveAccessibleName('Sebastian Herrera');
    const ghosts = page.locator('#intro .size-ghost');
    expect(await ghosts.count()).toBe(8);
    expect(await ghosts.evaluateAll((a) => a.every((e) => e.getAttribute('aria-hidden') === 'true'))).toBe(true);
  });
}
