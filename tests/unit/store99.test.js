// ₹99 Store (six items at ₹99) and the monthly plan prices, driven by data/menu.json. Expected values typed independently from the owner's brief.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const menu = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/menu.json'), 'utf8'));
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const STORE = ['Chatpata Kanda Batata Poha', 'Veg Rava Appe (Veg Rava Bites)', 'Veg Masala Vermicelli', 'Gulab Jamun (4 pcs)', 'Plain Bread Pakoda (4 pcs)', 'Corn Pakoda'];
const cat = menu.categories.find((c) => c.id === 'store-99');
const everyName = [].concat(...menu.categories.map((c) => c.items.concat(c.addons || []))).concat(menu.signature).map((x) => x.name);

test('₹99 Store exists with exactly the six items, each ₹99, confirmed and cart-orderable', () => {
  assert.equal(cat.title, '₹99 Store'); assert.equal(cat.anchor, 'cat-store-99');
  assert.deepEqual(cat.items.map((i) => i.name), STORE);
  for (const i of cat.items) { assert.equal(i.price, 9900, i.name); assert.equal(i.priceStatus, 'confirmed'); assert.equal(i.order, 'cart'); assert.equal(i.category, 'store-99'); assert.ok(i.desc && i.alt && i.id, i.name); }
});
test('each store item appears exactly once in the whole catalogue (Rava Bites/Appe is ONE product)', () => {
  for (const n of STORE) assert.equal(everyName.filter((x) => x === n).length, 1, n);
  assert.equal(everyName.filter((x) => /rava/i.test(x)).length, 1);
  assert.equal(new Set(cat.items.map((i) => i.id)).size, 6);
});
test('quantities are preserved in the names and no extra variants/portion sizes are invented', () => {
  assert.ok(STORE.includes('Gulab Jamun (4 pcs)') && STORE.includes('Plain Bread Pakoda (4 pcs)'));
  for (const i of cat.items) assert.ok(!/\b(half|full|regular|large|small|mini|jumbo)\b/i.test(i.name + ' ' + i.desc), i.name);
});
test('descriptions make no unsupported claims and the section copy avoids discount-marketplace language and platform names', () => {
  for (const i of cat.items) assert.ok(!/healthy|fresh|organic|calorie|vegan|jain|gluten|guarantee|best|crispy|hot\b|\d+\s?(g|gm|ml)\b/i.test(i.desc), i.name + ': ' + i.desc);
  assert.ok(!/swiggy|zomato|deal|offer|sale|discount|cheap|off\b/i.test(cat.title + ' ' + cat.sub));
});
test('no individual photos exist yet: items stay pending, none borrows another dish image', () => {
  for (const i of cat.items) { assert.equal(i.photo, 'pending', i.id); assert.ok(!fs.existsSync(path.join(ROOT, i.image)), i.id); }
});
test('rendered HTML: six store cards at ₹99, chip link, store styling hook, and nothing struck through', () => {
  const sect = /id="cat-store-99"[\s\S]*?(?=<div class="menu-cat" id="cat-addons")/.exec(html)[0];
  assert.match(html, /class="menu-cat menu-cat--store" id="cat-store-99"/);
  assert.equal((sect.match(/<article class="item/g) || []).length, 6);
  for (const n of STORE) assert.match(sect, new RegExp('data-name="' + n.replace(/[()]/g, '\\$&') + '" data-price="99"'));
  assert.match(html, /<a href="#cat-store-99">₹99 Store<\/a>/);
  assert.ok(!/<(s|del|strike)\b/i.test(sect));
});

/* ---- monthly plans ---- */
test('menu.json plans carry the new approved prices', () => {
  assert.deepEqual(menu.plans.map((p) => [p.name, p.price]), [['Daily Roti Meal', 377000], ['Complete Thali', 455000]]);
});
test('every place a plan price is shown uses the new price; the old prices are gone from the whole page', () => {
  assert.ok(html.includes('<b>₹3,770</b>') && html.includes('<b>₹4,550</b>'));
  assert.ok(html.includes('Daily Roti Meal (₹3,770/month)') && html.includes('Complete Thali (₹4,550/month)'));
  assert.ok(html.includes('Daily Roti Meal at &#8377;3,770') && html.includes('Complete Thali at &#8377;4,550'));
  assert.match(html, /"name": "Daily Roti Meal \(per month\)"[\s\S]*?"price": "3770"/);
  assert.match(html, /"name": "Complete Thali \(per month\)"[\s\S]*?"price": "4550"/);
  assert.ok(!/3,?700|4,?800/.test(html), 'old plan price survives in index.html');
  for (const f of ['README.md', 'AUDIT-REPORT.md', 'docs/DEPLOYMENT.md', 'js/app.js', 'js/core.js', 'data/menu.json']) assert.ok(!/₹ ?3,?700|₹ ?4,?800|"price": ?(370000|480000)/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), f);
});
test('Complete Thali is the approved name: one plan, old name gone from the plan, inclusions unchanged', () => {
  assert.equal((html.match(/<h3>Complete Thali<\/h3>/g) || []).length, 1);
  assert.ok(!/Complete Ghar Ka Khana/.test(html), 'old plan name must not remain');
  assert.match(html, /Complete Thali \(per month\)[\s\S]*?2 roti, rice, dal, sabzi and salad or curd\./);
  assert.match(html, /Daily Roti Meal \(per month\)[\s\S]*?3 roti, sabzi and salad or curd\./);
  assert.deepEqual(menu.trials.map((t) => t.name), ['Roti Meal — One Day Trial', 'Complete Thali — One Day Trial']);
  assert.ok(html.includes('Complete%20Thali') && !html.includes('Ghar%20Ka%20Khana%20%E2%80%94'), 'enquiry links use the new name');
});
test('plans are enquiry-only: they are not in the cart catalogue or the payment Worker catalogue', async () => {
  const { CATALOG } = await import('../../payments/worker/src/catalog.js');
  for (const id of ['daily-roti-meal', 'complete-thali']) assert.ok(!(id in CATALOG), id);
  assert.ok(!/data-product[^>]*data-id="(daily-roti-meal|complete-thali)"/.test(html));
});
test('the build fails if a plan price in index.html is not from menu.json', () => {
  const { execFileSync } = require('node:child_process');
  const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rc-'));
  for (const f of ['index.html', 'data', 'tools', 'assets', 'payments']) fs.cpSync(path.join(ROOT, f), path.join(tmp, f), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'index.html'), html.replace('<b>₹3,770</b>', '<b>₹3,770</b></p><p>Was ₹3,700</p><p hidden><b>x</b>'));
  assert.throws(() => execFileSync('python3', ['tools/build_menu.py'], { cwd: tmp, stdio: 'pipe' }), /unexpected price/);
});
