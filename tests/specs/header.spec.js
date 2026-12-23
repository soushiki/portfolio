import { test, expect } from './fixtures.js';

// Calm one-row header and nothing floating (2026-12-22), on all nine pages.
const PAGES = ['/index.html', '/services.html', '/secop.html', '/secop-sql.html', '/nyc311.html',
  ...['minoscreto', 'ingresos', 'ingresos-demo', 'formato-medico'].map((n) => `/public/html/${n}.html`)];
const WIDTHS = [320, 375, 600, 601, 900, 1199, 1200, 1280];

const open = async (page, url, w, lang = 'en') => {
  await page.setViewportSize({ width: w, height: 800 });
  await page.goto(`${url}?lang=${lang}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
};

for (const url of PAGES) {
  test(`1 one-row header, one switch, nothing at the bottom corners: ${url}`, async ({ page }) => {
    for (const lang of ['en', 'es']) {
      for (const w of WIDTHS) {
        await open(page, url, w, lang);
        const r = await page.evaluate(() => {
          const nav = document.querySelector('.nav').getBoundingClientRect();
          const out = [...document.querySelectorAll('.nav-brand, .nav .lang-toggle, .nav-resume, .nav-toggle, .nav-links a')]
            .filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth + 1 || b.left < 0); }).length;
          const floating = [...document.querySelectorAll('a, button')].filter((e) => {
            const b = e.getBoundingClientRect();
            if (!b.width || b.bottom < innerHeight - 200 || getComputedStyle(e).visibility === 'hidden') return false;
            if (b.right > 240 && b.left < innerWidth - 240) return false; // not a corner
            for (let x = e; x && x !== document.body; x = x.parentElement) {
              // the home side bar is a full-height column, not a floating corner element
              if (x.classList.contains('rail')) return false;
              if (getComputedStyle(x).position === 'fixed') return true;
            }
            return false;
          }).map((e) => e.className || e.textContent.trim());
          return { h: Math.round(nav.height), out, floating, sw: document.documentElement.scrollWidth - innerWidth };
        });
        expect(r, `${lang} @ ${w}`).toEqual({ h: 74, out: 0, floating: [], sw: 0 });
        await expect(page.locator('.lang-toggle:visible'), `${lang} @ ${w}`).toHaveCount(1);
        await expect(page.locator('.corner-stack'), `${lang} @ ${w}`).toHaveCount(0);
      }
    }
  });

  test(`2 menu: order, Escape, outside click, focus return: ${url}`, async ({ page }) => {
    await open(page, url, 375);
    const btn = page.locator('.nav-toggle'), menu = page.locator('#nav-links');
    await expect(page.locator('.nav-resume')).toBeHidden();
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.locator('li:visible').first()).toHaveText('Resume');
    await expect(menu.locator('.menu3d a')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(btn).toBeFocused();
    await btn.click();
    await page.mouse.click(10, 700);
    await expect(menu).toBeHidden();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
  });
}

test('3 home 601-1199: Resume in the header, menu holds links, 3D and Motion', async ({ page }) => {
  await open(page, '/index.html', 900);
  await expect(page.locator('.nav-resume')).toBeVisible();
  await page.locator('.nav-toggle').click();
  const rows = page.locator('#nav-links li:visible');
  await expect(rows.first()).toHaveText('Projects');
  await expect(rows.nth(-2)).toHaveText('3D version');
  await expect(rows.last()).toHaveText('Motion: full');
});

test('4 project pages show their links from 601 px, with no menu button', async ({ page }) => {
  for (const url of PAGES.slice(1)) {
    for (const lang of ['en', 'es']) {
      await open(page, url, 601, lang);
      await expect(page.locator('.nav-toggle'), url).toBeHidden();
      await expect(page.locator('#nav-links li:visible a').first(), url).toBeVisible();
    }
  }
});
