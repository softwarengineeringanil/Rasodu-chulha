'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../js/core.js');
const { CATALOGUE, WITH_UNPRICED, PRICING_TABLE } = require('../fixtures/products.js');

test('mandatory pricing table: 1/2/3 thalis, online and COD', () => {
  for (const [qty, payment, expected] of PRICING_TABLE) {
    const r = core.priceOrder([{ id: 'royal-thali', qty }], payment, CATALOGUE);
    assert.equal(r.ok, true);
    assert.equal(r.totalPaise, expected, `${qty} thali(s) ${payment}`);
  }
});
test('online price: ₹199 each, no COD fee', () => {
  const r = core.priceOrder([{ id: 'royal-thali', qty: 1 }], 'online', CATALOGUE);
  assert.deepEqual([r.subtotalPaise, r.codPaise, r.totalPaise], [19900, 0, 19900]);
});
test('COD fee is ₹30 added ONCE per order, not per quantity or per line', () => {
  const cat = { a: { name: 'A', pricePaise: 10000 }, b: { name: 'B', pricePaise: 5000 } };
  const r = core.priceOrder([{ id: 'a', qty: 5 }, { id: 'b', qty: 4 }], 'cod', cat);
  assert.equal(r.codPaise, 3000);
  assert.equal(r.totalPaise, 5 * 10000 + 4 * 5000 + 3000);
});
test('quantity multiplication and multi-product subtotal', () => {
  const cat = { a: { name: 'A', pricePaise: 12345 }, b: { name: 'B', pricePaise: 999 } };
  const r = core.priceOrder([{ id: 'a', qty: 3 }, { id: 'b', qty: 7 }], 'online', cat);
  assert.equal(r.subtotalPaise, 3 * 12345 + 7 * 999);
  assert.equal(r.count, 10);
});
test('all amounts are integers (no floating-point currency errors)', () => {
  const cat = { x: { name: 'X', pricePaise: 3333 } };
  for (let q = 1; q <= 20; q++) for (const pay of ['online', 'cod']) {
    const r = core.priceOrder([{ id: 'x', qty: q }], pay, cat);
    for (const v of [r.subtotalPaise, r.codPaise, r.totalPaise]) assert.ok(Number.isInteger(v));
    assert.equal(r.totalPaise, 3333 * q + (pay === 'cod' ? 3000 : 0));
  }
});
test('zero, negative, fractional, string and oversize quantities are rejected', () => {
  for (const qty of [0, -1, -100, 1.5, '2', null, undefined, NaN, Infinity, 21, 1e9]) {
    const r = core.priceOrder([{ id: 'royal-thali', qty }], 'online', CATALOGUE);
    assert.equal(r.ok, false, String(qty));
    assert.ok(r.errors.includes('item_qty'), String(qty));
    assert.equal(r.totalPaise, 0);
  }
});
test('invalid / inherited product ids are rejected', () => {
  for (const id of ['nope', '', '__proto__', 'constructor', 'toString', 'hasOwnProperty', null, 7, {}]) {
    const r = core.priceOrder([{ id, qty: 1 }], 'online', CATALOGUE);
    assert.equal(r.ok, false, String(id));
    assert.ok(r.errors.includes('item_unknown'));
  }
});
test('products with an unknown / unconfirmed price are never payable', () => {
  for (const pricePaise of [null, undefined, 0, -5, 19.5, '199']) {
    const cat = { m: { name: 'M', pricePaise } };
    const r = core.priceOrder([{ id: 'm', qty: 1 }], 'online', cat);
    assert.equal(r.ok, false, String(pricePaise));
    assert.ok(r.errors.includes('item_price'));
  }
  assert.equal(core.priceOrder([{ id: 'classic-masala-maggi', qty: 1 }], 'online', WITH_UNPRICED).ok, false);
});
test('empty order and unknown payment method are rejected', () => {
  assert.ok(core.priceOrder([], 'online', CATALOGUE).errors.includes('items'));
  assert.ok(core.priceOrder(null, 'online', CATALOGUE).errors.includes('items'));
  for (const pay of [undefined, '', 'upi', 'card', 'ONLINE']) assert.ok(core.priceOrder([{ id: 'royal-thali', qty: 1 }], pay, CATALOGUE).errors.includes('payment'), String(pay));
});
test('currency formatting', () => {
  assert.equal(core.formatRupees(19900), '₹199');
  assert.equal(core.formatRupees(42800), '₹428');
});
