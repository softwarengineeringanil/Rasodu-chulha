'use strict';
/* One source of truth: the website's cart products, the Worker catalogue and the unit-test fixtures must agree. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CATALOGUE, ALL_NAMES, OBSOLETE, EXPECTED_PRICES, MEAL_PLANS } = require('../fixtures/products.js');
const root = path.join(__dirname, '../..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('index.html cart products == test fixture catalogue (ids, names, ₹ prices)', () => {
  const found = [...html.matchAll(/<article[^>]*data-product[^>]*>/g)].map((m) => ({ id: /data-id="([^"]+)"/.exec(m[0])[1], name: /data-name="([^"]+)"/.exec(m[0])[1], paise: parseInt(/data-price="(\d+)"/.exec(m[0])[1], 10) * 100 }));
  assert.deepEqual(found.map((f) => f.id).sort(), Object.keys(CATALOGUE).sort());
  for (const f of found) { assert.equal(f.name.replace(/&amp;/g, '&'), CATALOGUE[f.id].name); assert.equal(f.paise, CATALOGUE[f.id].pricePaise); }
});
test('Worker catalogue == fixture catalogue', async () => {
  const { CATALOG: W } = await import('../../payments/worker/src/catalog.js');
  assert.deepEqual(Object.fromEntries(Object.entries(W).map(([k, v]) => [k, { name: v.name, pricePaise: v.pricePaise }])), CATALOGUE);
});
test('data/menu.json: all 32 entries present with the owner\'s regular prices, confirmed and cart-orderable', () => {
  const menu = JSON.parse(fs.readFileSync(path.join(root, 'data/menu.json'), 'utf8'));
  const all = [menu.signature].concat(...menu.categories.map((c) => c.items.concat(c.addons || [])));
  assert.equal(all.length, 32);
  assert.deepEqual(all.map((x) => x.name).sort(), Object.keys(EXPECTED_PRICES).sort());
  for (const x of all) {
    assert.equal(x.price, EXPECTED_PRICES[x.name] * 100, x.name);
    assert.equal(x.priceStatus, 'confirmed', x.name); assert.equal(x.order, 'cart', x.name);
  }
  assert.ok(!/"(originalPrice|mrp|salePrice|discount|promo[A-Za-z]*)"/i.test(JSON.stringify(menu)), 'no promotional price fields');
});
test('every rendered menu card shows exactly its catalogue price (no strikethrough, no discount badge)', () => {
  const cards = [...html.matchAll(/<article class="item[^>]*>[\s\S]*?<\/article>/g)].map((m) => m[0]);
  assert.equal(cards.length, 31);
  for (const c of cards) {
    const name = /data-name="([^"]+)"/.exec(c)[1].replace(/&amp;/g, '&'), shown = /item__price item__price--set">₹([\d,]+)</.exec(c);
    assert.ok(shown, name + ' shows no price');
    assert.equal(parseInt(shown[1].replace(',', ''), 10), EXPECTED_PRICES[name], name);
    assert.ok(!/<(s|del|strike)\b/i.test(c), name + ' has strikethrough markup');
  }
  assert.ok(!/line-through/.test(fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8')), 'no strikethrough styling');
  assert.ok(!/<(s|del|strike)>/i.test(html));
});
test('monthly plans keep the confirmed prices; double-meal plan prices are NOT published', () => {
  assert.ok(html.includes('<b>₹3,700</b>') && html.includes('<b>₹4,800</b>'));
  assert.ok(!/(₹|&#8377;|Rs\.?)\s?(4,?200|7,?200|8,?200)\b/.test(html), 'old/unconfirmed plan prices must not be published');
  assert.equal(MEAL_PLANS['Complete Ghar Ka Khana'], 4800);
});
test('no obsolete offers or historical prices anywhere in the published site files', () => {
  const files = ['index.html', 'privacy.html', 'js/app.js', 'js/core.js', 'js/pay.js', 'js/config.js', 'css/styles.css', 'data/menu.json', 'sitemap.xml'];
  for (const f of files) { const t = fs.readFileSync(path.join(root, f), 'utf8'); for (const re of OBSOLETE) assert.ok(!re.test(t), `${f} matches ${re}`); }
});
test('confirmed facts are present: ₹199, ₹229 (₹30 COD), ₹3,700, ₹4,800, churma not included', () => {
  for (const s of ['₹199', '₹229', '₹3,700', '₹4,800']) assert.ok(html.includes(s), s);
  assert.ok(/churma/i.test(html) && /not included|no churma|without churma/i.test(html.replace(/<[^>]+>/g, ' ')), 'churma exclusion must be stated');
});
test('canonical URL and GitHub Pages project-relative assets', () => {
  assert.ok(html.includes('<link rel="canonical" href="https://softwarengineeringanil.github.io/Rasodu-chulha/">'));
  assert.ok(!/(src|href)="\/(?!\/)/.test(html), 'root-relative URLs would break the GitHub Pages project path');
});
test('no secrets or UPI identifiers in published files', () => {
  for (const f of ['index.html', 'privacy.html', 'js/app.js', 'js/core.js', 'js/pay.js', 'js/config.js']) {
    const t = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/rzp_(live|test)_[A-Za-z0-9]{8,}/.test(t), f + ' contains a Razorpay key');
    assert.ok(!/key_secret|webhook_secret/i.test(t.replace(/\/\*[\s\S]*?\*\//g, '')), f + ' mentions a secret');
    assert.ok(!/[\w.-]+@(ybl|okhdfcbank|okaxis|oksbi|paytm|upi|ibl|axl)\b/i.test(t), f + ' contains a UPI id');
  }
});

test('official URL: every absolute site URL uses softwarengineeringanil.github.io/Rasodu-chulha/; the old anilmakhija address appears nowhere deployable', () => {
  const OFFICIAL = 'https://softwarengineeringanil.github.io/Rasodu-chulha/';
  for (const f of ['index.html', 'privacy.html', 'sitemap.xml', 'robots.txt', 'tools/build_menu.py', 'payments/worker/wrangler.toml']) {
    const t = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/anilmakhija/i.test(t), f + ' still references the old URL');
  }
  const idx = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(idx.includes(`<link rel="canonical" href="${OFFICIAL}">`));
  assert.ok(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8').includes(`<loc>${OFFICIAL}</loc>`));
  assert.ok(fs.readFileSync(path.join(root, 'robots.txt'), 'utf8').includes(`Sitemap: ${OFFICIAL}sitemap.xml`));
  assert.ok(!/http:\/\/(?!localhost)/.test(idx.replace(/xmlns="http:\/\/www\.w3\.org[^"]*"/g, '')), 'no non-HTTPS absolute URLs');
  assert.ok(!fs.existsSync(path.join(root, 'CNAME')));
});
test('build fails when a product image file is missing and not marked pending', () => {
  const { execFileSync } = require('node:child_process'), os = require('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-'));
  for (const n of ['index.html', 'css', 'js', 'assets', 'data', 'tools']) fs.cpSync(path.join(root, n), path.join(tmp, n), { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(tmp, 'data/menu.json'), 'utf8'));
  fs.rmSync(path.join(tmp, m.categories[0].items[0].image));   // delete a photo that is marked illustrative
  assert.throws(() => execFileSync('python3', [path.join(tmp, 'tools/build_menu.py'), '--root', tmp], { stdio: 'pipe' }), /missing|status 1|Command failed/);
});

/* ---- deployment hygiene: what can reach the public GitHub Pages site ---- */
test('exactly one workflow deploys Pages, and none uploads the repository root', () => {
  const dir = path.join(root, '.github/workflows');
  const files = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
  const deployers = files.filter((f) => /deploy-pages/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.deepEqual(deployers, ['jekyll-gh-pages.yml']);
  for (const f of files) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/upload-pages-artifact[\s\S]{0,200}path:\s*['"]?\.['"]?\s*$/m.test(t), f + ' uploads the repo root');
  }
  const tests = fs.readFileSync(path.join(dir, 'tests.yml'), 'utf8');
  assert.ok(!/deploy-pages|upload-pages-artifact/.test(tests));
});
test('_config.yml keeps server code, tests, tooling, dependencies and internal docs out of the published site', () => {
  const cfg = fs.readFileSync(path.join(root, '_config.yml'), 'utf8');
  for (const x of ['payments', 'tests', 'tools', 'data', 'docs', 'node_modules', 'photos-source', 'package.json', 'package-lock.json', 'playwright.config.js', 'DEPLOY-CHECKLIST.md', 'TRACKING-SETUP.md', 'set-domain.py', '.github']) assert.match(cfg, new RegExp('^\\s*-\\s*' + x.replace(/\./g, '\\.') + '\\s*$', 'm'), x + ' not excluded');
});
test('.gitignore blocks dependencies and secrets; nothing secret or generated is in the repo tree', () => {
  const gi = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  for (const x of ['node_modules/', '.env', '.dev.vars', '.wrangler/', 'test-results/']) assert.ok(gi.split('\n').includes(x), x);
  const skip = new Set(['node_modules', '.git', '.tmp', 'test-results', 'playwright-report', 'photos-inbox']);
  const bad = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (skip.has(e.name)) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      const rel = path.relative(root, p);
      if (/(^|\/)\.env(\..*)?$/.test(rel) && !/example$/.test(rel)) bad.push(rel);
      if (/\.dev\.vars$/.test(rel)) bad.push(rel);
      if (/\.(js|mjs|html|json|toml|md|yml|py|css)$/.test(rel) && !rel.startsWith('tests/') && !rel.startsWith('docs/') && !rel.includes('/test/')) {
        const t = fs.readFileSync(p, 'utf8');
        if (/rzp_(live|test)_[A-Za-z0-9]{8,}/.test(t) || /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t) || /whsec_[A-Za-z0-9]{10,}/.test(t)) bad.push(rel + ' (secret-like value)');
      }
    }
  })(root);
  assert.deepEqual(bad, []);
});
test('manifest is valid, uses brand colours and the confirmed tagline, and its icons exist', () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, 'site.webmanifest'), 'utf8'));
  assert.equal(m.theme_color, '#F6E9D5');
  assert.match(m.description, /Har bite mein ghar ka pyaar/);
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(root, i.src)), i.src);
  assert.ok(fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('<link rel="manifest" href="site.webmanifest">'));
});
test('the payment backend is not enabled for the public site', () => {
  const cfg = fs.readFileSync(path.join(root, 'js/config.js'), 'utf8');
  assert.match(cfg, /paymentApi:\s*''/);
});
