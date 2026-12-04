'use strict';
/* One source of truth: the website's cart products, the Worker catalogue and the unit-test fixtures must agree. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CATALOGUE, ALL_NAMES, OBSOLETE } = require('../fixtures/products.js');
const root = path.join(__dirname, '../..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

test('index.html cart products == test fixture catalogue (ids, names, ₹ prices)', () => {
  const found = [...html.matchAll(/<article[^>]*data-product[^>]*>/g)].map((m) => ({ id: /data-id="([^"]+)"/.exec(m[0])[1], name: /data-name="([^"]+)"/.exec(m[0])[1], paise: parseInt(/data-price="(\d+)"/.exec(m[0])[1], 10) * 100 }));
  assert.deepEqual(found.map((f) => f.id), Object.keys(CATALOGUE));
  for (const f of found) { assert.equal(f.name, CATALOGUE[f.id].name); assert.equal(f.paise, CATALOGUE[f.id].pricePaise); }
});
test('Worker catalogue == fixture catalogue', async () => {
  const { CATALOG: W } = await import('../../payments/worker/src/catalog.js');
  assert.deepEqual(Object.fromEntries(Object.entries(W).map(([k, v]) => [k, { name: v.name, pricePaise: v.pricePaise }])), CATALOGUE);
});
test('data/menu.json lists the 32-entry catalogue (29 dishes + 3 add-ons) with no prices for enquiry items', () => {
  const menu = JSON.parse(fs.readFileSync(path.join(root, 'data/menu.json'), 'utf8'));
  const text = JSON.stringify(menu);
  const missing = ALL_NAMES.filter((n) => n !== 'Dal Baati Royal Thali' && !text.includes(n));
  assert.deepEqual(missing, []);
  const cats = JSON.stringify(menu.categories);   // the signature thali (19900 paise) is the only priced entry and lives outside categories
  assert.ok(!/"price"\s*:\s*[1-9]/.test(cats), 'menu.json must not carry prices for enquiry-only dishes');
  assert.equal(menu.signature.price, 19900);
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
  assert.ok(html.includes('<link rel="canonical" href="https://anilmakhija.github.io/Rasodu-chulha/">'));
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
