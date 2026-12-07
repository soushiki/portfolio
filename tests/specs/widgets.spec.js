import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { load } from './helpers.js';

const DESKTOP = { w: 1280, h: 800 };
const URL_EN = '/index.html?lang=en';

async function toNow(page) {
  await page.locator('#now').scrollIntoViewIfNeeded();
}

async function openWithData(page) {
  await load(page, URL_EN, DESKTOP);
  await toNow(page);
  await expect(page.locator('.checks li .ck-status').first()).toContainText('Passed');
  await expect(page.locator('.log li')).toHaveCount(5);
  await expect(page.locator('.log .log-msg').first()).toBeVisible();
}

test.describe('Right now widgets', () => {
  test('live checks show status, icon, time and link', async ({ page }) => {
    await openWithData(page);
    const st = page.locator('.checks li .ck-status');
    await expect(st).toHaveCount(3);
    await expect(st.nth(0)).toContainText('Passed');
    await expect(st.nth(1)).toContainText('Failed');
    await expect(st.nth(2)).toContainText('Passed');
    await expect(st.nth(0).locator('i')).toHaveClass(/fa-circle-check/);
    await expect(st.nth(1).locator('i')).toHaveClass(/fa-circle-xmark/);
    await expect(st.nth(2).locator('i')).toHaveClass(/fa-circle-check/);
    await expect(st.nth(0)).toContainText('2 hours ago');
    const link = page.locator('.checks li .ck-link').first();
    await expect(link).toHaveAttribute('href', 'https://github.com/soushiki/minoscreto/actions/runs/1');
    await expect(link).toHaveAccessibleName('Run details: Minoscreto tests');
  });

  test('latest commits: order, bots hidden, no HTML injection', async ({ page }) => {
    await openWithData(page);
    const msgs = page.locator('.log li .log-msg');
    await expect(msgs).toHaveCount(5);
    await expect(msgs.nth(0)).toHaveText('Add copy-email button on home and services contact');
    await expect(msgs.nth(1)).toHaveText('Give each subpage its own link-preview image');
    await expect(msgs.nth(2)).toContainText('Escape test <img');
    await expect(msgs.nth(3)).toHaveText('Fix PDF password prompt on Windows');
    await expect(msgs.nth(4)).toHaveText('Add weekly refresh notes');
    await expect(page.locator('.log')).not.toContainText('Weekly data refresh');
    const all = await msgs.allTextContents();
    for (const m of all) expect(m.length).toBeLessThanOrEqual(60);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    await expect(page.locator('.log img')).toHaveCount(0);
    const sha = page.locator('.log .log-sha').first();
    expect(await sha.evaluate((n) => n.firstChild.textContent)).toMatch(/^[0-9a-f]{7}$/);
    const name = await sha.evaluate((n) => n.textContent);
    expect(name.endsWith(': commit on GitHub')).toBe(true);
    await expect(sha).toHaveAccessibleName(/: commit on GitHub$/);
  });

  test('lazy: no requests until the section is near the viewport', async ({ page, ghCalls }) => {
    await load(page, URL_EN, DESKTOP);
    await page.waitForTimeout(500);
    expect(ghCalls.length).toBe(0);
    await toNow(page);
    await expect.poll(() => ghCalls.length).toBe(7);
  });

  test('cache: a reload in the same session makes no new requests', async ({ page, ghCalls }) => {
    await openWithData(page);
    expect(ghCalls.length).toBe(7);
    await page.reload();
    await toNow(page);
    await expect(page.locator('.checks li .ck-status').first()).toContainText('Passed');
    expect(ghCalls.length).toBe(7);
  });

  test('spanish switch re-renders without new requests', async ({ page, ghCalls }) => {
    await openWithData(page);
    await page.locator('.lang-toggle').first().click();
    const st = page.locator('.checks li .ck-status');
    await expect(st.nth(0)).toContainText('Correcto');
    await expect(st.nth(1)).toContainText('Falló');
    await expect(st.nth(0)).toContainText('hace 2 horas');
    expect(ghCalls.length).toBe(7);
  });

  test('axe: no violations in #now', async ({ page }) => {
    for (const vp of [{ w: 360, h: 740 }, { w: 1280, h: 800 }]) {
      await load(page, URL_EN, vp);
      await toNow(page);
      await expect(page.locator('.checks li .ck-status').first()).toContainText('Passed');
      await expect(page.locator('.log li')).toHaveCount(5);
      const res = await new AxeBuilder({ page })
        .include('#now')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(res.violations, `${vp.w}px`).toEqual([]);
    }
  });
});

test.describe('Right now: API rate limited', () => {
  test.use({ gh: '403' });

  test('falls back to plain links and does not cache', async ({ page, ghCalls }) => {
    await load(page, URL_EN, DESKTOP);
    await toNow(page);
    await expect.poll(() => ghCalls.length).toBe(7);
    const links = page.locator('.checks .ck-link');
    await expect(links).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await expect(links.nth(i).locator('.ck-link-text')).toHaveText('See runs');
      await expect(links.nth(i)).toHaveAttribute('href', /\/actions$/);
    }
    await expect(page.locator('.log li')).toHaveCount(1);
    const a = page.locator('.log li a');
    await expect(a).toHaveText('See my code on GitHub');
    await expect(a).toHaveAttribute('href', 'https://github.com/soushiki');
    expect(await page.evaluate(() => sessionStorage.getItem('gh-live-v1'))).toBeNull();
  });
});

test.describe('Right now: no layout shift', () => {
  test.use({ gh: 'slow' });

  for (const w of [320, 360, 768, 1280]) {
    test(`height is stable at ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(URL_EN, { waitUntil: 'load' });
      await page.evaluate(() => sessionStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await toNow(page);
      const status = page.locator('.checks li .ck-status').first();
      await expect(status).toContainText('Checking…');
      const h = () => page.evaluate(() => Math.round(document.getElementById('now').getBoundingClientRect().height));
      const waiting = await h();
      await expect(status).toContainText('Passed', { timeout: 10000 });
      expect(await h()).toBe(waiting);
      await page.locator('.lang-toggle').first().click();
      await page.waitForTimeout(300);
      expect(await h()).toBe(waiting);
    });
  }
});
