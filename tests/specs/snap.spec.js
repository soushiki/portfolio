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

  test('snap-align only on #intro and #projects', async ({ page }) => {
    const al = await page.evaluate(() => {
      const o = {};
      for (const s of ['#intro', '#howtest', '#proof', '#projects', '#about', '#more', '#skills', '#contact', '.footer']) {
        const el = document.querySelector(s);
        o[s] = el ? getComputedStyle(el).scrollSnapAlign : 'missing';
      }
      return o;
    });
    for (const s of ['#intro', '#projects']) expect(al[s], s).toBe('start');
    for (const s of ['#howtest', '#proof', '#about', '#more', '#skills', '#contact', '.footer']) expect(al[s], s).toBe('none');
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

  for (const id of ['contact', 'about', 'proof']) {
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
  test('page loaded with #about lands on #about', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'WebKit hash landing is unreliable in this test setup, snap or not');
    await page.goto('about:blank'); // a real load, not a same-document hash change
    await page.goto(URL_EN + '#about', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const pt = await projTop(page);
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 8000 }).toBeGreaterThan(pt);
    await expect
      .poll(async () => { await settle(page); try { await expectAt(page, '#about'); return true; } catch { return false; } }, { timeout: 10000 })
      .toBe(true);
  });

  test('dot link to #projects lands and snap comes back', async ({ page }) => {
    await page.evaluate(() => document.querySelector('.dots a[href="#projects"]').click());
    await settle(page);
    await expectAt(page, '#projects');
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
    expect(stops.length).toBeGreaterThanOrEqual(2);
    expect(Math.abs(stops[0])).toBe(0);
  });
});

// Many fast wheel notches (2026-12-23): sent without waiting for the page, like a real wheel.
test.describe('fast wheel', () => {
  const SIZES = [[1280, 720], [1366, 650]];

  async function open(page, w, h) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(URL_EN + '&motion=full', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    await page.mouse.move(w / 2, h / 2);
    return page.evaluate(() => window.__introSnap.stops());
  }

  // Sends n notches of 100 px, 25 ms apart, and returns the largest move against the direction, frame by frame.
  async function burst(page, dir, n) {
    await page.evaluate(() => {
      window.__ys = [];
      window.__rec = true;
      (function f() { window.__ys.push(window.scrollY); if (window.__rec) requestAnimationFrame(f); })();
    });
    const sent = [];
    for (let i = 0; i < n; i++) {
      sent.push(page.mouse.wheel(0, dir * 100));
      await new Promise((r) => setTimeout(r, 25));
    }
    await Promise.all(sent);
    await settle(page);
    const ys = await page.evaluate(() => { window.__rec = false; return window.__ys; });
    return ys.reduce((back, y, i) => (i ? Math.max(back, (ys[i - 1] - y) * dir) : back), 0);
  }
  const y = (page) => page.evaluate(() => window.scrollY);

  for (const [w, h] of SIZES) {
    test(`a fast burst down lands on #projects and back up at the top, ${w}x${h}`, async ({ page }) => {
      const stops = await open(page, w, h);
      const pt = stops[stops.length - 1];
      expect(await burst(page, 1, 25), 'moved backwards').toBeLessThanOrEqual(1);
      expect(Math.abs((await y(page)) - pt)).toBeLessThanOrEqual(2);
      await page.waitForTimeout(900);
      expect(await burst(page, -1, 25), 'moved backwards').toBeLessThanOrEqual(1);
      expect(await y(page)).toBeLessThanOrEqual(2);
    });

    test(`after landing and a pause the wheel is not locked, ${w}x${h}`, async ({ page }) => {
      const stops = await open(page, w, h);
      const pt = stops[stops.length - 1];
      await burst(page, 1, 25);
      await page.waitForTimeout(900);
      await page.mouse.wheel(0, 100);
      await expect.poll(() => y(page)).toBeGreaterThan(pt + 2);
    });
  }

  // 2026-12-25: hundreds of looping star animations halved the frame rate of a scroll in full motion.
  test('star and cat animations stand still during a scroll and start again after it', async ({ page }) => {
    const pt = (await open(page, 1280, 720)).pop();
    const count = () => page.evaluate(() => {
      const c = { running: 0, paused: 0 };
      document.getAnimations().forEach((a) => {
        const el = a.effect && a.effect.target;
        if (a.animationName && el && el.closest('#intro, #projects') && a.playState in c) c[a.playState]++;
      });
      return c;
    });
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), pt);
    await expect.poll(async () => (await count()).running).toBeGreaterThan(50);
    await page.mouse.wheel(0, -100);
    await expect.poll(async () => { const c = await count(); return c.paused > 50 && c.running === 0; }, { intervals: [20] }).toBe(true);
    await expect.poll(() => y(page)).toBeLessThanOrEqual(2);
    await expect.poll(async () => (await count()).running).toBeGreaterThan(20);
  });

  test('one notch still stops at the edge of a panel taller than the screen', async ({ page }) => {
    const stops = await open(page, 1366, 650);
    test.skip(stops.length !== 3, `no in-between stop here: ${stops}`);
    await burst(page, 1, 1);
    await page.waitForTimeout(500);
    expect(Math.abs((await y(page)) - stops[1])).toBeLessThanOrEqual(2);
  });
});
