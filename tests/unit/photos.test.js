// Menu photography data contract: every catalogue entry maps to exactly one, correctly named image. Uses the real data/menu.json.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const menu = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/menu.json'), 'utf8'));
const entries = [].concat(...menu.categories.map((c) => c.items.concat(c.addons || [])));
const COMBO_IDS = ['rice-combos', 'store-99'].flatMap((id) => menu.categories.find((c) => c.id === id).items.map((e) => e.id));
const KINDS = ['pending', 'authentic', 'illustrative', 'owner-to-confirm'];

test('catalogue has 46 menu entries (31 original + 9 rice combos + 6 ₹99 Store) + the signature thali = 47', () => {
  assert.equal(entries.length, 46);
  assert.equal(menu.signature.id, 'royal-thali');
});
test('every entry has an image path of the form assets/images/menu/<id>.webp', () => {
  for (const e of entries) assert.equal(e.image, `assets/images/menu/${e.id}.webp`, e.id);
});
test('no two entries (including the thali) share an image', () => {
  const all = entries.map((e) => e.image).concat(menu.signature.image);
  assert.equal(new Set(all).size, all.length);
});
test('ids are unique and kebab-case', () => {
  const ids = entries.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});
test('every entry has alt text, a valid photo kind and a confirmed price', () => {
  for (const e of entries) {
    assert.ok(e.alt && e.alt.length >= 3, e.id + ' alt');
    assert.ok(KINDS.includes(e.photo), e.id + ' photo kind');
    assert.ok(Number.isInteger(e.price) && e.price > 0 && e.price % 100 === 0, e.id + ' must carry a confirmed price (paise)');
  }
});
test('photo kind matches reality: authentic/illustrative need a file; pending must not claim one', () => {
  for (const e of entries) {
    const exists = fs.existsSync(path.join(ROOT, e.image));
    if (['authentic', 'illustrative'].includes(e.photo)) assert.ok(exists, e.id + ' marked ' + e.photo + ' but file missing');
    if (e.photo === 'pending') assert.ok(!exists, e.id + ' has a file but is still marked pending');
  }
});
test('signature thali image exists and is the one used by the cart product', () => {
  assert.ok(fs.existsSync(path.join(ROOT, menu.signature.image)));
  assert.equal(menu.signature.price, 19900);
});
test('present menu images are WebP, 768x960 (4:5) and have a 480x600 sibling', () => {
  for (const e of entries) {
    const f = path.join(ROOT, e.image);
    if (!fs.existsSync(f)) continue;
    const b = fs.readFileSync(f); assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.toString('ascii', 8, 12), 'WEBP');
    assert.ok(fs.existsSync(f.replace(/\.webp$/, '-480.webp')), e.id + ' missing -480 variant');
    assert.equal(b.readUInt16LE(26) & 0x3fff, 768, e.id + ' width'); assert.equal(b.readUInt16LE(28) & 0x3fff, 960, e.id + ' height');
  }
});

test('verified supplied-image mapping: shifted files are documented and only Methi Matar Mushroom lacks a photo', () => {
  const csv = fs.readFileSync(path.join(ROOT, 'photos-source/image-map-verified.csv'), 'utf8');
  assert.match(csv, /24-extra-onion\.jpg,Extra Onion,methi-thepla,SHIFTED/);
  assert.match(csv, /32-methi-matar-mushroom\.jpg,Methi Matar Mushroom,matar-mushroom-masala,SHIFTED/);
  const missing = entries.filter((e) => !fs.existsSync(path.join(ROOT, e.image))).map((e) => e.id);
  assert.deepEqual(missing.filter((id) => !COMBO_IDS.includes(id)), ['methi-matar-mushroom']);
  for (const id of COMBO_IDS) assert.ok(missing.includes(id), id + ' has no individual photo and must stay pending (the poster is not cropped into dish photos)');
  assert.equal(menu.signature.photo, 'illustrative');
});
test('supplied images are all AI-generated: every present photo is marked illustrative, none authentic', () => {
  for (const e of entries) if (fs.existsSync(path.join(ROOT, e.image))) assert.equal(e.photo, 'illustrative', e.id);
});
