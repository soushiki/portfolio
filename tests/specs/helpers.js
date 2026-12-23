export const PAGES = ['/index.html', '/services.html', '/secop.html', '/nyc311.html'];
export const VIEWPORTS = [
  { w: 320, h: 568 },
  { w: 360, h: 740 },
  { w: 768, h: 1024 },
  { w: 1280, h: 800 },
  { w: 800, h: 400 },
];

export async function load(page, url, vp) {
  await page.setViewportSize({ width: vp.w, height: vp.h });
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
}

export async function openMenu(page) {
  const t = page.locator('.nav-toggle');
  if (await t.isVisible()) {
    if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click();
    await page.waitForTimeout(400);
    return true;
  }
  return false;
}

export const raf2 = (page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

export function fmt(list) {
  return list.length ? '\n  ' + list.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n  ') : '';
}

// Every visible result line under a closed lantern must stay clear of the other lanterns, kitties and lines.
export const resOverlaps = (page) =>
  page.evaluate(() => {
    const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
    const tiles = [...document.querySelectorAll('[data-tile]')];
    const notes = document.querySelector('.project-notes').getBoundingClientRect();
    const out = [];
    for (const t of tiles) {
      const res = t.querySelector('.res');
      if (!res.getClientRects().length) continue;
      const r = res.getBoundingClientRect();
      if (r.left < 0 || r.right > document.documentElement.clientWidth) out.push(`${t.dataset.tile} off screen`);
      if (hit(r, notes)) out.push(`${t.dataset.tile} over the notes`);
      for (const o of tiles) {
        for (const s of ['.back', '.kit', '.res', '.lbl']) {
          const e = o.querySelector(s);
          if (e === res || !e.getClientRects().length) continue;
          if (hit(r, e.getBoundingClientRect())) out.push(`${t.dataset.tile} over ${o.dataset.tile} ${s}`);
        }
      }
    }
    return out;
  });
