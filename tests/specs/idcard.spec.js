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

test('1 ID card has 4 rows with labels', async ({ page }) => {
  await open(page, 1280, 800);
  const rows = page.locator('.id-card > div');
  await expect(rows).toHaveCount(4);
  for (let i = 0; i < 4; i++) {
    await expect(rows.nth(i).locator('dt')).toHaveCount(1);
    await expect(rows.nth(i).locator('dd')).toHaveCount(1);
  }
  expect(await page.locator('.id-card dt').allTextContents()).toEqual(['Open to', 'Freelance', 'Based in', 'Works']);
});

test('2 clock shows local time in EN and ES', async ({ page }) => {
  await open(page, 1280, 800);
  const clock = page.locator('.id-clock');
  await expect(clock).toHaveText(/\d{1,2}:\d{2}.*local time/);
  expect(await clock.getAttribute('datetime')).toMatch(/^\d{4}-\d\d-\d\dT/);
  await setLang(page, 'es');
  await expect(clock).toHaveText(/\d{1,2}:\d{2}.*hora local/);
  await setLang(page, 'en');
  await expect(clock).toHaveText(/\d{1,2}:\d{2}.*local time/);
});

const active = (page) => page.evaluate(() => [...document.querySelectorAll('.id-card > div')].findIndex((d) => d.classList.contains('is-active')));
const lineH = (page) => page.locator('.id-line').evaluate((e) => e.getBoundingClientRect().height);
const openClock = async (page, w, h, lang = 'en') => {
  await page.clock.install();
  await open(page, w, h, lang);
};

test('A only one row is visible', async ({ page }) => {
  await open(page, 1280, 800);
  await page.waitForTimeout(400);
  const n = await page.evaluate(() => [...document.querySelectorAll('.id-card > div')].filter((d) => getComputedStyle(d).opacity === '1').length);
  expect(n).toBe(1);
});

test('B rotation every 4 s', async ({ page }) => {
  await openClock(page, 1280, 800);
  expect(await active(page)).toBe(0);
  await page.clock.runFor(4100);
  expect(await active(page)).toBe(1);
  await page.clock.runFor(4000);
  expect(await active(page)).toBe(2);
});

test('C pause button', async ({ page }) => {
  await openClock(page, 1280, 800);
  const btn = page.locator('.id-pause');
  const b = await btn.boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);
  await expect(btn).toHaveAttribute('aria-label', 'Pause the info line');
  await btn.click();
  await page.mouse.move(5, 5);
  await expect(btn).toHaveAttribute('aria-label', 'Play the info line');
  const before = await active(page);
  await page.clock.runFor(8500);
  expect(await active(page)).toBe(before);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-label', 'Pause the info line');
  await setLang(page, 'es');
  await expect(btn).toHaveAttribute('aria-label', 'Pausar la línea de datos');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-label', 'Reanudar la línea de datos');
});

test('D reduced motion starts paused', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openClock(page, 1280, 800);
  await expect(page.locator('.id-pause')).toHaveAttribute('aria-label', 'Play the info line');
  await page.clock.runFor(8500);
  expect(await active(page)).toBe(0);
});

for (const [w, h] of [[360, 640], [1280, 800]]) {
  test(`E no layout shift @ ${w}x${h}`, async ({ page }) => {
    await openClock(page, w, h);
    await page.mouse.move(5, 5);
    const en = [];
    for (let i = 0; i < 4; i++) { en.push(await lineH(page)); await page.clock.runFor(4100); }
    await setLang(page, 'es');
    const es = [];
    for (let i = 0; i < 4; i++) { es.push(await lineH(page)); await page.clock.runFor(4100); }
    for (const x of [...en, ...es]) expect(Math.abs(x - en[0])).toBeLessThanOrEqual(0.5);
  });
}

test('F no sideways scroll at 320x568', async ({ page }) => {
  for (const lang of ['en', 'es']) {
    await openClock(page, 320, 568, lang);
    await page.mouse.move(5, 5);
    for (let i = 0; i < 4; i++) {
      const r = await page.evaluate(() => {
        const row = document.querySelector('.id-card > div.is-active').getBoundingClientRect();
        return { right: row.right, vw: innerWidth, sw: document.documentElement.scrollWidth };
      });
      expect(r.right).toBeLessThanOrEqual(r.vw);
      expect(r.sw).toBeLessThanOrEqual(r.vw);
      await page.clock.runFor(4100);
    }
  }
});

for (const lang of ['en', 'es']) {
  test(`G hero has 3 buttons ${lang}`, async ({ page }) => {
    await open(page, 1280, 800, lang);
    await expect(page.locator('#intro .hero-actions .btn')).toHaveCount(3);
    await expect(page.locator('#intro .hero-actions .btn').first()).toHaveClass(/btn-discuss/);
    await expect(page.locator('#intro .hero-actions .btn').first()).toHaveClass(/btn-primary/);
    await expect(page.locator('#intro .btn-try')).toHaveCount(0);
    await expect(page.locator('#intro a[href*="resume"]')).toHaveCount(0);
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

for (const [w, h] of [[360, 640], [390, 844]]) {
  for (const lang of ['en', 'es']) {
    test(`4 next-link inside #intro @ ${w}x${h} ${lang}`, async ({ page }) => {
      await open(page, w, h, lang);
      const r = await page.evaluate(() => {
        const l = document.querySelector('#intro .next-link').getBoundingClientRect();
        const p = document.querySelector('#intro').getBoundingClientRect();
        return { link: l.bottom, panel: p.bottom };
      });
      console.log(`FREE ${w}x${h} ${lang}: ${(r.panel - r.link).toFixed(1)}px`);
      expect(r.link).toBeLessThanOrEqual(r.panel);
    });
  }
}

for (const lang of ['en', 'es']) {
  test(`5 built-for strip ${lang}`, async ({ page }) => {
    await open(page, 1280, 800, lang);
    const s = page.locator('.built-for');
    await expect(s).toBeVisible();
    await expect(s).toContainText('Ingresos App');
    await expect(s).toContainText('Formato Médico');
    const txt = await page.locator('#projects .section-head').innerText();
    expect(txt).not.toMatch(/client|cliente/i);
  });
}
