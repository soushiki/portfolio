import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';

const KEYS = ['mino', 'ingresos', 'theft', 'data', 'formato', 'nyc', 'webqa', 'secop'];
const tile = (page, k) => page.locator(`[data-tile="${k}"]`);
const openKeys = (page) => page.locator('[data-tile].open').evaluateAll((a) => a.map((e) => e.dataset.tile));
const open = async (page, w, h = 900, query = 'lang=en') => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto('/index.html?' + query, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#projects .rows').evaluate((e) => e.scrollIntoView({ block: 'start', behavior: 'instant' }));
};
const settled = (page) => page.waitForTimeout(600);
const sectionH = (page) => page.locator('#projects').evaluate((e) => e.getBoundingClientRect().height);
const rect = (page, k) => tile(page, k).evaluate((t) => {
  const r = t.getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, height: r.height, head: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0 };
});
// The kitty sits on the lantern: the part of the tile that is never covered by the label button's text.
const kitty = (page, k) => tile(page, k).locator('.kit');

test('1 Minoscreto open at load, exactly one open', async ({ page }) => {
  await open(page, 1280);
  expect(await openKeys(page)).toEqual(['mino']);
  await expect(tile(page, 'mino').locator('button')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#projects button[aria-expanded="true"]')).toHaveCount(1);
});

for (const w of [375, 900, 1280]) {
  test(`2 each lantern opens on click @ ${w}`, async ({ page }) => {
    await open(page, w);
    const h0 = await sectionH(page);
    for (const k of [...KEYS.slice(1), 'mino']) {
      await kitty(page, k).scrollIntoViewIfNeeded();
      const bottom0 = (await rect(page, k)).bottom;
      await kitty(page, k).click();
      await settled(page);
      expect(await openKeys(page), k).toEqual([k]);
      // Text stays inside its pane, in both rows and grid.
      const spare = await tile(page, k).evaluate((t) => t.getBoundingClientRect().bottom - t.querySelector('.info').getBoundingClientRect().bottom);
      expect(spare, k + ' text fits').toBeGreaterThanOrEqual(0);
      // In two rows the page must not jump. In the grid at 900 heights differ: the card is fully on screen or keeps its bottom edge.
      if (w >= 1280) expect(Math.abs((await sectionH(page)) - h0), k + ' height').toBeLessThanOrEqual(1);
      else if (w === 900) {
        const r = await rect(page, k);
        expect((r.top >= r.head && r.bottom <= 900) || Math.abs(r.bottom - bottom0) <= 2, k + ' kept in place').toBe(true);
      }
    }
  });
}

for (const w of [320, 375, 1280]) {
  test(`2b Spanish pane text fits @ ${w}`, async ({ page }) => {
    await open(page, w, 900, 'lang=es&motion=calm');
    for (const k of KEYS) {
      await tile(page, k).locator('button').focus();
      const spare = await tile(page, k).evaluate((t) => t.getBoundingClientRect().bottom - t.querySelector('.info').getBoundingClientRect().bottom);
      expect(spare, k).toBeGreaterThanOrEqual(0);
    }
  });
}

test('3 Ingresos open, the Bolívar kitty opens Bolívar, never Web QA', async ({ page }) => {
  test.setTimeout(120000); // 10 rounds; WebKit on Windows draws this section at about 10 fps
  await open(page, 1280);
  for (let i = 0; i < 10; i++) {
    await tile(page, 'ingresos').locator('button').focus();
    await settled(page);
    expect(await openKeys(page)).toEqual(['ingresos']);
    if (i % 2) {
      const a = await tile(page, 'formato').boundingBox();
      const b = await tile(page, 'secop').boundingBox();
      for (let x = a.x; x <= b.x + b.width / 2; x += 40) await page.mouse.move(x, b.y - 30);
    }
    await kitty(page, 'secop').click();
    await settled(page);
    expect(await openKeys(page), 'run ' + i).toEqual(['secop']);
    await page.mouse.move(2, 2);
  }
});

test('4 Tab opens the focused lantern even with a resting mouse on another', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit does not Tab to links (Safari default)');
  await open(page, 1280);
  const b = await tile(page, 'webqa').boundingBox();
  await page.waitForTimeout(300);
  await page.mouse.move(b.x + b.width / 2 - 8, b.y + b.height / 2);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await settled(page);
  await tile(page, 'mino').locator('button').focus();
  await settled(page);
  expect(await openKeys(page)).toEqual(['mino']);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab'); // Try it, code, next lantern
  await settled(page);
  expect(await openKeys(page)).toEqual(['ingresos']);
});

