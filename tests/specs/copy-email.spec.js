import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { load } from './helpers.js';

const ADDR = 'sebastianherrerajr@gmail.com';
const PAGES = [
  { url: '/index.html', name: 'Copy email', es: 'Copiar correo', visibleEs: 'Copiar correo' },
  { url: '/services.html', name: 'Copy email address', es: 'Copiar', visibleEs: 'Copiar' },
];
const DESK = { w: 1280, h: 800 };
const btnOf = (page) => page.locator('button.copy-email');
const toES = async (page) => {
  await page.evaluate(() => { window.__t = 1; });
  await page.locator('.lang-toggle').first().click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
};
const openEN = async (page, url, vp = DESK) => {
  await load(page, `${url}?lang=en`, vp);
  await page.locator('#contact').scrollIntoViewIfNeeded();
};
const noClipboard = () => Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => undefined });

for (const p of PAGES) {
  test.describe(p.url, () => {
    test('1 visible, named, target size', async ({ page }) => {
      for (const vp of [{ w: 360, h: 740 }, DESK]) {
        await openEN(page, p.url, vp);
        const b = btnOf(page);
        await expect(b).toBeVisible();
        await expect(page.getByRole('button', { name: p.name, exact: true })).toBeVisible();
        const box = await b.boundingBox();
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    });

    test('2 click copies and resets', async ({ page, context, browserName }) => {
      if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await openEN(page, p.url);
      const b = btnOf(page);
      await b.click();
      await expect(page.locator('#copy-status')).toHaveText('Email address copied');
      await expect(b).toHaveAttribute('data-state', 'done');
      if (browserName === 'chromium') {
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(ADDR);
      }
      await page.waitForTimeout(2300);
      await expect(b).not.toHaveAttribute('data-state', /.*/);
      await expect(page.locator('#copy-status')).toHaveText('');
    });

    test('3 Spanish', async ({ page, context, browserName }) => {
      if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await openEN(page, p.url);
      await toES(page);
      const b = btnOf(page);
      await expect(b.locator('.cl-idle')).toContainText(p.visibleEs);
      await b.click();
      await expect(page.locator('#copy-status')).toHaveText('Dirección de correo copiada');
    });

    test('4 fallback without clipboard API', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'execCommand copy is reliable in chromium only');
      await page.addInitScript(noClipboard);
      await openEN(page, p.url);
      await btnOf(page).click();
      await expect(btnOf(page)).toHaveAttribute('data-state', 'done');
    });

    test('5 failure shows the address', async ({ page }) => {
      await page.addInitScript(noClipboard);
      await page.addInitScript(() => { document.execCommand = () => false; });
      await openEN(page, p.url);
      await btnOf(page).click();
      await expect(btnOf(page)).toHaveAttribute('data-state', 'fail');
      await expect(page.locator('#copy-status')).toContainText('Could not copy');
      await expect(page.locator('#copy-status')).toContainText(ADDR);
    });

    test('6 no layout shift', async ({ page, context, browserName }) => {
      if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      for (const w of [320, 360, 768, 1280]) {
        await openEN(page, p.url, { w, h: 900 });
        const h = () => page.locator('#contact').evaluate((e) => Math.round(e.getBoundingClientRect().height));
        const widths = () => btnOf(page).evaluate((e) => Math.round(e.getBoundingClientRect().width));
        const bh = () => btnOf(page).evaluate((e) => Math.round(e.getBoundingClientRect().height));
        const bhEn = await bh();
        const idle = await h(); const wIdle = await widths();
        await btnOf(page).click();
        await expect(btnOf(page)).toHaveAttribute('data-state', 'done');
        expect(await h(), `EN done @${w}`).toBe(idle);
        expect(await widths()).toBe(wIdle);
        await page.waitForTimeout(2200);
        await toES(page);
        await page.waitForTimeout(400); const esIdle = await h(); const wEs = await widths();
        expect(await bh(), `button height EN vs ES @${w}`).toBe(bhEn); // the label must not wrap in ES
        await btnOf(page).click();
        await expect(btnOf(page)).toHaveAttribute('data-state', 'done');
        expect(await h(), `ES done @${w}`).toBe(esIdle);
        expect(await widths()).toBe(wEs);
      }
    });

    test('7 axe on #contact', async ({ page }) => {
      await openEN(page, p.url);
      const res = await new AxeBuilder({ page }).include('#contact').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  });
}
