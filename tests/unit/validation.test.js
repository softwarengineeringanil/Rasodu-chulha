'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../../js/core.js');
const { CATALOGUE, WITH_UNPRICED } = require('../fixtures/products.js');
const { customer } = require('../fixtures/orders.js');

test('a complete customer is valid; phone and name are normalised', () => {
  const r = core.validateCustomer(customer({ phone: '+91 98765-43210', name: '  Asha Rao ' }));
  assert.equal(r.ok, true); assert.equal(r.phone, '9876543210'); assert.equal(r.name, 'Asha Rao');
});
test('empty customer name', () => { for (const name of ['', ' ', 'A', undefined]) assert.ok(core.validateCustomer(customer({ name })).errors.name, String(name)); });
test('invalid phone numbers', () => {
  for (const phone of ['', '12345', '5876543210', '98765432101', 'abcdefghij', '0000000000', undefined]) assert.ok(core.validateCustomer(customer({ phone })).errors.phone, String(phone));
  for (const phone of ['9876543210', '09876543210', '919876543210', '+919876543210', '98765 43210']) assert.equal(core.validateCustomer(customer({ phone })).errors.phone, undefined, phone);
});
test('missing / too-short delivery address', () => { for (const address of ['', '   ', 'short']) assert.ok(core.validateCustomer(customer({ address })).errors.address, address); });
test('delivery area must be confirmed', () => { for (const v of [false, undefined, 'true', 1]) assert.ok(core.validateCustomer(customer({ areaConfirmed: v })).errors.area, String(v)); });
test('missing required payment selection', () => {
  const r = core.validateCheckout({ items: [{ id: 'royal-thali', qty: 1 }], payment: undefined, customer: customer() }, CATALOGUE);
  assert.equal(r.ok, false); assert.ok(r.pricing.errors.includes('payment'));
});
test('invalid product quantity fails checkout', () => {
  const r = core.validateCheckout({ items: [{ id: 'royal-thali', qty: -2 }], payment: 'online', customer: customer() }, CATALOGUE);
  assert.equal(r.ok, false); assert.ok(r.pricing.errors.includes('item_qty'));
});
test('enquiry-only product cannot enter checkout (not in catalogue, or no confirmed price)', () => {
  for (const cat of [CATALOGUE, WITH_UNPRICED]) {
    const r = core.validateCheckout({ items: [{ id: 'classic-masala-maggi', qty: 1 }], payment: 'online', customer: customer() }, cat);
    assert.equal(r.ok, false);
    assert.equal(r.pricing.totalPaise, 0);
  }
});
test('invalid order amount: a client-supplied amount is never used', () => {
  const r = core.validateCheckout({ items: [{ id: 'royal-thali', qty: 1, pricePaise: 1 }], amount: 1, payment: 'online', customer: customer() }, CATALOGUE);
  assert.equal(r.pricing.totalPaise, 19900);
});
test('multiple validation errors are reported together', () => {
  const r = core.validateCustomer({});
  assert.deepEqual(Object.keys(r.errors).sort(), ['address', 'area', 'name', 'phone']);
});
