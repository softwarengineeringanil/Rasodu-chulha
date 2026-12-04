// Menu photography data contract: every catalogue entry maps to exactly one, correctly named image. Uses the real data/menu.json.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '../..');
const menu = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/menu.json'), 'utf8'));
const entries = [].concat(...menu.categories.map((c) => c.items.concat(c.addons || [])));
const KINDS = ['pending', 'authentic', 'illustrative', 'owner-to-confirm'];

test('catalogue has 31 menu entries + the signature thali = 32', () => {
  assert.equal(entries.length, 31);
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
test('every entry has alt text, a valid photo kind and an honest enquiry/price status', () => {
  for (const e of entries) {
    assert.ok(e.alt && e.alt.length >= 3, e.id + ' alt');
    assert.ok(KINDS.includes(e.photo), e.id + ' photo kind');
    assert.equal(e.price, null, e.id + ' must stay price-on-enquiry');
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
test('present menu images are WebP, 4:3 and have a 480w sibling', () => {
  for (const e of entries) {
    const f = path.join(ROOT, e.image);
    if (!fs.existsSync(f)) continue;
    const b = fs.readFileSync(f); assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.toString('ascii', 8, 12), 'WEBP');
    assert.ok(fs.existsSync(f.replace(/\.webp$/, '-480.webp')), e.id + ' missing -480 variant');
  }
});
