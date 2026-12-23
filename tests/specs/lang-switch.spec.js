import { test, expect } from './fixtures.js';

// One EN | ES switch at every width, always in the header.
for (const url of ['/index.html', '/services.html', '/public/html/ingresos.html']) {
  for (const w of [375, 900, 1280]) {
    test(`one visible switch on ${url} @ ${w}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(url + '?lang=en', { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const sw = page.locator('.lang-toggle:visible');
      await expect(sw).toHaveCount(1);
      await expect(sw).toHaveAccessibleName('Cambiar idioma / Change language');
      expect(await sw.evaluate((e) => !!e.closest('.nav'))).toBe(true);
      const before = await sw.boundingBox();
      expect(before.height).toBeGreaterThanOrEqual(44);
      await sw.click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'es');
      expect(page.url()).toContain('lang=es');
      expect(await page.evaluate(() => localStorage.getItem('lang'))).toBe('es');
      await expect(sw).toHaveCount(1);
      await expect(page.locator('.lang-toggle [data-l="es"].is-active')).toHaveCount(1);
      expect(Math.abs((await sw.boundingBox()).x - before.x)).toBeLessThanOrEqual(0.5);
    });
  }
}
