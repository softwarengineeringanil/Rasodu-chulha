'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../js/core.js');
const { CATALOGUE } = require('../fixtures/products.js');

test('add item', () => assert.deepEqual(core.addItem([], 'royal-thali', 1, CATALOGUE), [{ id: 'royal-thali', qty: 1 }]));
test('add the same item again merges the quantity', () => {
  let c = core.addItem([], 'royal-thali', 1, CATALOGUE);
  c = core.addItem(c, 'royal-thali', 2, CATALOGUE);
  assert.deepEqual(c, [{ id: 'royal-thali', qty: 3 }]);
});
test('quantity is capped at the maximum (20)', () => {
  let c = core.addItem([], 'royal-thali', 19, CATALOGUE, 20);
  c = core.addItem(c, 'royal-thali', 5, CATALOGUE, 20);
  assert.equal(c[0].qty, 20);
});
test('adding an unknown product is ignored', () => assert.deepEqual(core.addItem([], 'ghost', 1, CATALOGUE), []));
test('remove item', () => assert.deepEqual(core.removeItem([{ id: 'royal-thali', qty: 2 }], 'royal-thali'), []));
test('increase and decrease quantity', () => {
  let c = [{ id: 'royal-thali', qty: 2 }];
  c = core.setQty(c, 'royal-thali', 3);
  assert.equal(c[0].qty, 3);
  c = core.setQty(c, 'royal-thali', 2);
  assert.equal(c[0].qty, 2);
});
test('quantity can never go below 1', () => {
  assert.equal(core.setQty([{ id: 'royal-thali', qty: 1 }], 'royal-thali', 0)[0].qty, 1);
  assert.equal(core.setQty([{ id: 'royal-thali', qty: 1 }], 'royal-thali', -4)[0].qty, 1);
  assert.equal(core.setQty([{ id: 'royal-thali', qty: 1 }], 'royal-thali', 'abc')[0].qty, 1);
});
test('cart helpers do not mutate their input', () => {
  const c = Object.freeze([Object.freeze({ id: 'royal-thali', qty: 1 })]);
  core.addItem(c, 'royal-thali', 1, CATALOGUE); core.setQty(c, 'royal-thali', 5); core.removeItem(c, 'royal-thali');
  assert.equal(c[0].qty, 1);
});
test('empty cart prices to zero and is not a valid order', () => {
  const r = core.priceOrder([], 'cod', CATALOGUE);
  assert.equal(r.totalPaise, 0); assert.equal(r.codPaise, 0); assert.equal(r.ok, false);
});
test('persistence round-trip (restoration after refresh)', () => {
  const stored = JSON.stringify({ items: [{ id: 'royal-thali', qty: 2 }], payment: 'cod' });
  assert.deepEqual(core.parseStoredCart(stored, CATALOGUE, 20), { items: [{ id: 'royal-thali', qty: 2 }], payment: 'cod' });
});
test('invalid stored cart data is discarded safely', () => {
  const bad = ['', '{', 'null', '[]', '"x"', '123', '{"items":"x"}', '{"items":[null,1,"a"]}',
    '{"items":[{"id":"ghost","qty":1}]}', '{"items":[{"id":"royal-thali","qty":0}]}', '{"items":[{"id":"royal-thali","qty":99}]}',
    '{"items":[{"id":"royal-thali","qty":"2"}]}', '{"items":[{"id":"__proto__","qty":1}]}', '{"payment":"bitcoin","items":[]}'];
  for (const text of bad) {
    const r = core.parseStoredCart(text, CATALOGUE, 20);
    assert.deepEqual(r.items, [], text);
    assert.equal(r.payment, 'online', text);
  }
  assert.deepEqual(core.parseStoredCart(null, CATALOGUE, 20), { items: [], payment: 'online' });
});
test('stored duplicates collapse to one line', () => {
  const r = core.parseStoredCart(JSON.stringify({ items: [{ id: 'royal-thali', qty: 1 }, { id: 'royal-thali', qty: 5 }] }), CATALOGUE, 20);
  assert.equal(r.items.length, 1);
});
