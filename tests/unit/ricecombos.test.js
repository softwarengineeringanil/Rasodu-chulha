// Rice Combos: the nine dishes from the owner's Rice Combo artwork, exactly as listed, driven by data/menu.json.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const menu = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/menu.json'), 'utf8'));
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
// Typed independently from the owner's artwork / brief (rupees), not read from the site.
const COMBOS = [
  ['Rajma Chawal', 199], ['Jeera Rice Dal Fry', 199], ['Punjabi Chole Rice', 199], ['Pakoda Kadi Rice', 199], ['Sindhi Kadi Rice', 199],
  ['Veg Khichadi', 199], ['Matar Paneer with Rice', 239], ['Methi Matar Mushroom Rice Combo', 199], ['Dal Makhani with Jeera Rice', 199]
];
const cat = menu.categories.find((c) => c.id === 'rice-combos');

test('Rice Combos category exists with exactly the nine dishes, in poster order', () => {
  assert.ok(cat); assert.equal(cat.title, 'Rice Combos'); assert.equal(cat.anchor, 'cat-rice-combos');
  assert.deepEqual(cat.items.map((i) => i.name), COMBOS.map((c) => c[0]));
});
test('every combo has the owner price, confirmed, cart-orderable, with all required fields', () => {
  for (const [name, rupees] of COMBOS) {
    const i = cat.items.find((x) => x.name === name);
    assert.equal(i.price, rupees * 100, name); assert.equal(i.priceStatus, 'confirmed', name); assert.equal(i.order, 'cart', name);
    for (const k of ['id', 'name', 'desc', 'category', 'alt', 'image', 'availability']) assert.ok(i[k], `${name}.${k}`);
    assert.equal(i.category, 'rice-combos');
  }
});
test('ids are unique across the whole catalogue and names never collide with existing dishes', () => {
  const all = [].concat(...menu.categories.map((c) => c.items.concat(c.addons || []))).concat(menu.signature);
  assert.equal(new Set(all.map((x) => x.id)).size, all.length);
  assert.equal(new Set(all.map((x) => x.name)).size, all.length);
});
test('no combo borrows the poster as a dish photo: individual photos stay pending until real ones exist', () => {
  for (const i of cat.items) { assert.equal(i.photo, 'pending', i.id); assert.ok(!fs.existsSync(path.join(ROOT, i.image)), i.id + ' unexpectedly has an image file'); }
});
test('the poster is a banner only: files exist, 1:1, small variant present, honest caption, alt text', () => {
  const b = cat.banner;
  for (const f of [b.image, b.image_small]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.equal(b.width, b.height); assert.ok(b.alt.length > 20);
  assert.ok(fs.statSync(path.join(ROOT, b.image)).size < 400 * 1024, 'poster under 400 KB');
  assert.ok(fs.statSync(path.join(ROOT, b.image_small)).size < 150 * 1024, 'small poster under 150 KB');
  assert.match(html, /<figure class="combo-poster"[\s\S]*?loading="lazy"[\s\S]*?<figcaption>Menu artwork\. Food images are illustrative\./);
  assert.ok(fs.existsSync(path.join(ROOT, 'photos-source/rice-combos-poster-original.png')), 'original artwork preserved');
});
test('rendered HTML: nine cards with accessible text prices, chip link, and the existing methi sabzi is untouched', () => {
  const sect = /id="cat-rice-combos"[\s\S]*?(?=<div class="menu-cat menu-cat--store" id="cat-store-99")/.exec(html)[0];
  for (const [name, rupees] of COMBOS) {
    assert.ok(sect.includes(`data-name="${name}"`), name);
    assert.match(sect, new RegExp(`data-name="${name}" data-price="${rupees}"`));
  }
  assert.equal((sect.match(/<article class="item/g) || []).length, 9);
  assert.match(html, /<a href="#cat-rice-combos">Rice Combos<\/a>/);
  assert.match(html, /data-id="methi-matar-mushroom" data-name="Methi Matar Mushroom" data-price="199"/);
  assert.match(html, /data-id="matar-paneer-gharwala" data-name="Matar Paneer Gharwala" data-price="219"/);
});
test('descriptions do not invent claims (no portion sizes, dietary or preparation promises)', () => {
  for (const i of cat.items) assert.ok(!/\d+\s?(g|gm|ml|kg)\b|vegan|jain|gluten|healthy|fresh|organic|calorie|min(ute)?s?\b|guarantee/i.test(i.desc), i.id + ': ' + i.desc);
});
