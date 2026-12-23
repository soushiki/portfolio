import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { load, resOverlaps } from './helpers.js';

const open = async (page, lang = 'en', w = 1280, h = 900) => load(page, `/index.html?lang=${lang}&motion=calm`, { w, h });
const TEXT = {
  en: {
    hiw: ['How I test', 'Three projects, from the problem to the result.', 'NYC 311 API tests', 'Web QA checker', 'Minoscreto', 'Problem', 'Check', 'Result',
      'An app that uses a public API breaks when the API changes.', 'The first run found accessibility problems on this site.', 'Every change runs all the tests again on GitHub.'],
    proof: ['Proof, not promises', '13 → 0', '13.7%', '55.7%', '276', 'missed receipts, on 103 real receipts checked by hand (Ingresos App)', 'automated tests protect one privacy tool (Minoscreto)'],
  },
  es: {
    hiw: ['Cómo pruebo', 'Tres proyectos, del problema al resultado.', 'Pruebas de la API NYC 311', 'Revisor de calidad web', 'Minoscreto', 'Problema', 'Prueba', 'Resultado',
      'Una app que usa una API pública se rompe cuando la API cambia.', 'La primera ejecución encontró problemas de accesibilidad en este sitio.', 'Cada cambio vuelve a correr todas las pruebas en GitHub.'],
    proof: ['Pruebas, no promesas', '13 → 0', '13,7 %', '55,7 %', '276', 'recibos perdidos, en 103 recibos reales revisados a mano (Ingresos App)', 'pruebas automáticas protegen una herramienta de privacidad (Minoscreto)'],
  },
};

test('sections in order, and every dot points to one', async ({ page }) => {
  await open(page);
  expect(await page.locator('main > section').evaluateAll((a) => a.map((s) => s.id))).toEqual(['intro', 'projects', 'howtest', 'proof', 'about', 'skills', 'more', 'contact']);
  const dots = await page.locator('.dots a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
  expect(dots).toEqual(['#intro', '#projects', '#howtest', '#proof', '#about', '#contact']);
  for (const d of dots) await expect(page.locator(d)).toHaveCount(1);
});

test('NYC 311 is first and open; 8 result lines, only the open one hidden', async ({ page }) => {
  await open(page);
  const t = page.locator('[data-tile]');
  expect(await t.evaluateAll((a) => a.map((e) => e.dataset.tile))).toEqual(['nyc', 'webqa', 'mino', 'theft', 'ingresos', 'secop', 'formato', 'data']);
  await expect(t.first()).toHaveClass(/open/);
  await expect(t.first().locator('img.sharp')).toHaveAttribute('src', /nyc[.]webp$/);
  await expect(page.locator('[data-tile="mino"] img.sharp')).not.toHaveAttribute('src', /./);
  await expect(page.locator('.res')).toHaveCount(8);
  expect(await page.locator('[data-tile]').evaluateAll((a) => a.filter((e) => !e.querySelector('.res').getClientRects().length).map((e) => e.dataset.tile))).toEqual(['nyc']);
});

for (const lang of ['en', 'es']) {
  test(`no unfinished text, How I test and Proof: ${lang}`, async ({ page }) => {
    await open(page, lang);
    await expect(page.locator('.todo')).toHaveCount(0);
    expect(await page.locator('body').textContent()).not.toMatch(/Your sentence goes|Aquí va tu frase/);
    expect(await page.locator('body').innerText()).not.toMatch(/Your sentence|Tu frase/i);
    for (const [id, key] of [['#howtest', 'hiw'], ['#proof', 'proof']]) {
      const txt = await page.locator(id).innerText();
      for (const x of TEXT[lang][key]) expect(txt, x).toContain(x);
    }
  });

  test(`no sideways scroll, result lines overlap nothing: ${lang}`, async ({ page }) => {
    for (const w of [320, 375, 768, 1280, 2560]) {
      await open(page, lang, w);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${w}px`).toBeLessThanOrEqual(0);
      expect(await resOverlaps(page), `${w}px`).toEqual([]);
    }
  });
}

test('no request for commits', async ({ page, ghCalls }) => {
  await open(page);
  await page.locator('.tile-checks').scrollIntoViewIfNeeded();
  await expect(page.locator('.checks li .ck-status').first()).toContainText('Passed');
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(500);
  expect(ghCalls.filter((u) => u.includes('/commits'))).toEqual([]);
  expect(ghCalls.length).toBe(3);
});

for (const [file, lang, other, otherFile] of [['english.html', 'en', 'es', 'spanish.html'], ['spanish.html', 'es', 'en', 'english.html']]) {
  const url = '/public/html/' + file + '?motion=calm';

  test(`resume ${lang}: header, language link, PDF link, and the link language wins`, async ({ page }) => {
    await page.goto('/index.html?lang=' + other);
    await page.evaluate((l) => localStorage.setItem('lang', l), other);
    await load(page, url, { w: 1280, h: 900 });
    await expect(page.locator('.nav-brand')).toHaveText('Sebastian Herrera');
    await expect(page.locator('.lang-toggle a[aria-current="true"]')).toHaveText(lang.toUpperCase());
    await expect(page.locator('.lang-toggle a:not([aria-current])')).toHaveAttribute('href', './' + otherFile);
    await expect(page.locator('.cvtop a[download]')).toHaveAttribute('href', `../resume/Sebastian-Herrera-resume-${lang}.pdf`);
    for (const a of await page.locator('#nav-links li:not(.hm):not(.menu3d) a, .nav-brand, .pg-back').all()) {
      await expect(a).toHaveAttribute('href', new RegExp('[?]lang=' + lang));
    }
    await page.locator('.pg-back').click();
    await page.waitForLoadState('load');
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
  });

  test(`resume ${lang}: one printed page`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'page.pdf is Chromium only');
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  });

  for (const colorScheme of ['dark', 'light']) {
    test(`resume ${lang}: axe clean, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      for (const w of [360, 1280]) {
        await load(page, url, { w, h: 800 });
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
        expect(r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).join(' | '))).toEqual([]);
      }
    });
  }

  test(`resume ${lang}: tab order`, async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Playwright WebKit does not Tab to links (Safari default)');
    await load(page, url, { w: 1280, h: 800 });
    const want = ['.pj-skip', '.nav-brand', '.lang-toggle a >> nth=0', '.lang-toggle a >> nth=1', '.nav-resume',
      '#nav-links li:not(.hm) a >> nth=0', '#nav-links li:not(.hm) a >> nth=1', '.pg-back', '.cvtop a[download]',
      '.ctc a[href^="mailto:"]', '.ctc a[href^="tel:"]', '.ctc a[href="https://github.com/soushiki"]', '.ctc a[href*="linkedin"]', '.pjl a >> nth=0', '.pjl a >> nth=1'];
    for (const s of want) {
      await page.keyboard.press('Tab');
      await expect(page.locator(s), s).toBeFocused();
    }
  });
}