test('5 links of closed lanterns are not in the Tab order', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit does not Tab to links (Safari default)');
  await open(page, 1280);
  await tile(page, 'mino').locator('button').focus();
  const seen = [];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    seen.push(await page.evaluate(() => document.activeElement.closest('[data-tile]')?.dataset.tile));
  }
  expect(seen).toEqual(['mino', 'mino', 'ingresos', 'ingresos']);
  expect(await page.locator('[data-tile]:not(.open) .info a').evaluateAll((a) => a.every((e) => getComputedStyle(e).visibility === 'hidden'))).toBe(true);
});

for (const [name, setup, query] of [['Motion button', null, 'lang=en&motion=calm'], ['OS reduced motion', { reducedMotion: 'reduce' }, 'lang=en']]) {
  test(`6 calm mode has no running animations (${name})`, async ({ page }) => {
    if (setup) await page.emulateMedia(setup);
    await open(page, 1280, 900, query);
    await kitty(page, 'nyc').click();
    await page.waitForTimeout(100);
    const running = await page.evaluate(() => document.getAnimations()
      .filter((a) => a.playState === 'running' && a.effect.target?.closest?.('#intro, #projects')).map((a) => a.animationName || a.transitionProperty));
    expect(running).toEqual([]);
  });
}

test('7 Spanish names, facts and links', async ({ page }) => {
  await open(page, 1280, 900, 'lang=es');
  await expect(tile(page, 'theft').locator('button')).toHaveAccessibleName('Datos de hurto en Colombia');
  await expect(tile(page, 'secop').locator('button')).toHaveAccessibleName('Contratos públicos de Bolívar');
  await expect(tile(page, 'mino').locator('.fact [data-i18n]')).toHaveText('276 pruebas automáticas');
  await expect(tile(page, 'mino').locator('.acts a [data-i18n]')).toHaveText(['Pruébalo ahora', 'Ver el código']);
  await expect(tile(page, 'ingresos').locator('.acts a [data-i18n]')).toHaveText(['Caso de estudio']);
  await expect(tile(page, 'mino').locator('img.sharp')).toHaveAttribute('alt', 'Minoscreto: captura de pantalla de la aplicación');
});

test('8 all pictures load', async ({ page }) => {
  await open(page, 1280);
  await expect.poll(() => page.locator('#projects img.sharp').evaluateAll((a) => a.filter((i) => i.complete && i.naturalWidth === 1120).length)).toBe(8);
});

test('9 axe clean on #projects with each lantern open', async ({ page }) => {
  test.setTimeout(60000);
  await open(page, 1280, 900, 'lang=en&motion=calm');
  for (const k of KEYS) {
    await tile(page, k).locator('button').focus();
    const res = await new AxeBuilder({ page }).include('#projects').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(res.violations.map((v) => v.id + ' ' + v.nodes.map((n) => n.target.join(' ')).join(' | ')), k).toEqual([]);
  }
});

test('10 every link of the old cards is in the project notes', async ({ page }) => {
  await open(page, 1280);
  const hrefs = await page.locator('.project-notes a').evaluateAll((a) => a.map((e) => e.getAttribute('href').replace(/[?&]lang=en$/, '')));
  const gh = 'https://github.com/soushiki/';
  for (const u of [
    'https://minoscreto.netlify.app/', './public/html/minoscreto.html', gh + 'minoscreto',
    './public/html/ingresos.html', './public/html/ingresos-demo.html', './public/html/formato-medico.html',
    'https://soushiki.github.io/data-science/', './nyc311.html', gh + 'api-tests-nyc311', gh + 'api-tests-nyc311/blob/main/TEST-PLAN.md',
    gh + 'web-qa-checker', gh + 'web-qa-checker/blob/main/reports/sample/report.md', gh + 'secop-bolivar', './secop.html',
    gh + 'data-science/tree/main/projects/colombia-theft-quality', 'https://soushiki.github.io/data-science/colombia-theft-quality/',
  ]) expect(hrefs, u).toContain(u);
});

