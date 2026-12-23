import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';

const URL = '/public/html/ingresos.html';

test('1 en: measured section structure', async ({ page }) => {
  await page.goto(URL + '?lang=en&motion=calm', { waitUntil: 'load' });
  const s = page.locator('#measured');
  await expect(s).toHaveCount(1);
  await expect(s.locator('table.cs-table')).toHaveCount(2);
  await expect(s.locator('.cs-card')).toHaveCount(4);
  expect(await s.locator('h2').innerText()).toBe('Measured, and what failed');
  const t = await s.locator('table.cs-table').first().innerText();
  expect(t).toContain('0 of 103');
  expect(t).toContain('6.8%');
});

test('1b old figures are gone from the pages', async ({ request }) => {
  for (const path of ['/index.html', URL, '/public/html/english.html', '/public/html/spanish.html']) {
    const html = await (await request.get(path)).text();
    for (const old of ['13 to 5', '13 a 5', '3.4%', '3,4%']) expect(html.includes(old), `${path}: ${old}`).toBe(false);
  }
});

test('2 es: measured section in Spanish', async ({ page }) => {
  await page.goto(URL + '?lang=es&motion=calm', { waitUntil: 'load' });
  const s = page.locator('#measured');
  expect(await s.locator('h2').innerText()).toBe('Medido, y lo que falló');
  const t = await s.locator('table.cs-table').first().innerText();
  expect(t).toContain('12,2\u00a0%');
  expect(t).toContain('0 de 103');
  expect(t).toContain('6,8\u00a0%');
});

test('3 no sideways scroll', async ({ page }) => {
  for (const [w, h] of [[320, 568], [360, 640], [768, 1024], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(URL + '?motion=calm', { waitUntil: 'load' });
    const m = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(m[0], `${w}x${h} scrollWidth ${m[0]}`).toBeLessThanOrEqual(m[1]);
  }
});

for (const [w, h] of [[360, 640], [900, 700], [1280, 800]]) {
  test(`4 measured no shift on language switch @ ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(URL + '?lang=en&motion=calm', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#measured').scrollIntoViewIfNeeded();
    const read = () => page.evaluate(() => {
      const els = ['#measured', ...[...document.querySelectorAll('#measured table')].map((_, i) => `#measured table:nth-of-type(${i + 1})`),
        ...[...document.querySelectorAll('#measured .cs-card')].map((_, i) => `#measured .cs-card:nth-child(${i + 1})`), '#measured .cs-fn'];
      const t0 = document.querySelector('#measured').getBoundingClientRect().top; // tops are relative to the section: content above it may change height on a language switch
      return els.flatMap((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top - t0, r.height]; });
    });
    const en = await read();
    await page.evaluate(() => window.I18N.set('es'));
    await page.waitForTimeout(100);
    const es = await read();
    en.forEach((v, i) => expect(Math.abs(v - es[i]), `value ${i}`).toBeLessThanOrEqual(0.5));
    const ghosts = page.locator('#measured .size-ghost');
    expect(await ghosts.count()).toBeGreaterThanOrEqual(60);
    expect(await ghosts.evaluateAll((a) => a.every((e) => e.getAttribute('aria-hidden') === 'true'))).toBe(true);
  });
}

for (const [w, h] of [[360, 640], [1280, 800]]) {
  for (const colorScheme of ['light', 'dark']) {
    test(`5 measured axe ${w}x${h} ${colorScheme}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ colorScheme });
      await page.goto(URL, { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      const r = await new AxeBuilder({ page }).include('#measured').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).join(' | '))).toEqual([]);
    });
  }
}
