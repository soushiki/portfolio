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
      await kitty(page, k).click();
      await settled(page);
      expect(await openKeys(page), k).toEqual([k]);
      // Text stays inside its pane, in both rows and grid.
      const spare = await tile(page, k).evaluate((t) => t.getBoundingClientRect().bottom - t.querySelector('.info').getBoundingClientRect().bottom);
      expect(spare, k + ' text fits').toBeGreaterThanOrEqual(0);
      // From 900 px of window the page must not jump (two rows, or the grid where every pane has one height).
      if (w >= 900) expect(Math.abs((await sectionH(page)) - h0), k + ' height').toBeLessThanOrEqual(1);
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
  test.setTimeout(60000);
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
  await expect(tile(page, 'mino').locator('.fact')).toHaveText('276 pruebas automáticas');
  await expect(tile(page, 'mino').locator('.acts a')).toHaveText(['Pruébalo ahora', 'Ver el código']);
  await expect(tile(page, 'ingresos').locator('.acts a')).toHaveText(['Caso de estudio']);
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
