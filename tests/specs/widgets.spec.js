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
    await page.locator('.lang-toggle:visible').click();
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
      await page.locator('.lang-toggle:visible').click();
      await page.waitForTimeout(300);
      expect(await h()).toBe(waiting);
    });
  }
});

const H = 3600 * 1000;

// Seed localStorage['p2d-panda'] before the page scripts run. ages are ms ago; a string is stored raw.
async function seedPanda(page, ages) {
  await page.addInitScript(
    ([a]) => {
      if (typeof a === 'string') return localStorage.setItem('p2d-panda', a);
      const now = Date.now();
      const o = {};
      for (const k of Object.keys(a)) o[k] = now - a[k];
      localStorage.setItem('p2d-panda', JSON.stringify(o));
    },
    [ages],
  );
}

const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('p2d-panda')));
const meter = (page, k) => page.locator('#pm-' + k).evaluate((m) => m.value);

async function openPanda(page, url = URL_EN, vp = DESKTOP) {
  await load(page, url, vp);
  await page.locator('.tile-pet').scrollIntoViewIfNeeded();
  await expect(page.locator('.pet-actions')).toBeVisible();
}

test.describe('Panda pet', () => {
  test('first visit: half full, happy, no message, state saved', async ({ page }) => {
    await openPanda(page);
    for (const k of ['food', 'fun', 'brush']) {
      const v = await meter(page, k);
      expect(v).toBeGreaterThanOrEqual(48);
      expect(v).toBeLessThanOrEqual(52);
    }
    await expect(page.locator('.pet-mood')).toHaveText('Panda is happy.');
    await expect(page.locator('.pet-btn')).toHaveCount(3);
    await expect(page.locator('.pet-btn').first()).toBeVisible();
    await expect(page.locator('.pet-msg')).toHaveText('');
    const s = await stored(page);
    expect(Object.keys(s).sort()).toEqual(['brush', 'food', 'fun']);
  });

  test('feeding a hungry Panda fills food and saves the time', async ({ page }) => {
    await seedPanda(page, { food: 5 * H, fun: 1 * H, brush: 1 * H });
    await openPanda(page);
    await expect(page.locator('.pet-mood')).toHaveText('Panda is hungry.');
    await page.locator('.pet-btn[data-act="food"]').click();
    expect(await meter(page, 'food')).toBe(100);
    await expect(page.locator('.pet-msg')).toHaveText('Panda ate it all. Food 100%.');
    const s = await stored(page);
    expect(Math.abs(Date.now() - s.food)).toBeLessThan(10000);
  });

  test('refusal keeps the state', async ({ page }) => {
    await seedPanda(page, { food: 3 * H, fun: 0, brush: 3 * H });
    await openPanda(page);
    const before = await stored(page);
    await page.locator('.pet-btn[data-act="fun"]').click();
    await expect(page.locator('.pet-msg')).toHaveText('Panda is too tired to play.');
    expect(await meter(page, 'fun')).toBeGreaterThanOrEqual(90);
    expect((await stored(page)).fun).toBe(before.fun);
  });

  test('state survives a reload', async ({ page }) => {
    await openPanda(page);
    await page.locator('.pet-btn[data-act="brush"]').click();
    await page.reload({ waitUntil: 'load' });
    await page.locator('.tile-pet').scrollIntoViewIfNeeded();
    expect(await meter(page, 'brush')).toBeGreaterThanOrEqual(99);
  });

  test('bad stored data: no errors, half full', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await seedPanda(page, '{oops');
    await openPanda(page);
    for (const k of ['food', 'fun', 'brush']) {
      const v = await meter(page, k);
      expect(v).toBeGreaterThanOrEqual(48);
      expect(v).toBeLessThanOrEqual(52);
    }
    expect(errors).toEqual([]);
  });

  test('Spanish texts', async ({ page }) => {
    await seedPanda(page, { food: 5 * H, fun: 1 * H, brush: 1 * H });
    await openPanda(page);
    await page.locator('.lang-toggle:visible').click();
    await expect(page.locator('label[for="pm-food"]')).toHaveText('Comida');
    await page.locator('.pet-btn[data-act="food"]').click();
    await expect(page.locator('.pet-msg')).toHaveText('Panda se lo comió todo. Comida 100 %.');
    await expect(page.locator('.pm-val').first()).toHaveText('100 %');
  });

  for (const w of [320, 360, 768, 1280]) {
    test(`no layout shift at ${w}px`, async ({ page }) => {
      await seedPanda(page, { food: 5 * H, fun: 5 * H, brush: 1 * H });
      await openPanda(page, URL_EN, { w, h: 900 });
      const tileH = async () => Math.round((await page.locator('.tile-pet').boundingBox()).height);
      const btnH = async () => Math.round((await page.locator('.pet-btn').first().boundingBox()).height);
      const h0 = await tileH();
      const b0 = await btnH();
      await page.locator('.pet-btn[data-act="food"]').click();
      await page.waitForTimeout(250);
      expect(await tileH()).toBe(h0);
      await page.locator('.pet-btn[data-act="fun"]').click();
      await page.waitForTimeout(250);
      expect(await tileH()).toBe(h0);
      await page.locator('.lang-toggle:visible').click();
      await page.waitForTimeout(400);
      expect(await tileH()).toBe(h0);
      expect(await btnH()).toBe(b0);
      // Spanish labels stay on one line
      for (const b of await page.locator('.pet-btn').all()) expect(Math.round((await b.boundingBox()).height)).toBe(b0);
      // no sideways scroll caused by the tile
      const box = await page.locator('.tile-pet').boundingBox();
      expect(box.x + box.width).toBeLessThanOrEqual(w + 0.5);
    });
  }

  test('calm motion: no bounce animation', async ({ page }) => {
    await seedPanda(page, { food: 5 * H, fun: 1 * H, brush: 1 * H });
    await openPanda(page, '/index.html?lang=en&motion=calm');
    await page.locator('.pet-btn[data-act="food"]').click();
    const name = await page.locator('.pet-cat').evaluate((el) => getComputedStyle(el).animationName);
    expect(name).toBe('none');
  });

  const pose = (page) => expect(page.locator('.pet-svg'));
  const press = (page, k) => page.locator(`.pet-btn[data-act="${k}"]`).click();

  for (const [name, ages, want] of [
    ['food', { food: 5 * H, fun: 1 * H, brush: 1 * H }, 'hungry'],
    ['fun', { food: 1 * H, fun: 3 * H, brush: 1 * H }, 'bored'],
    ['brush', { food: 1 * H, fun: 1 * H, brush: 9 * H }, 'scruffy'],
    ['nothing', { food: 0, fun: 0, brush: 0 }, 'happy'],
  ]) {
    test(`mood pose, ${name} low: ${want}`, async ({ page }) => {
      await seedPanda(page, ages);
      await openPanda(page);
      await pose(page).toHaveAttribute('data-pose', want);
    });
  }

  for (const [k, react, after] of [
    ['food', 'eat', 'happy'],
    ['fun', 'play', 'hungry'],
    ['brush', 'brushed', 'hungry'],
  ]) {
    test(`reaction pose: ${react}, then the mood pose`, async ({ page }) => {
      await seedPanda(page, { food: (k === 'food' ? 5 : 4) * H, fun: 1 * H, brush: 3 * H });
      await openPanda(page);
      await press(page, k);
      expect(await page.locator('.pet-svg').getAttribute('data-pose')).toBe(react);
      await page.waitForTimeout(1200);
      await pose(page).toHaveAttribute('data-pose', react, { timeout: 1 });
      await pose(page).toHaveAttribute('data-pose', after, { timeout: 2000 });
    });
  }

  test('a second press restarts the reaction time', async ({ page }) => {
    await seedPanda(page, { food: 5 * H, fun: 2 * H, brush: 1 * H });
    await openPanda(page);
    await press(page, 'food');
    await page.waitForTimeout(1000);
    await press(page, 'fun');
    await page.waitForTimeout(1500);
    expect(await page.locator('.pet-svg').getAttribute('data-pose')).toBe('play');
  });

  test('a language switch keeps the reaction pose', async ({ page }) => {
    await seedPanda(page, { food: 5 * H, fun: 1 * H, brush: 1 * H });
    await openPanda(page);
    await press(page, 'food');
    await page.locator('.lang-toggle:visible').click();
    await expect(page.locator('label[for="pm-food"]')).toHaveText('Comida');
    expect(await page.locator('.pet-svg').getAttribute('data-pose')).toBe('eat');
  });

  test('a refusal changes no pose', async ({ page }) => {
    await seedPanda(page, { food: 5 * H, fun: 0, brush: 1 * H });
    await openPanda(page);
    await press(page, 'fun');
    await expect(page.locator('.pet-msg')).toHaveText('Panda is too tired to play.');
    await pose(page).toHaveAttribute('data-pose', 'hungry', { timeout: 1 });
  });

  test('calm motion: the pose still changes, no animation', async ({ page }) => {
    await seedPanda(page, { food: 5 * H, fun: 1 * H, brush: 1 * H });
    await openPanda(page, '/index.html?lang=en&motion=calm');
    await press(page, 'food');
    await pose(page).toHaveAttribute('data-pose', 'eat', { timeout: 1000 });
    const name = await page.locator('.pet-cat').evaluate((el) => getComputedStyle(el).animationName);
    expect(name).toBe('none');
  });

  test('the drawing in the HTML is the happy pose of the script', async ({ page }) => {
    const raw = await (await page.request.get('/index.html')).text();
    await seedPanda(page, { food: 5 * H, fun: 1 * H, brush: 1 * H });
    await openPanda(page);
    await pose(page).toHaveAttribute('data-pose', 'hungry');
    await press(page, 'food');
    await pose(page).toHaveAttribute('data-pose', 'happy', { timeout: 4000 });
    const [fromHtml, fromJs] = await page.evaluate((html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const box = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      box.innerHTML = doc.querySelector('.pet-cat').innerHTML;
      return [box.innerHTML, document.querySelector('.pet-cat').innerHTML];
    }, raw);
    expect(fromHtml).toContain('panda-h');
    expect(fromHtml).toBe(fromJs);
  });

  for (const w of [320, 480, 768, 1280]) {
    test(`the drawing stays in the tile and off the meters at ${w}px`, async ({ page }) => {
      await openPanda(page, URL_EN, { w, h: 900 });
      const a = await page.locator('.pet-svg').boundingBox();
      const b = await page.locator('.pet-play').boundingBox();
      const t = await page.locator('.tile-pet').boundingBox();
      const apart =
        a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5;
      expect(apart).toBe(true);
      expect(a.x).toBeGreaterThanOrEqual(t.x);
      expect(a.y).toBeGreaterThanOrEqual(t.y);
      expect(a.x + a.width).toBeLessThanOrEqual(t.x + t.width + 0.5);
      expect(a.y + a.height).toBeLessThanOrEqual(t.y + t.height + 0.5);
    });
  }

  test('without JS the actions stay hidden in the HTML', async ({ page }) => {
    const res = await page.request.get('/index.html');
    expect(await res.text()).toContain('class="pet-actions" hidden');
  });

  test('axe: no violations in the Panda tile', async ({ page }) => {
    await seedPanda(page, { food: 5 * H, fun: 1 * H, brush: 1 * H });
    await openPanda(page);
    await page.locator('.pet-btn[data-act="food"]').click();
    await expect(page.locator('.pet-msg')).toHaveText('Panda ate it all. Food 100%.');
    const res = await new AxeBuilder({ page })
      .include('.tile-pet')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(res.violations).toEqual([]);
  });
});
