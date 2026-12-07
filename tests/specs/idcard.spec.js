import { test, expect } from './fixtures.js';

const setLang = async (page, l) => {
  await page.evaluate((x) => window.I18N.set(x), l);
  await page.waitForTimeout(100);
};
const open = async (page, w, h, lang = 'en') => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/index.html?lang=' + lang, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
};
const box = (page) => page.locator('.id-card').evaluate((e) => {
  const b = e.getBoundingClientRect();
  return { w: b.width, h: b.height };
});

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

for (const [w, h] of [[360, 640], [1280, 800]]) {
  test(`3 EN to ES keeps card size @ ${w}x${h}`, async ({ page }) => {
    await open(page, w, h);
    const en = await box(page);
    await setLang(page, 'es');
    const es = await box(page);
    expect(Math.abs(en.w - es.w)).toBeLessThanOrEqual(1);
    expect(Math.abs(en.h - es.h)).toBeLessThanOrEqual(1);
  });
}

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

test('6 no dd overflows or is cut at 320x568', async ({ page }) => {
  for (const lang of ['en', 'es']) {
    await open(page, 320, 568, lang);
    const bad = await page.evaluate(() => {
      const card = document.querySelector('.id-card').getBoundingClientRect();
      return [...document.querySelectorAll('.id-card dd')].filter((d) => {
        return d.getBoundingClientRect().right > card.right + 1 || d.scrollWidth > d.clientWidth + 1;
      }).map((d) => d.textContent);
    });
    expect(bad).toEqual([]);
  }
});
