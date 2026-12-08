import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';

const URL = '/secop-sql.html';
const EN = URL + '?motion=calm&lang=en';
const ES = URL + '?motion=calm&lang=es';

async function loadData(page) {
  await page.locator('#sqlp-load').click();
  await expect(page.locator('#sqlp-status')).toContainText(/Ready|Listo/, { timeout: 30000 });
}

// Run SQL and wait for a final status (Done, error, read-only, stopped).
async function runSql(page, sql, timeout = 15000) {
  await page.locator('#sqlp-sql').fill(sql);
  await page.evaluate(() => { document.getElementById('sqlp-status').textContent = '-'; });
  await page.locator('#sqlp-run').click();
  await expect(page.locator('#sqlp-status')).toHaveText(/^(Done|Listo)\.|error|read-only|Stopped|solo lectura|Detenido/i, { timeout });
}

const firstCells = (page) => page.locator('#sqlp-out tbody tr').first().locator('td');

test('1 nothing is downloaded before the click', async ({ page }) => {
  const urls = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.goto(EN, { waitUntil: 'load' });
  await page.waitForTimeout(1000);
  expect(urls.filter((u) => /sqlite\.gz|\.wasm/.test(u))).toEqual([]);
  await loadData(page);
  expect(urls.some((u) => /sqlite\.gz/.test(u))).toBe(true);
  expect(urls.some((u) => /\.wasm/.test(u))).toBe(true);
});

const PRESETS = [
  ['01', 15, 'ALCALDÍA DEL DISTRITO TURÍSTICO Y CULTURAL DE CARTAGENA DE INDIAS'],
  ['02', 15, 'ASAMBLEA DEPARTAMENTAL DE BOLIVAR'],
  ['03', 4, 'Directa'],
  ['04', 15, 'INSTITUTO COLOMBIANO DE BIENESTAR FAMILIAR REGIONAL BOLIVAR'],
  ['05', 8, /^Servicios profesionales/],
  ['06', 4, '2022'],
];
for (const [n, rows, first] of PRESETS) {
  test(`2 preset ${n}`, async ({ page }) => {
    await page.goto(EN, { waitUntil: 'load' });
    await loadData(page);
    await page.locator(`.sqlp-preset[data-q="${n}"]`).click();
    await expect(page.locator('#sqlp-out caption')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#sqlp-status')).toHaveText('Done.');
    await expect(page.locator('#sqlp-out tbody tr')).toHaveCount(rows);
    const c0 = firstCells(page).first();
    if (first instanceof RegExp) await expect(c0).toHaveText(first);
    else expect(await c0.textContent()).toBe(first);
    await expect(page.locator(`.sqlp-preset[data-q="${n}"]`)).toHaveAttribute('aria-pressed', 'true');
    expect(await page.locator('#sqlp-sql').inputValue()).toMatch(/^--/);
    if (n === '01') expect(await firstCells(page).nth(1).textContent()).toBe('29,151');
  });
}

test('3 SQL error', async ({ page }) => {
  await page.goto(EN, { waitUntil: 'load' });
  await loadData(page);
  await runSql(page, 'SELEC 1');
  await expect(page.locator('#sqlp-status')).toContainText('SQL error');
});

test('4 read-only copy', async ({ page }) => {
  await page.goto(EN, { waitUntil: 'load' });
  await loadData(page);
  await runSql(page, 'DELETE FROM c');
  await expect(page.locator('#sqlp-status')).toContainText('read-only');
  await runSql(page, 'SELECT COUNT(*) FROM contratos');
  expect(await firstCells(page).first().textContent()).toBe('102,146');
});

test('5 timeout stops the query and the page keeps working', async ({ page }) => {
  await page.goto(EN, { waitUntil: 'load' });
  await loadData(page);
  await runSql(page, 'WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM r) SELECT COUNT(*) FROM r;', 10000);
  await expect(page.locator('#sqlp-status')).toContainText('Stopped after 5 seconds');
  await runSql(page, 'SELECT 1 AS uno');
  await expect(page.locator('#sqlp-out tbody tr')).toHaveCount(1);
  expect(await firstCells(page).first().textContent()).toBe('1');
});

test('6 results are capped at 200 rows', async ({ page }) => {
  await page.goto(EN, { waitUntil: 'load' });
  await loadData(page);
  await runSql(page, 'SELECT * FROM contratos');
  await expect(page.locator('#sqlp-out tbody tr')).toHaveCount(200);
  await expect(page.locator('#sqlp-out caption')).toContainText('First 200 rows');
});

test('7 values are never read as HTML', async ({ page }) => {
  await page.goto(EN, { waitUntil: 'load' });
  await loadData(page);
  const s = '<img src=x onerror=window.__x=1>';
  await runSql(page, `SELECT '${s}' AS t`);
  await page.waitForTimeout(300);
  expect(await page.locator('#sqlp-out img').count()).toBe(0);
  expect(await firstCells(page).first().textContent()).toBe(s);
  expect(await page.evaluate(() => window.__x)).toBeUndefined();
});

test('8 Ctrl+Enter runs the query', async ({ page }) => {
  await page.goto(EN, { waitUntil: 'load' });
  await loadData(page);
  await page.locator('#sqlp-sql').fill('SELECT 2 AS dos');
  await page.locator('#sqlp-sql').focus();
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('#sqlp-out tbody tr')).toHaveCount(1);
  expect(await firstCells(page).first().textContent()).toBe('2');
});