test('11 the whole ear twitches, not only its pink inside; calm and reduced motion stop it', async ({ page }) => {
  // For the element that carries the ear animation: what it holds, and the animation it runs.
  const ears = (sel) => page.locator(`${sel} .twl, ${sel} .twr`).evaluateAll((a) => a.map((e) => ({
    pink: !!e.matches('[fill="#FFAFD8"]') || !!e.querySelector('[fill="#FFAFD8"]'),
    glass: !!e.querySelector('image[href$="glass.webp"]'),
    rim: !!e.querySelector(':scope > path[stroke^="url("]'),
    anim: getComputedStyle(e).animationName,
  })));
  for (const [url, sel, names] of [['/index.html', '.hero-cat', ['ear', 'ear-r']], ['/services.html', '.pg-kit', ['pg-ear', 'pg-ear-r']]]) {
    const whole = { pink: true, glass: true, rim: true };
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(url + '?lang=en&motion=full', { waitUntil: 'load' });
    expect(await ears(sel), url).toEqual(names.map((anim) => ({ ...whole, anim })));
    await page.goto(url + '?lang=en&motion=calm', { waitUntil: 'load' });
    expect((await ears(sel)).map((e) => e.anim), url + ' calm').toEqual(['none', 'none']);
    await page.goto(url + '?lang=en&motion=full', { waitUntil: 'load' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect((await ears(sel)).map((e) => e.anim), url + ' reduced').toEqual(['none', 'none']);
  }
});

for (const w of [320, 360, 375, 412, 1000, 1280]) {
  test(`12 open card: title above the text, room under the buttons @ ${w}`, async ({ page }) => {
    test.setTimeout(60000);
    for (const lang of ['en', 'es']) {
      await open(page, w, 900, `lang=${lang}&motion=calm`);
      for (const k of KEYS) {
        await tile(page, k).locator('button').focus();
        const m = await tile(page, k).evaluate((t) => {
          const q = (s) => t.querySelector(s).getBoundingClientRect();
          return { title: q('.hl').top - q('.lbl').bottom, under: t.getBoundingClientRect().bottom - q('.acts').bottom };
        });
        expect(m.title, `${k} ${lang} title`).toBeGreaterThanOrEqual(0);
        expect(m.under, `${k} ${lang} under buttons`).toBeGreaterThanOrEqual(16);
      }
    }
  });
}

test('13 a language switch keeps the open card height', async ({ page }) => {
  for (const [w, keys] of [[320, ['theft', 'secop']], [375, ['theft', 'secop']], [412, ['data']]]) {
    await open(page, w, 900, 'lang=es&motion=calm');
    for (const k of keys) {
      await tile(page, k).locator('button').focus();
      const es = (await rect(page, k)).height;
      await page.evaluate(() => window.I18N.set('en'));
      expect(Math.abs((await rect(page, k)).height - es), `${k} ${w} en`).toBeLessThanOrEqual(1);
      await page.evaluate(() => window.I18N.set('es'));
      expect(Math.abs((await rect(page, k)).height - es), `${k} ${w} es`).toBeLessThanOrEqual(1);
    }
  }
});

test('14 a tapped card moves to the middle of a phone screen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 375, 812);
  for (const k of [...KEYS.slice(1), 'mino']) {
    await tile(page, k).locator('button').click();
    const r = await rect(page, k);
    const atLimit = await page.evaluate((head) => Math.abs(document.getElementById('projects').getBoundingClientRect().top - head) <= 4, r.head);
    const space = 812 - r.head;
    const off = r.height > space ? r.top - r.head - 8 : r.top + r.height / 2 - (r.head + space / 2);
    expect(Math.abs(off) <= 4 || atLimit, `${k} off by ${off}`).toBe(true);
  }
  const y = await page.evaluate(() => scrollY);
  await tile(page, 'mino').locator('.fact').click();
  expect(await page.evaluate(() => scrollY), 'tap on the open card').toBe(y);
});

for (const w of [1000, 1280]) {
  for (const k of ['webqa', 'data', 'nyc', 'secop']) {
    test(`15 hover opens ${k} once, no flicker @ ${w}`, async ({ page }) => {
      test.setTimeout(60000);
      for (const f of [0.06, 0.5, 0.94]) {
        await open(page, w, 800, 'lang=en&motion=full');
        await tile(page, k).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
        const b = await tile(page, k).boundingBox();
        const x = b.x + b.width * f, y = b.y + b.height / 2;
        await page.mouse.move(2, 2);
        await page.evaluate(() => {
          window.seen = [];
          new MutationObserver(() => {
            const now = [...document.querySelectorAll('[data-tile].open')].map((e) => e.dataset.tile).join();
            if (window.seen.at(-1) !== now) window.seen.push(now);
          }).observe(document.querySelector('#projects .rows'), { subtree: true, attributeFilter: ['class'] });
        });
        await page.waitForTimeout(300);
        await page.mouse.move(x - 8, y);
        await page.mouse.move(x, y);
        for (let i = 1; i <= 26; i++) {
          await page.mouse.move(x + (i % 2), y);
          await page.waitForTimeout(50);
        }
        expect(await page.evaluate(() => window.seen), 'at ' + f).toEqual([k]);
      }
    });
  }
}

for (const w of [1000, 1280]) {
  test(`16 Tab: each opened card is fully on screen @ ${w}`, async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright WebKit does not Tab to links (Safari default)');
    test.setTimeout(60000);
    await open(page, w, 800);
    await tile(page, 'mino').locator('button').focus();
    const seen = new Set();
    for (let i = 0; i < 30 && seen.size < KEYS.length - 1; i++) {
      await page.keyboard.press('Tab');
      const k = await page.evaluate(() => document.activeElement.matches('[data-tile] button') && document.activeElement.closest('[data-tile]').dataset.tile);
      if (!k) continue;
      seen.add(k);
      await settled(page);
      const r = await rect(page, k);
      if (r.height <= 800 - r.head - 16) {
        expect(r.top, k + ' top').toBeGreaterThanOrEqual(r.head);
        expect(r.bottom, k + ' bottom').toBeLessThanOrEqual(800);
      }
    }
    expect(seen.size).toBe(KEYS.length - 1);
  });
}

