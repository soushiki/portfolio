import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { fmt } from './helpers.js';

// The shared format of the 8 project pages (board F, 2026-12-22).
const BACK = ['/index.html#projects', 'Back to projects', 'Volver a los proyectos'];
const sub = (n) => `/public/html/${n}.html`;
const PAGES = {
  '/nyc311.html': BACK,
  '/secop.html': BACK,
  '/secop-sql.html': ['/secop.html', 'Back to the project', 'Volver al proyecto'],
  '/services.html': BACK,
  [sub('minoscreto')]: BACK,
  [sub('ingresos')]: BACK,
  [sub('ingresos-demo')]: ['/public/html/ingresos.html', 'Case study', 'Caso de estudio'],
  [sub('formato-medico')]: BACK,
};

const open = async (page, url, w, lang = 'en') => {
  await page.setViewportSize({ width: w, height: 800 });
  await page.goto(`${url}?lang=${lang}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
};
const bare = (href) => { const u = new URL(href); return u.pathname + u.hash; };

for (const [url, [target, en, es]] of Object.entries(PAGES)) {
  test(`1 header, back link, kitty, footer, main: ${url}`, async ({ page }) => {
    await open(page, url, 1280);
    expect(Math.round((await page.locator('.nav').boundingBox()).height)).toBe(74);
    await expect(page.locator('.nav-brand')).toHaveText('Sebastian Herrera');
    for (const s of ['.nav-brand', '.nav .lang-toggle', '.nav-resume']) await expect(page.locator(s), s).toBeVisible();
    // the same two links on every page (services adds its own Contact)
    const top = await page.locator('#nav-links li:not(.hm):not(.menu3d) a').evaluateAll((l) => l.map((x) => [x.textContent, new URL(x.href).pathname + new URL(x.href).hash]));
    const own = url === '/services.html';
    expect(top.slice(0, 2)).toEqual([['Projects', '/index.html#projects'], ['Services', own ? '/services.html#top' : '/services.html']]);
    expect(top.length).toBe(own ? 3 : 2);
    await expect(page.locator('main')).toHaveCount(1);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('.pg-back')).toHaveCount(1);
    await expect(page.locator('.pg-back')).toHaveText(en, { useInnerText: true });
    expect(bare(await page.locator('.pg-back').evaluate((a) => a.href))).toBe(target);
    await expect(page.locator('.pg-kit')).toHaveCount(1);
    await expect(page.locator('.pg-kit')).toBeVisible();
    await expect(page.locator('.pg-kit')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('footer.pg-foot > .pg-wrap > .pg-foot-row > span')).toHaveText('Sebastian Herrera');
    const links = await page.locator('.pg-foot nav a').evaluateAll((l) => l.map((a) => [a.textContent, a.href.replace(/[?]lang=../, '')]));
    expect(links.map((l) => l[0])).toEqual(['Email', 'WhatsApp', 'LinkedIn', 'GitHub', 'Resume', '3D version']);
    expect(links[0][1]).toBe('mailto:sebastianherrerajr@gmail.com');
    expect(links[1][1]).toContain('https://wa.me/573188022279?text=Hi%20');
    expect(links[2][1]).toContain('linkedin.com/in/sebastian-herrera-claro');
    expect(links[3][1]).toBe('https://github.com/soushiki');
    expect(links[4][1]).toContain('/public/html/english.html');
    expect(links[5][1]).toContain('sebherr-3d.netlify.app');
  });

  test(`2 Spanish: back link and footer: ${url}`, async ({ page }) => {
    await open(page, url, 1280, 'es');
    await expect(page.locator('.pg-back')).toHaveText(es, { useInnerText: true });
    expect((await page.locator('#nav-links li:not(.hm):not(.menu3d) a').allTextContents()).slice(0, 2)).toEqual(['Proyectos', 'Servicios']);
    await expect(page.locator('.pg-foot nav a')).toHaveText(['Correo', 'WhatsApp', 'LinkedIn', 'GitHub', 'Hoja de vida', 'Versión 3D']);
    await page.locator('.lang-toggle').click();
    await expect(page.locator('.pg-back')).toHaveText(en, { useInnerText: true });
  });

  test(`3 no sideways scroll, 44px targets, footer clear of the badge: ${url}`, async ({ page }) => {
    for (const lang of ['en', 'es']) {
      for (const w of [320, 375, 768, 1280]) {
        await open(page, url, w, lang);
        await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
        const r = await page.evaluate(() => {
          const links = [...document.querySelectorAll('.pg-foot a')].map((a) => a.getBoundingClientRect());
          const covered = links.filter((b) => b.right > innerWidth - 240 && b.bottom > innerHeight - 72).length;
          const small = [...document.querySelectorAll('.pg-back, .pg-actions .btn, .pg-foot a')]
            .map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.height < 43.5).length;
          return { sw: document.documentElement.scrollWidth - innerWidth, covered, small };
        });
        expect(r, `${lang} @ ${w}`).toEqual({ sw: 0, covered: 0, small: 0 });
      }
    }
  });

  test(`4 hero buttons are full width and equal on phones: ${url}`, async ({ page }) => {
    await open(page, url, 375);
    const w = await page.locator('.pg-actions .btn').evaluateAll((l) => l.map((e) => Math.round(e.getBoundingClientRect().width)));
    for (const x of w) expect(x).toBe(343);
  });

  for (const scheme of ['dark', 'light']) {
    test(`5 axe clean, ${scheme}: ${url}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await open(page, url, 1280);
      // open everything, so closed blocks are measured too
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const lines = res.violations.map((v) => `${v.id}: ${v.nodes.length}; ` + v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | '));
      expect(lines, fmt(lines)).toEqual([]);
    });
  }

  test(`6 the kitty is still with motion calm or reduced: ${url}`, async ({ page }) => {
    const running = () => page.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.('.pg-kit')).length);
    await open(page, `${url}`, 1280);
    expect(await running()).toBeGreaterThan(0);
    await page.evaluate(() => localStorage.setItem('p2d-motion', 'calm'));
    await open(page, url, 1280);
    expect(await running()).toBe(0);
    await page.evaluate(() => localStorage.removeItem('p2d-motion'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, url, 1280);
    expect(await running()).toBe(0);
  });
}

// The More buttons are removed and added again to measure the text. WebKit moved the scroll up by one button.
test('7 the page end stays in place when the More buttons are rebuilt', async ({ page }) => {
  await open(page, '/services.html', 320, 'es');
  await page.waitForTimeout(300);
  await expect(page.locator('.more-btn').first()).toBeAttached();
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  const y = await page.evaluate(() => scrollY);
  const old = await page.locator('.more-btn').first().elementHandle();
  await page.evaluate(() => window.dispatchEvent(new Event('load')));
  await expect.poll(() => old.evaluate((b) => b.isConnected)).toBe(false);
  expect(await page.evaluate(() => scrollY)).toBe(y);
});
