import { test, expect } from './fixtures.js';

// Every page with a glass kitty, and how many are written in its HTML.
const PAGES = {
  '/index.html': 9, '/nyc311.html': 1, '/secop.html': 1, '/secop-sql.html': 1, '/services.html': 1,
  '/public/html/minoscreto.html': 1, '/public/html/ingresos.html': 1,
  '/public/html/ingresos-demo.html': 1, '/public/html/formato-medico.html': 1,
};
// The side bar's kitty is a JS clone without <defs>; it uses the Bolívar kitty's.
const CAT = 'svg:has(.lash):not(.rail-cat)';

const load = async (page, url) => {
  await page.goto(url, { waitUntil: 'load' });
  // Closed lanterns hide the open eyes of some kitties.
  await page.evaluate(() => document.querySelectorAll('.lamp').forEach((l) => l.classList.add('open')));
};
// translateY and animation name of every lid and lash, plus the transform of each eye group.
const lids = (page) => page.evaluate(() => [...document.querySelectorAll('.up, .lo, .lash')].map((e) => {
  const s = getComputedStyle(e);
  return { part: e.getAttribute('class'), y: Math.round(new DOMMatrix(s.transform).m42 * 10) / 10, name: s.animationName };
}));
const eyeTransforms = (page) => page.evaluate(() => [...document.querySelectorAll('.lash')].map((l) =>
  getComputedStyle(l.previousElementSibling.previousElementSibling).transform));
const seek = (page, ms) => page.evaluate((t) => {
  for (const a of document.getAnimations()) {
    if (a.effect.target.matches('.up, .lo, .lash')) { a.pause(); a.currentTime = t; }
  }
}, ms);
const REST = { up: -4, lo: 62, lash: 0 };

for (const [url, cats] of Object.entries(PAGES)) {
  test(`${url}: two lids per eye, closed at 96 %, at rest at 0 %`, async ({ page }) => {
    await load(page, url + '?motion=full&lang=en');
    await expect(page.locator(CAT)).toHaveCount(cats);
    const found = await page.locator(CAT).evaluateAll((a) => a.map((v) => ({
      counts: ['clipPath[id$="-clipL"], clipPath[id$="-clipR"]', '.up', '.lo', '.lash', 'linearGradient[id$="-lid"]'].map((q) => v.querySelectorAll(q).length),
      colours: [...[...v.querySelectorAll('linearGradient[id$="-lid"] stop')].map((s) => s.getAttribute('stop-color')),
        v.querySelector('.lo')?.getAttribute('fill')],
    })));
    for (const c of found) {
      expect(c.counts).toEqual([2, 2, 2, 2, 1]);
      expect(c.colours).toHaveLength(3);
      for (const col of c.colours) expect(col).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
      return ids.filter((id, i) => ids.indexOf(id) !== i);
    })).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelectorAll('[clip-path], .up')].map((e) =>
      (e.getAttribute('clip-path') || e.getAttribute('fill')).slice(5, -1)).filter((id) => !document.getElementById(id)))).toEqual([]);
    await expect(page.locator('.blink')).toHaveCount(0);

    await seek(page, 4800);
    const shut = await lids(page);
    expect(shut.length).toBeGreaterThanOrEqual(cats * 6);
    expect(shut.filter((l) => l.y !== 25)).toEqual([]);
    expect((await eyeTransforms(page)).filter((t) => t !== 'none')).toEqual([]);
    await seek(page, 0);
    expect((await lids(page)).filter((l) => l.y !== REST[l.part])).toEqual([]);
  });

  for (const mode of ['calm', 'reduced motion']) {
    test(`${url}: lids at rest and still with ${mode}`, async ({ page }) => {
      if (mode === 'calm') await load(page, url + '?motion=calm&lang=en');
      else { await page.emulateMedia({ reducedMotion: 'reduce' }); await load(page, url + '?lang=en'); }
      const now = await lids(page);
      expect(now.length).toBeGreaterThanOrEqual(cats * 6);
      expect(now.filter((l) => l.y !== REST[l.part] || l.name !== 'none')).toEqual([]);
    });
  }
}

test('project page kitties show one pair of eyes', async ({ page }) => {
  for (const url of ['/secop.html', '/secop-sql.html', '/public/html/formato-medico.html']) {
    await load(page, url + '?lang=en');
    await expect(page.locator('.pg-kit .awake')).toBeVisible();
    await expect(page.locator('.pg-kit .asleep')).toBeHidden();
  }
});

test('lid colours follow each lantern kitty', async ({ page }) => {
  await load(page, '/index.html?lang=en');
  const fill = (k) => page.locator(`[data-tile="${k}"] .kit .lo`).first().getAttribute('fill');
  expect(await fill('mino')).not.toBe(await fill('ingresos'));
});
