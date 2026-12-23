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

test('C line is the pause control', async ({ page }) => {
  await openClock(page, 1280, 800);
  const btn = page.locator('.id-toggle');
  const icon = page.locator('.id-paused-icon');
  const op = () => icon.evaluate((e) => getComputedStyle(e).opacity);
  await page.mouse.move(0, 0);
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect(btn).toHaveAttribute('aria-label', 'Pause the info line to read it');
  await page.locator('.id-line').click();
  await page.mouse.move(0, 0);
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toHaveAttribute('aria-label', 'Pause the info line to read it');
  await page.waitForTimeout(300);
  expect(await op()).toBe('1');
  const before = await active(page);
  await page.clock.runFor(9000);
  expect(await active(page)).toBe(before);
  await page.locator('.id-line').click();
  await page.mouse.move(0, 0);
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await page.clock.runFor(4100);
  expect(await active(page)).not.toBe(before);
  await setLang(page, 'es');
  await expect(btn).toHaveAttribute('aria-label', 'Pausar la línea de datos para leerla');
  await page.locator('.id-line').click();
  await page.mouse.move(0, 0);
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toHaveAttribute('aria-label', 'Pausar la línea de datos para leerla');
});

for (const [lang, run, res] of [['en', 'Pause to read', 'Resume'], ['es', 'Pausar para leer', 'Reanudar']]) {
  test(`L hover hint ${lang}`, async ({ page }) => {
    await openClock(page, 1280, 800, lang);
    await page.mouse.move(0, 0);
    const hint = page.locator('.id-hint');
    const op = () => hint.evaluate((e) => getComputedStyle(e).opacity);
    expect(await op()).toBe('0');
    await page.locator('.id-line').hover();
    await page.waitForTimeout(300);
    expect(await op()).toBe('1');
    await expect(page.locator('.id-hint-run')).toBeVisible();
    await expect(page.locator('.id-hint-run')).toHaveText(run);
    await page.locator('.id-line').click();
    await expect(page.locator('.id-hint-paused')).toBeVisible();
    await expect(page.locator('.id-hint-paused')).toHaveText(res);
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    // The hint goes away at once, with no fade-out.
    await page.waitForTimeout(30);
    expect(await op()).toBe('0');
  });
}

for (const [w, h] of [[320, 568], [360, 640], [390, 844], [1280, 800]]) {
  test(`M hint does not overlap the tile footer @ ${w}x${h}`, async ({ page }) => {
    await open(page, w, h);
    await page.evaluate(() => document.querySelector('.id-toggle').focus({ focusVisible: true }));
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const hint = document.querySelector('.id-hint').getBoundingClientRect();
      const foot = document.querySelector('.tile-now .tile-foot').getBoundingClientRect();
      return { hintBottom: hint.bottom, footTop: foot.top, op: getComputedStyle(document.querySelector('.id-hint')).opacity };
    });
    expect(r.op).toBe('1');
    expect(r.hintBottom).toBeLessThanOrEqual(r.footTop);
  });
}

test('D reduced motion starts paused', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openClock(page, 1280, 800);
  await page.mouse.move(0, 0);
  await expect(page.locator('.id-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(300);
  expect(await page.locator('.id-paused-icon').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  await page.clock.runFor(8500);
  expect(await active(page)).toBe(0);
});

for (const [w, h] of [[320, 568], [360, 640], [1280, 800]]) {
  test(`J whole line is the hit area @ ${w}x${h}`, async ({ page }) => {
    await open(page, w, h);
    await page.locator('.id-line').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const r = await page.evaluate(() => {
      const l = document.querySelector('.id-line').getBoundingClientRect();
      const el = document.elementFromPoint(l.left + l.width / 2, l.top + l.height / 2);
      return { h: l.height, ok: !!el && !!el.closest('.id-toggle') };
    });
    expect(r.h).toBeGreaterThanOrEqual(44);
    expect(r.ok).toBe(true);
  });
}

for (const [w, h] of [[360, 640], [1280, 800]]) {
  test(`K no layout shift when pausing @ ${w}x${h}`, async ({ page }) => {
    await openClock(page, w, h);
    await page.locator('.id-line').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const rect = () => page.locator('.id-card').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
    const a = await rect();
    await page.locator('.id-line').click();
    await expect(page.locator('.id-toggle')).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(300);
    const b = await rect();
    a.forEach((v, k) => expect(Math.abs(v - b[k])).toBeLessThanOrEqual(0.5));
  });
}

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
    await page.keyboard.press('Tab');
    await page.evaluate(() => document.querySelector('.id-toggle').focus({ focusVisible: true }));
    for (let i = 0; i < 4; i++) {
      const r = await page.evaluate(() => {
        const row = document.querySelector('.id-card > div.is-active').getBoundingClientRect();
        const h = document.querySelector('.id-hint').getBoundingClientRect();
        return { right: Math.max(row.right, h.right), vw: innerWidth, sw: document.documentElement.scrollWidth };
      });
      expect(r.right).toBeLessThanOrEqual(r.vw);
      expect(r.sw).toBeLessThanOrEqual(r.vw);
      await page.clock.runFor(4100);
    }
  }
});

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

test('4 next links name the section that follows', async ({ page }) => {
  await open(page, 1280, 800);
  await expect(page.locator('#intro .next-link')).toHaveCount(0);
  await expect(page.locator('#build .next-link')).toHaveAttribute('href', '#proof');
  await expect(page.locator('#proof .next-link')).toHaveAttribute('href', '#now');
  const order = await page.evaluate(() => [...document.querySelectorAll('main section[id]')].map((s) => s.id));
  expect(order).toEqual(['intro', 'projects', 'build', 'proof', 'now', 'how', 'more', 'skills', 'contact']);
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
