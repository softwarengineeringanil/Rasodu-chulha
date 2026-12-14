'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../js/core.js');
const { CATALOGUE, WITH_UNPRICED, PRICING_TABLE, EXPECTED_PRICES, idOf, FORBIDDEN_PROMO_PRICES } = require('../fixtures/products.js');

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
  assert.equal(core.priceOrder([{ id: 'trial-roti-meal', qty: 1 }], 'online', WITH_UNPRICED).ok, false);   // the one-day trial has no confirmed price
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

/* ---- every catalogue product, against the owner's regular-price list ---- */
test('all 47 products: online total = regular price x qty, COD = + one flat 30 (qty 1, 2, 3)', () => {
  assert.equal(Object.keys(EXPECTED_PRICES).length, 47);
  for (const [name, rupees] of Object.entries(EXPECTED_PRICES)) {
    for (const qty of [1, 2, 3]) {
      const on = core.priceOrder([{ id: idOf(name), qty }], 'online', CATALOGUE), cod = core.priceOrder([{ id: idOf(name), qty }], 'cod', CATALOGUE);
      assert.equal(on.totalPaise, rupees * 100 * qty, `${name} x${qty} online`);
      assert.equal(cod.totalPaise, rupees * 100 * qty + 3000, `${name} x${qty} COD`);
      assert.equal(cod.codPaise, 3000, `${name} COD charge is flat`);
    }
  }
});
test('red promotional prices are never used as regular prices', () => {
  for (const [name, bad] of Object.entries(FORBIDDEN_PROMO_PRICES)) for (const b of bad) assert.notEqual(EXPECTED_PRICES[name], b, name);
  assert.equal(EXPECTED_PRICES['Classic Masala Maggi'], 80); assert.equal(EXPECTED_PRICES['Veggie Masala Maggi'], 109); assert.equal(EXPECTED_PRICES['Korean Fire Maggi'], 119);
});
test('a mixed cart of different dishes sums correctly; COD is added once for the whole order', () => {
  const lines = [{ id: 'royal-thali', qty: 2 }, { id: 'classic-masala-maggi', qty: 1 }, { id: 'cheese', qty: 3 }, { id: 'paneer-do-pyaza', qty: 1 }];
  const sub = (2 * 199 + 80 + 3 * 20 + 219) * 100;
  const on = core.priceOrder(lines, 'online', CATALOGUE), cod = core.priceOrder(lines, 'cod', CATALOGUE);
  assert.equal(on.subtotalPaise, sub); assert.equal(on.totalPaise, sub);
  assert.equal(cod.subtotalPaise, sub); assert.equal(cod.totalPaise, sub + 3000); assert.equal(cod.count, 7);
});
test('the whole catalogue in one order (47 lines): COD still 30 once', () => {
  const lines = Object.keys(CATALOGUE).map((id) => ({ id, qty: 1 }));
  const sum = Object.values(EXPECTED_PRICES).reduce((a, b) => a + b, 0) * 100;
  assert.equal(core.priceOrder(lines, 'online', CATALOGUE).totalPaise, sum);
  assert.equal(core.priceOrder(lines, 'cod', CATALOGUE).totalPaise, sum + 3000);
});

test('owner example: Dal Baati Royal Thali x2 + Corn Pakoda x1 = ₹497, COD adds ₹30 once = ₹527', () => {
  const lines = [{ id: 'royal-thali', qty: 2 }, { id: 'corn-pakoda', qty: 1 }];
  const on = core.priceOrder(lines, 'online', CATALOGUE), cod = core.priceOrder(lines, 'cod', CATALOGUE);
  assert.equal(on.subtotalPaise, 49700); assert.equal(on.totalPaise, 49700);
  assert.equal(cod.subtotalPaise, 49700); assert.equal(cod.codPaise, 3000); assert.equal(cod.totalPaise, 52700);
});