test('9 Spanish page and number format', async ({ page }) => {
  await page.goto(ES, { waitUntil: 'load' });
  await expect(page.locator('.pj-hero h1 > [data-i18n]')).toHaveText('Ejecuta el SQL detrás de los hallazgos');
  await expect(page.locator('#sqlp-load > .tile-sized > [data-i18n]')).toHaveText('Cargar los datos (2,6 MB)');
  await loadData(page);
  await runSql(page, 'SELECT COUNT(*) FROM contratos');
  expect(await firstCells(page).first().textContent()).toBe('102.146');
});

for (const [w, h] of [[360, 640], [900, 700], [1280, 800]]) {
  test(`10 no shift on language switch @ ${w}x${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(EN, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const read = () => page.evaluate(() => {
      const sels = ['.pj-hero h1', '.pj-hero .pj-lead', '#sqlp-load', '#sqlp-status', '#sqlp-sql', '#sqlp-run', '.sqlp-schema', '#sqlp-out'];
      const els = [...sels.map((s) => document.querySelector(s)), ...document.querySelectorAll('.sqlp-preset')];
      const t0 = document.querySelector('#main').getBoundingClientRect().top;
      return els.flatMap((e) => { const r = e.getBoundingClientRect(); return [r.top - t0, r.height]; });
    });
    const en = await read();
    await page.evaluate(() => window.I18N.set('es'));
    await page.waitForTimeout(100);
    const es = await read();
    expect(es.length).toBe(en.length);
    en.forEach((v, i) => expect(Math.abs(v - es[i]), `value ${i}`).toBeLessThanOrEqual(0.5));
    const ghosts = page.locator('.size-ghost');
    expect(await ghosts.count()).toBeGreaterThan(20);
    expect(await ghosts.evaluateAll((a) => a.every((e) => e.getAttribute('aria-hidden') === 'true'))).toBe(true);
  });
}

test('11 no sideways scroll', async ({ page }) => {
  const m = () => page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  for (const [w, h] of [[320, 568], [360, 640], [768, 1024], [1280, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(EN, { waitUntil: 'load' });
    const r = await m();
    expect(r[0], `${w}x${h} scrollWidth ${r[0]}`).toBeLessThanOrEqual(r[1]);
  }
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(EN, { waitUntil: 'load' });
  await loadData(page);
  await runSql(page, 'SELECT * FROM contratos');
  const r = await m();
  expect(r[0], `320 after results ${r[0]}`).toBeLessThanOrEqual(r[1]);
});

for (const [w, h] of [[360, 640], [1280, 800]]) {
  for (const colorScheme of ['light', 'dark']) {
    test(`12 axe ${w}x${h} ${colorScheme}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ colorScheme });
      await page.goto(EN, { waitUntil: 'load' });
      await loadData(page);
      await page.locator('.sqlp-preset[data-q="03"]').click();
      await expect(page.locator('#sqlp-out tbody tr')).toHaveCount(4);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).join(' | '))).toEqual([]);
    });
  }
}

test('13 load failure can be retried', async ({ page }) => {
  await page.route('**/secop-bolivar.sqlite.gz', (r) => r.abort());
  await page.goto(EN, { waitUntil: 'load' });
  await page.locator('#sqlp-load').click();
  await expect(page.locator('#sqlp-status')).toContainText('Could not load');
  await expect(page.locator('#sqlp-load')).toBeEnabled();
});
