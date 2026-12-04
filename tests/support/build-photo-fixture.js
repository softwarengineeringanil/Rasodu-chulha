// Builds .tmp/photo-site: a copy of the site in which EVERY catalogue entry has a (synthetic, clearly fake) 4:3 photo, so
// the photo layout, fallback, lazy-loading and mapping tests exercise the real generator and CSS. Never published.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium } = require('@playwright/test');
const { cssFor } = require('./photo-colors.js');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, '.tmp/photo-site');
const COPY = ['index.html', 'privacy.html', 'robots.txt', 'sitemap.xml', 'css', 'js', 'assets', 'data', 'tools'];

module.exports = async function build() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const n of COPY) fs.cpSync(path.join(ROOT, n), path.join(OUT, n), { recursive: true });
  const menu = JSON.parse(fs.readFileSync(path.join(OUT, 'data/menu.json'), 'utf8'));
  const entries = [].concat(...menu.categories.map((c) => c.items.concat(c.addons || [])));
  const dir = path.join(OUT, 'assets/images/menu'); fs.mkdirSync(dir, { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [i, e] of entries.entries()) {
    for (const [suffix, w, h] of [['', 800, 600], ['-480', 480, 360]]) {
      const b64 = await page.evaluate(([color, label, w, h]) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,.9)'; g.font = 'bold 36px sans-serif'; g.textAlign = 'center'; g.fillText(label, w / 2, h - 30);   // label sits at the bottom; the centre stays a flat colour
        return c.toDataURL('image/webp', 0.8).split(',')[1];
      }, [cssFor(e.id), 'TEST IMAGE · ' + e.id.slice(0, 22), w, h]);
      fs.writeFileSync(path.join(dir, e.id + suffix + '.webp'), Buffer.from(b64, 'base64'));
    }
    // mark a few as illustrative so the "Illustrative image" label is exercised
    if (i % 5 === 0) e.photo = 'illustrative'; else e.photo = 'authentic';
  }
  await browser.close();
  // write the photo kinds back into the fixture copy and regenerate the menu from it
  const byId = Object.fromEntries(entries.map((e) => [e.id, e.photo]));
  for (const c of menu.categories) for (const x of c.items.concat(c.addons || [])) x.photo = byId[x.id];
  fs.writeFileSync(path.join(OUT, 'data/menu.json'), JSON.stringify(menu, null, 2));
  execFileSync('python3', [path.join(OUT, 'tools/build_menu.py'), '--root', OUT], { stdio: 'pipe' });
  return OUT;
};
