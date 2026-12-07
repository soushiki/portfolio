import { test, expect } from './fixtures.js';

const URL_EN = '/index.html?lang=en';
const TOL = 4;

const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const t0 = performance.now();
        let last = window.scrollY, since = performance.now();
        (function tick() {
          const now = performance.now();
          if (window.scrollY !== last) { last = window.scrollY; since = now; }
          if (now - since >= 300 || now - t0 > 4000) return resolve();
          requestAnimationFrame(tick);
        })();
      })
  );
const navH = (page) => page.evaluate(() => document.querySelector('.nav').getBoundingClientRect().height);
const projTop = (page) =>
  page.evaluate(() => document.getElementById('projects').getBoundingClientRect().top + window.scrollY);
const raf2 = (page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const snapType = (page) => page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType);
const hasSnap = (page) => page.evaluate(() => document.documentElement.classList.contains('snap-intro'));

async function expectAt(page, sel) {
  const nh = await navH(page);
  const r = await page.evaluate((s) => {
    const el = document.querySelector(s);
    return {
      top: el.getBoundingClientRect().top,
      sm: parseFloat(getComputedStyle(el).scrollMarginTop) || 0,
      y: window.scrollY,
      max: document.documentElement.scrollHeight - window.innerHeight,
    };
  }, sel);
  expect(Math.abs(r.top - nh - r.sm) <= TOL || r.y >= r.max - TOL, `${sel} top ${r.top}, navH ${nh}, y ${r.y}, max ${r.max}`).toBe(true);
}

test.describe('touch snap', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test.beforeEach(async ({ page }) => {
    await page.goto(URL_EN, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const ok = await page.evaluate(() => matchMedia('(pointer: coarse) and (min-height: 501px)').matches);
    test.skip(!ok, 'browser does not emulate a coarse pointer');
  });

  test('snap is on at load', async ({ page }) => {
    expect(await hasSnap(page)).toBe(true);
    expect(await snapType(page)).toContain('mandatory');
  });

  test('snap-align only on the intro panels and #projects', async ({ page }) => {
    const al = await page.evaluate(() => {
      const o = {};
      for (const s of ['#intro', '#build', '#proof', '#projects', '#now', '#how', '#more', '#skills', '#contact', '.footer']) {
        const el = document.querySelector(s);
        o[s] = el ? getComputedStyle(el).scrollSnapAlign : 'missing';
      }
      return o;
    });
    for (const s of ['#intro', '#build', '#proof', '#projects']) expect(al[s], s).toBe('start');
    for (const s of ['#now', '#how', '#more', '#skills', '#contact', '.footer']) expect(al[s], s).toBe('none');
  });

  test('snap switches off below #projects and back on at the top', async ({ page }) => {
    const pt = await projTop(page);
    await page.evaluate((t) => window.scrollTo({ top: t + 300, behavior: 'instant' }), pt);
    await raf2(page);
    expect(await hasSnap(page)).toBe(false);
    expect(await snapType(page)).toBe('none');
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await raf2(page);
    expect(await hasSnap(page)).toBe(true);
  });

  for (const id of ['contact', 'now']) {
    test(`dot link to #${id} scrolls past #projects`, async ({ page }) => {
      const pt = await projTop(page);
      await page.evaluate((i) => document.querySelector(`.dots a[href="#${i}"]`).click(), id);
      await settle(page);
      await expectAt(page, `#${id}`);
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(pt);
      expect(await hasSnap(page)).toBe(false);
    });
  }

  // WebKit lands a hash URL at random places here even with snapping fully off (checked 2026-12-07), so this is Chromium only.
  test('page loaded with #now lands on #now', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'WebKit hash landing is unreliable in this test setup, snap or not');
    await page.goto('about:blank'); // a real load, not a same-document hash change
    await page.goto(URL_EN + '#now', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const pt = await projTop(page);
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 8000 }).toBeGreaterThan(pt);
    await expect
      .poll(async () => { await settle(page); try { await expectAt(page, '#now'); return true; } catch { return false; } }, { timeout: 10000 })
      .toBe(true);
  });

  test('dot link to #proof lands and snap comes back', async ({ page }) => {
    await page.evaluate(() => document.querySelector('.dots a[href="#proof"]').click());
    await settle(page);
    const nh = await navH(page);
    const top = await page.evaluate(() => document.getElementById('proof').getBoundingClientRect().top);
    expect(Math.abs(top - nh)).toBeLessThanOrEqual(TOL);
    await expect.poll(() => hasSnap(page), { timeout: 2000 }).toBe(true);
  });
});

test.describe('mouse slider unchanged', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(URL_EN, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
  });

  test('no CSS snap with a mouse', async ({ page }) => {
    expect(await snapType(page)).toBe('none');
  });

  test('slider stops start at 0', async ({ page }) => {
    const stops = await page.evaluate(() => window.__introSnap.stops());
    expect(stops.length).toBeGreaterThanOrEqual(4);
    expect(Math.abs(stops[0])).toBe(0);
  });
});
