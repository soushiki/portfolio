import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ORIGIN = 'https://sebherr.netlify.app/';
const SUBPAGES = [
  'services.html', 'nyc311.html', 'secop.html', 'secop-sql.html',
  'public/html/minoscreto.html', 'public/html/ingresos.html', 'public/html/ingresos-demo.html',
  'public/html/formato-medico.html', 'public/html/cat-gacha.html',
];
const ALL = ['index.html', ...SUBPAGES];

const meta = (html, attr, key) => {
  const m = html.match(new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`, 'i'));
  return m ? m[1] : null;
};

function info(file) {
  const html = readFileSync(path.join(root, file), 'utf8');
  return {
    og: meta(html, 'property', 'og:image'),
    tw: meta(html, 'name', 'twitter:image'),
    alt: meta(html, 'property', 'og:image:alt'),
  };
}

for (const file of ALL) {
  test(`og image: ${file}`, () => {
    const { og, tw, alt } = info(file);
    expect(og, 'og:image').toBeTruthy();
    expect(tw).toBe(og);
    expect(og.startsWith(ORIGIN)).toBe(true);
    const local = path.join(root, og.slice(ORIGIN.length));
    expect(existsSync(local), local).toBe(true);
    const buf = readFileSync(local);
    expect(buf.readUInt32BE(16)).toBe(1200);
    expect(buf.readUInt32BE(20)).toBe(627);
    expect(alt && alt.trim().length > 0, 'og:image:alt').toBe(true);
  });
}

test('subpage og images are all different and not og-card.png', () => {
  const urls = SUBPAGES.map((f) => info(f).og);
  expect(new Set(urls).size).toBe(SUBPAGES.length);
  for (const u of urls) expect(u.endsWith('/og-card.png')).toBe(false);
});
