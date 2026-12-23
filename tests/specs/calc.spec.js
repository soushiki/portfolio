import { test, expect } from './fixtures.js';
import AxeBuilder from '@axe-core/playwright';
import { load } from './helpers.js';

const URL = '/services.html?lang=en'; // page defaults to Spanish
const DESK = { w: 1280, h: 800 };

async function openTools(page, vp = DESK) {
  await load(page, URL, vp);
  await page.locator('#tab-tools').click();
  await expect(page.locator('#panel-tools')).toBeVisible();
  await page.evaluate(() => document.fonts.ready); // the card is 1px taller until the fonts load
}
const toES = async (page) => {
  await page.locator('.lang-toggle:visible').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
};

test.describe('hours saved calculator', () => {
  test('1 default output', async ({ page }) => {
    await openTools(page);
    await expect(page.locator('#calc-out')).toContainText('About 5.8 hours');
  });

  test('2 recalculates on input', async ({ page }) => {
    await openTools(page);
    await page.locator('#calc-n').fill('1000');
    await page.locator('#calc-m').fill('3');
    await expect(page.locator('#calc-out')).toContainText('About 35.8 hours');
  });

  test('3 no time saved when m <= 0.85', async ({ page }) => {
    await openTools(page);
    await page.locator('#calc-m').fill('0.5');
    await expect(page.locator('#calc-out')).toHaveText('At that speed the app saves no time.');
  });

  test('4 empty field keeps what the user typed', async ({ page }) => {
    await openTools(page);
    await page.locator('#calc-n').fill('');
    await expect(page.locator('#calc-out')).toHaveText('Enter both numbers.');
    await expect(page.locator('#calc-n')).toHaveValue('');
    await expect(page.locator('#calc-m')).toHaveValue('2');
  });

  test('5 Spanish output', async ({ page }) => {
    await openTools(page);
    await toES(page);
    await expect(page.locator('#calc-out')).toContainText('Unas 5,8 horas');
  });

  for (const vp of [{ w: 360, h: 740 }, { w: 1280, h: 800 }]) {
    test(`6 language switch shift @ ${vp.w}`, async ({ page }) => {
      await openTools(page, vp);
      const card = page.locator('article.offer.calc');
      const states = [
        ['300', '2'],
        ['', '2'],
        ['300', '0.5'],
        ['1000', '3'],
      ];
      for (const [n, m] of states) {
        await page.locator('#calc-n').fill(n);
        await page.locator('#calc-m').fill(m);
        const en = (await card.boundingBox()).height;
        await toES(page);
        const es = (await card.boundingBox()).height;
        expect(Math.round(es), `state n=${n} m=${m}`).toBe(Math.round(en)); // sub-pixel rounding only
        await page.locator('.lang-toggle:visible').click();
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      }
    });
  }

  test('7 axe on the calculator', async ({ page }) => {
    await openTools(page);
    const res = await new AxeBuilder({ page })
      .include('article.offer.calc')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const lines = res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
    expect(lines).toEqual([]);
  });
});