// Opens a tile and reads the animations of the shelf in the same task.
const openedAnimations = (page) => page.evaluate(() => {
  document.querySelector('[data-tile="nyc"] button').click();
  return document.getAnimations().filter((a) => a.effect.target?.closest?.('#projects'))
    .map((a) => ({ script: a.constructor.name === 'Animation', props: a.effect.getKeyframes().flatMap((f) => Object.keys(f)).filter((p) => !['offset', 'computedOffset', 'easing', 'composite'].includes(p)) }));
});

test('17 opening animates transform only; calm and reduced motion animate nothing', async ({ page }) => {
  await open(page, 1280, 900, 'lang=en&motion=calm');
  expect(await openedAnimations(page), 'calm').toEqual([]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 1280);
  expect(await openedAnimations(page), 'reduced').toEqual([]);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, 1280, 900, 'lang=en&motion=full');
  const own = (await openedAnimations(page)).filter((a) => a.script);
  expect(own.length).toBeGreaterThan(0);
  expect([...new Set(own.flatMap((a) => a.props))]).toEqual(['transform']);
});

// The mouse during and after a scroll (2026-12-23).
test.describe('mouse and scroll', () => {
  const show = async (page) => {
    await open(page, 1366, 768, 'lang=en&motion=full');
    await page.waitForTimeout(400);
  };
  const middle = async (page, k) => {
    const b = await kitty(page, k).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const pupils = (page, sel = '#main [data-pupil]') => page.locator(sel).evaluateAll((a) => a.map((p) => p.style.transform));

  // A hand on a mouse wheel: one notch every 130 ms from the top of the page, while the mouse shakes 1-6 px.
  test('18 a shaking mouse during a wheel scroll opens no gem and the page never goes back', async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 950 });
    await page.goto('/index.html?lang=en&motion=full', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const x = 1920 * 0.45, y = 950 * 0.55;
    await page.mouse.move(x, y);
    await page.waitForTimeout(600);
    await page.evaluate(() => {
      window.seen = [];
      window.ys = [];
      new MutationObserver(() => {
        const now = [...document.querySelectorAll('[data-tile].open')].map((e) => e.dataset.tile).join();
        if (now !== 'mino') window.seen.push(now + ' @ ' + Math.round(scrollY));
      }).observe(document.querySelector('#projects .rows'), { subtree: true, attributeFilter: ['class'] });
      (function f() { window.ys.push(window.scrollY); requestAnimationFrame(f); })();
    });
    for (let i = 0; i < 14; i++) {
      await page.mouse.wheel(0, 100);
      for (let k = 0; k < 5; k++) {
        await page.mouse.move(x + ((i * 2) % 5) + (k % 3), y + ((i + k) % 4));
        await page.waitForTimeout(26);
      }
    }
    const r = await page.evaluate(() => ({ seen: window.seen, ys: window.ys, top: document.querySelector('#projects').getBoundingClientRect().top }));
    expect(r.seen).toEqual([]);
    expect(r.ys.filter((v, i) => i && v < r.ys[i - 1] - 0.5), 'scrollY went down').toEqual([]);
    expect(r.top, 'the scroll went past the top of #projects').toBeLessThan(0);
  });

  test('19 after 400 ms at rest, a 10 px move on a closed gem opens it', async ({ page }) => {
    await show(page);
    await page.mouse.wheel(0, 40);
    await page.waitForTimeout(400);
    const p = await middle(page, 'nyc');
    await page.mouse.move(p.x - 5, p.y);
    await page.mouse.move(p.x + 5, p.y, { steps: 5 });
    await expect.poll(() => openKeys(page)).toEqual(['nyc']);
  });

  test('20 a click right after a scroll opens the gem', async ({ page }) => {
    await show(page);
    const y0 = await page.evaluate(() => scrollY);
    await page.mouse.wheel(0, 40);
    await page.waitForFunction((y) => scrollY >= y + 40, y0); // the wheel call returns before the page has moved
    const p = await middle(page, 'nyc');
    await page.mouse.click(p.x, p.y);
    expect(await openKeys(page)).toEqual(['nyc']);
  });

  test('21 on #intro only the cats on screen move their eyes', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/index.html?lang=en&motion=full', { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    await page.mouse.move(100, 100);
    await page.mouse.move(300, 500, { steps: 3 });
    await expect.poll(async () => (await pupils(page, '#intro [data-pupil]')).every(Boolean)).toBe(true);
    expect((await pupils(page, '#intro [data-pupil]')).length).toBeGreaterThan(0);
    const off = await page.locator('#main [data-pupil]').evaluateAll((a) => a
      .filter((p) => { const r = p.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth; })
      .map((p) => p.style.transform));
    expect(off.length).toBeGreaterThan(0);
    expect(off.filter(Boolean)).toEqual([]);
    expect(await page.locator('#main').evaluate((m) => m.style.getPropertyValue('--dx'))).toBe('');
  });

  test('22 the eyes rest during a wheel scroll', async ({ page }) => {
    await show(page);
    await page.mouse.move(300, 300);
    await page.mouse.move(400, 400, { steps: 3 });
    await expect.poll(async () => (await pupils(page)).some(Boolean)).toBe(true);
    await page.mouse.wheel(0, 20);
    await page.waitForTimeout(50);
    const before = await pupils(page);
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 20);
      await page.mouse.move(400 + i * 20, 400 - i * 10);
      await page.waitForTimeout(40);
      expect(await pupils(page), 'notch ' + i).toEqual(before);
    }
  });
});
