import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';

const BASE = 'https://sebherr.netlify.app/public/html/';
const PAGES = [
  { name: 'en', file: 'english.html', lang: 'en', pdf: 'Sebastian-Herrera-resume-en.pdf' },
  { name: 'es', file: 'spanish.html', lang: 'es', pdf: 'Sebastian-Herrera-resume-es.pdf' },
];
const path = (p) => '/public/html/' + p.file;

for (const p of PAGES) {
  test(`1 ${p.name}: one h1, lang, canonical`, async ({ page }) => {
    await page.goto(path(p) + '?motion=calm', { waitUntil: 'load' });
    await expect(page.locator('h1')).toHaveCount(1);
    expect(await page.locator('html').getAttribute('lang')).toBe(p.lang);
    expect(await page.locator('link[rel=canonical]').getAttribute('href')).toBe(BASE + p.file);
  });

  test(`2 ${p.name}: download link works`, async ({ page }) => {
    await page.goto(path(p) + '?motion=calm', { waitUntil: 'load' });
    const a = page.locator('.cvtop a[download]');
    await expect(a).toHaveCount(1);
    const href = await a.evaluate((e) => e.href);
    expect(href.endsWith('/public/resume/' + p.pdf)).toBe(true);
    const res = await page.request.get(href);
    expect(res.status()).toBe(200);
  });

  test(`4 ${p.name}: no sideways scroll`, async ({ page }) => {
    for (const [w, h] of [[320, 568], [360, 640], [768, 1024], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(path(p) + '?motion=calm', { waitUntil: 'load' });
      const ok = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(ok, `${w}x${h}`).toBe(true);
    }
  });

  test(`5 ${p.name}: bar links at least 44px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(path(p) + '?motion=calm', { waitUntil: 'load' });
    const links = page.locator('.nav-brand, .nav .lang-toggle a, .cvtop a');
    expect(await links.count()).toBe(5);
    for (let i = 0; i < 5; i++) {
      const b = await links.nth(i).boundingBox();
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(44);
    }
  });

  test(`6 ${p.name}: calm motion has no animation`, async ({ page }) => {
    await page.goto(path(p) + '?motion=calm', { waitUntil: 'load' });
    expect(await page.locator('html').evaluate((e) => e.classList.contains('cv-anim'))).toBe(false);
    expect(await page.locator('.sheet').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    expect(await page.locator('.sheet > h1').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  });

  test(`7 ${p.name}: plays on every visit`, async ({ page }) => {
    await page.goto(path(p), { waitUntil: 'load' });
    expect(await page.locator('html').evaluate((e) => e.classList.contains('cv-anim'))).toBe(true);
    await expect(page.locator('.cv-intro')).toHaveCount(0);
    expect(await page.locator('.sheet').evaluate((e) => getComputedStyle(e).animationName)).toBe('cv-drop');
    await page.waitForTimeout(1800);
    expect(await page.locator('.sheet').evaluate((e) => getComputedStyle(e).transform)).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    const ops = await page.locator('.sheet > :not(.pg-kit)').evaluateAll((a) => a.map((e) => getComputedStyle(e).opacity));
    expect(ops.every((o) => o === '1')).toBe(true);
    await page.reload({ waitUntil: 'load' });
    expect(await page.locator('html').evaluate((e) => e.classList.contains('cv-anim'))).toBe(true);
  });

  test(`8 ${p.name}: OS reduced motion has no animation`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path(p), { waitUntil: 'load' });
    expect(await page.locator('html').evaluate((e) => e.classList.contains('cv-anim'))).toBe(false);
  });

  for (const [w, h] of [[360, 640], [1280, 800]]) {
    for (const colorScheme of ['light', 'dark']) {
      test(`9 ${p.name}: axe ${w}x${h} ${colorScheme}`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        await page.emulateMedia({ colorScheme });
        await page.goto(path(p), { waitUntil: 'load' });
        await page.waitForTimeout(1200);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        expect(r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).join(' | '))).toEqual([]);
      });
    }
  }

  test(`10 ${p.name}: bar hidden in print`, async ({ page }) => {
    await page.goto(path(p) + '?motion=calm', { waitUntil: 'load' });
    await page.emulateMedia({ media: 'print' });
    for (const x of ['.nav', '.cvtop', '.sheet .pg-kit']) expect(await page.locator(x).evaluate((e) => getComputedStyle(e).display), x).toBe('none');
  });
}

for (const file of ['index.html', 'nyc311.html', 'secop.html']) {
  for (const lang of ['en', 'es']) {
    test(`3 ${file} ?lang=${lang}: resume button points to the HTML page`, async ({ page }) => {
      await page.goto(`/${file}?lang=${lang}`, { waitUntil: 'load' });
      const a = page.locator('a.nav-resume');
      await expect(a).toHaveAttribute('href', new RegExp('/public/html/' + (lang === 'en' ? 'english' : 'spanish') + '[.]html([?]lang=' + lang + ')?$'));
      expect(await a.getAttribute('target')).toBeNull();
    });
  }
}
