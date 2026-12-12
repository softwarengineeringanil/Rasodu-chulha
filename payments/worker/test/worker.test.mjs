import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as H from './helpers.mjs';
import { createRequire } from 'node:module';
import { CATALOG } from '../src/catalog.js';
const { EXPECTED_PRICES, idOf } = createRequire(import.meta.url)('../../../tests/fixtures/products.js');

const { call, createOrder, makeEnv, goodBody, installRazorpayMock, rzpPayment, verifyBody, webhook, payId, stored, SECRETS, ORIGIN } = H;
const here = path.dirname(fileURLToPath(import.meta.url));

function setup() {
  const rz = installRazorpayMock();
  const env = makeEnv();
  const logs = [];
  const orig = console.log; console.log = (...a) => logs.push(a.join(' '));
  return { rz, env, logs, done: () => { console.log = orig; } };
}
async function newOrder(ctx, body) {
  const r = await createOrder(ctx.env, body);
  assert.equal(r.status, 201, r.text);
  return r.data;
}

/* ---------------------------- pricing & validation ---------------------------- */
test('pricing: 1 thali online = ₹199, 2 thalis online = ₹398 (server-calculated, no COD fee)', async () => {
  const c = setup();
  try {
    const one = await newOrder(c);
    assert.equal(one.amount, 19900);
    const two = await newOrder(c, goodBody({ items: [{ id: 'royal-thali', qty: 2 }] }));
    assert.equal(two.amount, 39800);
    assert.equal(c.rz.calls.filter((x) => x.path === '/v1/orders').map((x) => x.body.amount).join(), '19900,39800');
    assert.equal((await stored(c.env, two.orderRef)).codPaise, 0);
  } finally { c.done(); }
});

test('pricing: every one of the 32 products is priced on the server at its regular price (qty 2)', async () => {
  const c = setup();
  try {
    for (const [name, rupees] of Object.entries(EXPECTED_PRICES)) {
      const r = await createOrder(makeEnv(), goodBody({ items: [{ id: idOf(name), qty: 2 }] }));   // fresh env per request: avoids the per-IP rate limit
      assert.equal(r.status, 201, name); assert.equal(r.data.amount, rupees * 200, name);
    }
    const mixed = await newOrder(c, goodBody({ items: [{ id: 'royal-thali', qty: 1 }, { id: 'classic-masala-maggi', qty: 1 }, { id: 'cheese', qty: 2 }] }));
    assert.equal(mixed.amount, (199 + 80 + 40) * 100);
  } finally { c.done(); }
});

test('pricing: duplicate lines are merged, then priced on the server', async () => {
  const c = setup();
  try {
    const o = await newOrder(c, goodBody({ items: [{ id: 'royal-thali', qty: 1 }, { id: 'royal-thali', qty: 2 }] }));
    assert.equal(o.amount, 59700);
  } finally { c.done(); }
});

test('tampering: amount/price/discount/status/total sent by the browser are ignored', async () => {
  const c = setup();
  try {
    const body = goodBody({ amount: 100, price: 1, total: 1, discount: 99, status: 'paid', items: [{ id: 'royal-thali', qty: 1, price: 1, pricePaise: 1, amount: 1 }] });
    const o = await newOrder(c, body);
    assert.equal(o.amount, 19900);
    assert.equal((await stored(c.env, o.orderRef)).status, 'created');
  } finally { c.done(); }
});

test('validation: unknown / trial / plan / prototype-key products are rejected', async () => {
  const c = setup();
  try {
    for (const id of ['trial-roti-meal', 'double-meal-plan', 'classic-masala-maggi-promo', 'daily-roti-meal', '__proto__', 'constructor', 'toString']) {
      const r = await createOrder(c.env, goodBody({ items: [{ id, qty: 1 }] }));
      assert.equal(r.status, 400, id);
      assert.ok(r.data.fields.includes('item_unknown'));
    }
    assert.equal(c.rz.calls.length, 0, 'Razorpay must not be called for invalid orders');
    assert.deepEqual(Object.keys(CATALOG).sort(), Object.values(EXPECTED_PRICES).map((_, i) => idOf(Object.keys(EXPECTED_PRICES)[i])).sort(), 'exactly the 32 confirmed-price products are payable online');
  } finally { c.done(); }
});

test('validation: quantity, COD, phone, address, name, area, idempotency key', async () => {
  const c = setup();
  try {
    const bad = [
      [{ items: [{ id: 'royal-thali', qty: 0 }] }, 'item_qty'],
      [{ items: [{ id: 'royal-thali', qty: 21 }] }, 'item_qty'],
      [{ items: [{ id: 'royal-thali', qty: 1.5 }] }, 'item_qty'],
      [{ items: [{ id: 'royal-thali', qty: '2' }] }, 'item_qty'],
      [{ items: [] }, 'items'],
      [{ payment: 'cod' }, 'payment'],
      [{ idempotencyKey: 'short' }, 'idempotencyKey'],
      [{ customer: { ...goodBody().customer, phone: '12345' } }, 'phone'],
      [{ customer: { ...goodBody().customer, name: 'A' } }, 'name'],
      [{ customer: { ...goodBody().customer, address: 'short' } }, 'address'],
      [{ customer: { ...goodBody().customer, areaConfirmed: false } }, 'area'],
      [{ customer: { ...goodBody().customer, date: '2020-01-01' } }, 'date'],
      [{ customer: { ...goodBody().customer, meal: 'Brunch' } }, 'meal']
    ];
    for (const [over, field] of bad) {
      const r = await createOrder(makeEnv(), goodBody(over));   // fresh env: avoids the per-IP rate limit
      assert.equal(r.status, 400, field);
      assert.ok(r.data.fields.includes(field), field + ' → ' + JSON.stringify(r.data));
    }
    const env2 = makeEnv();
    const ok = await createOrder(env2, goodBody({ customer: { ...goodBody().customer, phone: '+91 98765-43210' } }));
    assert.equal(ok.status, 201);
    assert.equal((await stored(env2, ok.data.orderRef)).customer.phone, '9876543210');
  } finally { c.done(); }
});

test('validation: oversize / malformed JSON', async () => {
  const c = setup();
  try {
    assert.equal((await call(c.env, 'POST', '/api/orders', undefined, { raw: 'x'.repeat(9000) })).status, 413);
    assert.equal((await call(c.env, 'POST', '/api/orders', undefined, { raw: '{nope' })).status, 400);
  } finally { c.done(); }
});

/* ------------------------------ order creation ------------------------------ */
test('create: Razorpay order created with Basic auth; response exposes Key ID but never the secrets', async () => {
  const c = setup();
  try {
    const r = await createOrder(c.env);
    assert.equal(r.status, 201);
    const call0 = c.rz.calls[0];
    assert.equal(call0.auth, 'Basic ' + btoa(SECRETS.RAZORPAY_KEY_ID + ':' + SECRETS.RAZORPAY_KEY_SECRET));
    assert.equal(call0.body.currency, 'INR');
    assert.equal(r.data.keyId, SECRETS.RAZORPAY_KEY_ID);
    assert.match(r.data.orderRef, /^RC-[A-Z2-9]{8}$/);
    for (const s of Object.values(SECRETS).filter((v) => v !== SECRETS.RAZORPAY_KEY_ID)) assert.ok(!r.text.includes(s), 'secret leaked in response');
    assert.equal(call0.body.notes.order_ref, r.data.orderRef);
    assert.match(call0.body.notes.items, /Dal Baati Royal Thali x1/);
    assert.equal(r.data.status, 'created');
  } finally { c.done(); }
});

test('create: idempotency — double click / retry creates ONE Razorpay order; changed payload → 409', async () => {
  const c = setup();
  try {
    const body = goodBody();
    const [a, b] = await Promise.all([createOrder(c.env, body), (async () => { await new Promise((r) => setTimeout(r, 5)); return createOrder(c.env, body); })()]);
    assert.equal(a.status, 201);
    assert.equal(b.data.orderRef, a.data.orderRef);
    assert.equal(b.data.token, a.data.token);
    assert.equal(c.rz.calls.filter((x) => x.path === '/v1/orders').length, 1);
    const changed = await createOrder(c.env, { ...body, items: [{ id: 'royal-thali', qty: 3 }] });
    assert.equal(changed.status, 409);
  } finally { c.done(); }
});

test('create: Razorpay outage → 502, no order stored as payable', async () => {
  const c = setup();
  try {
    c.rz.down = true;
    const r = await createOrder(c.env);
    assert.equal(r.status, 502);
    assert.equal([...c.env.ORDERS.m.keys()].filter((k) => k.startsWith('order:')).length, 0);
  } finally { c.done(); }
});

/* ------------------------------ payment verify ------------------------------ */
test('verify: valid signature + captured payment (matching order/amount/currency) → paid', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o));
    const r = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1)));
    assert.equal(r.status, 200);
    assert.equal(r.data.status, 'paid');
    assert.equal(r.data.amount, 19900);
    assert.equal(r.data.paymentId, payId(1));
    assert.equal(r.data.summary.items[0].qty, 1);
    const rec = await stored(c.env, o.orderRef);
    assert.equal(rec.status, 'paid');
    assert.equal(rec.webhookVerified, false, 'webhook not yet received');
  } finally { c.done(); }
});

test('verify: INVALID signature → rejected, order not paid, Razorpay not asked', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o));
    const before = c.rz.calls.length;
    const r = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1), { razorpay_signature: 'a'.repeat(64) }));
    assert.equal(r.status, 400);
    assert.equal(r.data.error, 'invalid_signature');
    assert.equal(c.rz.calls.length, before);
    assert.equal((await stored(c.env, o.orderRef)).status, 'created');
    const forged = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1), { razorpay_signature: await H.signPayment(o.razorpayOrderId, payId(1), 'wrong-secret') }));
    assert.equal(forged.status, 400);
  } finally { c.done(); }
});

test('verify: wrong token, wrong order id, unknown order', async () => {
  const c = setup();
  try {
    const o = await newOrder(c); const o2 = await newOrder(c);
    c.rz.addPayment(rzpPayment(o));
    assert.equal((await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1), { token: o2.token }))).status, 403);
    assert.equal((await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1), { token: undefined }))).status, 403);
    const swapped = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1), { razorpay_order_id: o2.razorpayOrderId, razorpay_signature: await H.signPayment(o2.razorpayOrderId, payId(1)) }));
    assert.equal(swapped.status, 400);
    assert.equal((await stored(c.env, o.orderRef)).status, 'created');
  } finally { c.done(); }
});

test('verify: amount manipulated at Razorpay level (payment amount ≠ server amount) → NOT paid', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o, { amount: 100 }));
    const r = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1)));
    assert.equal(r.status, 400);
    const rec = await stored(c.env, o.orderRef);
    assert.notEqual(rec.status, 'paid');
    assert.equal(rec.anomaly, 'payment_mismatch');
  } finally { c.done(); }
});

test('verify: payment belonging to ANOTHER order cannot pay this one', async () => {
  const c = setup();
  try {
    const o = await newOrder(c); const other = await newOrder(c);
    c.rz.addPayment(rzpPayment(other));                       // real payment, but for `other`
    const r = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1)));   // signed for o's order id
    assert.equal(r.status, 400);
    assert.notEqual((await stored(c.env, o.orderRef)).status, 'paid');
  } finally { c.done(); }
});

test('verify: authorized payment is captured server-side, then paid', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o, { status: 'authorized' }));
    const r = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1)));
    assert.equal(r.data.status, 'paid');
    const cap = c.rz.calls.find((x) => x.path.endsWith('/capture'));
    assert.equal(cap.body.amount, 19900);
  } finally { c.done(); }
});

test('verify: Razorpay unreachable → pending (202), NEVER paid; later status check reconciles', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o));
    c.rz.down = true;
    const r = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1)));
    assert.equal(r.status, 202);
    assert.equal(r.data.status, 'pending');
    assert.equal(r.data.summary, undefined);
    c.rz.down = false;
    const s = await call(c.env, 'GET', `/api/orders/${o.orderRef}/status?token=${o.token}`);
    assert.equal(s.data.status, 'paid');
  } finally { c.done(); }
});

test('verify: failed payment → payment_failed, cart-safe (not paid); retry with a new payment succeeds', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o, { status: 'failed' }));
    const r = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1)));
    assert.equal(r.data.status, 'payment_failed');
    c.rz.addPayment(rzpPayment(o, { id: payId(2) }));
    const r2 = await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(2)));
    assert.equal(r2.data.status, 'paid');
    assert.equal(r2.data.paymentId, payId(2));
  } finally { c.done(); }
});

test('verify: repeating verify for a paid order is idempotent (browser refresh / double call)', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o));
    const vb = await verifyBody(o, payId(1));
    await call(c.env, 'POST', '/api/payments/verify', vb);
    const n = c.rz.calls.length;
    const again = await call(c.env, 'POST', '/api/payments/verify', vb);
    assert.equal(again.data.status, 'paid');
    assert.equal(c.rz.calls.length, n, 'no further Razorpay calls');
  } finally { c.done(); }
});

/* --------------------------------- webhooks --------------------------------- */
test('webhook: INVALID signature rejected (401), nothing changes', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    const bad = await webhook(c.env, 'payment.captured', rzpPayment(o), { signature: 'f'.repeat(64) });
    assert.equal(bad.status, 401);
    const wrongSecret = await webhook(c.env, 'payment.captured', rzpPayment(o), { secret: 'not-the-secret' });
    assert.equal(wrongSecret.status, 401);
    const none = await webhook(c.env, 'payment.captured', rzpPayment(o), { signature: '' });
    assert.equal(none.status, 401);
    assert.equal((await stored(c.env, o.orderRef)).status, 'created');
  } finally { c.done(); }
});

test('webhook: signature is computed over the RAW body (re-serialised body fails)', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    const pretty = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: rzpPayment(o) } } }, null, 2);
    const sig = await H.signPayment('', '').then(() => null).catch(() => null);
    const { hmacHex } = await import('../src/crypto.js');
    const goodSig = await hmacHex(SECRETS.RAZORPAY_WEBHOOK_SECRET, pretty);
    const ok = await call(c.env, 'POST', '/api/razorpay/webhook', undefined, { origin: null, raw: pretty, headers: { 'X-Razorpay-Signature': goodSig, 'X-Razorpay-Event-Id': 'e1' } });
    assert.equal(ok.status, 200);
    const tampered = await call(c.env, 'POST', '/api/razorpay/webhook', undefined, { origin: null, raw: pretty.replace('19900', '100'), headers: { 'X-Razorpay-Signature': goodSig, 'X-Razorpay-Event-Id': 'e2' } });
    assert.equal(tampered.status, 401);
  } finally { c.done(); }
});

test('webhook: payment.captured marks paid and sets webhookVerified; works even if the browser never called verify', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    const r = await webhook(c.env, 'payment.captured', rzpPayment(o));
    assert.equal(r.status, 200);
    const rec = await stored(c.env, o.orderRef);
    assert.equal(rec.status, 'paid'); assert.equal(rec.webhookVerified, true);
    assert.deepEqual(rec.confirmedBy, ['webhook']);
  } finally { c.done(); }
});

test('webhook: DUPLICATE delivery (same event id) is processed once', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    const first = await webhook(c.env, 'payment.captured', rzpPayment(o), { id: 'evt_dup' });
    const second = await webhook(c.env, 'payment.captured', rzpPayment(o), { id: 'evt_dup' });
    assert.equal(first.data.duplicate, undefined);
    assert.equal(second.data.duplicate, true);
    const again = await webhook(c.env, 'payment.captured', rzpPayment(o), { id: 'evt_other' });   // different event id, same payment
    assert.equal(again.status, 200);
    const rec = await stored(c.env, o.orderRef);
    assert.equal(rec.status, 'paid'); assert.equal(rec.duplicatePayments, undefined);
    assert.equal([...c.env.ORDERS.m.keys()].filter((k) => k.startsWith('order:')).length, 1, 'no duplicate order records');
  } finally { c.done(); }
});

test('webhook: DELAYED webhook after verify only adds webhook confirmation; paid order is not downgraded', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o));
    await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1)));
    assert.equal((await stored(c.env, o.orderRef)).webhookVerified, false);
    await webhook(c.env, 'payment.captured', rzpPayment(o));
    const rec = await stored(c.env, o.orderRef);
    assert.equal(rec.status, 'paid'); assert.equal(rec.webhookVerified, true);
    assert.deepEqual(rec.confirmedBy.sort(), ['verify', 'webhook']);
    await webhook(c.env, 'payment.failed', rzpPayment(o, { status: 'failed' }));        // stale failure arriving late
    assert.equal((await stored(c.env, o.orderRef)).status, 'paid');
  } finally { c.done(); }
});

test('webhook: payment.failed then a successful retry → paid', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    await webhook(c.env, 'payment.failed', rzpPayment(o, { status: 'failed', error_code: 'BAD_REQUEST_ERROR' }));
    assert.equal((await stored(c.env, o.orderRef)).status, 'payment_failed');
    await webhook(c.env, 'payment.captured', rzpPayment(o, { id: payId(2) }));
    assert.equal((await stored(c.env, o.orderRef)).status, 'paid');
  } finally { c.done(); }
});

test('webhook: order.paid handled; amount / currency / order mismatches are NOT marked paid', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    for (const bad of [{ amount: 100 }, { currency: 'USD' }]) {
      const r = await webhook(c.env, 'payment.captured', rzpPayment(o, bad));
      assert.equal(r.status, 200);
      const rec = await stored(c.env, o.orderRef);
      assert.notEqual(rec.status, 'paid'); assert.equal(rec.anomaly, 'webhook_payment_mismatch');
    }
    const r = await webhook(c.env, 'order.paid', rzpPayment(o), { order: { id: o.razorpayOrderId, amount: 19900, amount_paid: 19900, status: 'paid' } });
    assert.equal(r.status, 200);
    assert.equal((await stored(c.env, o.orderRef)).status, 'paid');
  } finally { c.done(); }
});

test('webhook: unknown order is acknowledged (200) and ignored; unrelated events ignored', async () => {
  const c = setup();
  try {
    const r = await webhook(c.env, 'payment.captured', { id: payId(9), order_id: 'order_unknown', amount: 100, currency: 'INR', status: 'captured' });
    assert.equal(r.status, 200); assert.equal(r.data.ignored, true);
    const o = await newOrder(c);
    const r2 = await webhook(c.env, 'refund.created', rzpPayment(o));
    assert.equal(r2.status, 200);
    assert.equal((await stored(c.env, o.orderRef)).status, 'created');
  } finally { c.done(); }
});

test('webhook: a SECOND different payment on a paid order is flagged for refund, first payment kept', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    await webhook(c.env, 'payment.captured', rzpPayment(o));
    await webhook(c.env, 'payment.captured', rzpPayment(o, { id: payId(2) }));
    const rec = await stored(c.env, o.orderRef);
    assert.equal(rec.razorpayPaymentId, payId(1));
    assert.deepEqual(rec.duplicatePayments, [payId(2)]);
    assert.equal(rec.anomaly, 'duplicate_payment_needs_refund');
  } finally { c.done(); }
});

/* ------------------------------ status endpoint ------------------------------ */
test('status: needs the order token; unpaid status reveals no customer data; paid returns summary only to token holder', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    assert.equal((await call(c.env, 'GET', `/api/orders/${o.orderRef}/status`)).status, 403);
    assert.equal((await call(c.env, 'GET', `/api/orders/${o.orderRef}/status?token=${'0'.repeat(32)}`)).status, 403);
    const unpaid = await call(c.env, 'GET', `/api/orders/${o.orderRef}/status?token=${o.token}`);
    assert.equal(unpaid.data.status, 'created');
    assert.ok(!unpaid.text.includes('Asha') && !unpaid.text.includes('9876543210') && !unpaid.text.includes('Whitefield'));
    assert.equal((await call(c.env, 'GET', `/api/orders/RC-ZZZZZZZZ/status?token=${o.token}`)).status, 403);
    c.rz.addPayment(rzpPayment(o));
    const paid = await call(c.env, 'GET', `/api/orders/${o.orderRef}/status?token=${o.token}`);       // reconciliation path
    assert.equal(paid.data.status, 'paid');
    assert.equal(paid.data.summary.customer.name, 'Asha Rao');
  } finally { c.done(); }
});

test('status: reconciliation ignores payments with wrong amount', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o, { amount: 100 }));
    const s = await call(c.env, 'GET', `/api/orders/${o.orderRef}/status?token=${o.token}`);
    assert.equal(s.data.status, 'created');
  } finally { c.done(); }
});

/* ------------------------- CORS, rate limit, config guards ------------------------- */
test('CORS: only the allowed origin; preflight answered; missing/foreign Origin refused', async () => {
  const c = setup();
  try {
    const pre = await call(c.env, 'OPTIONS', '/api/orders');
    assert.equal(pre.status, 204);
    assert.equal(pre.res.headers.get('access-control-allow-origin'), ORIGIN);
    assert.equal((await call(c.env, 'OPTIONS', '/api/orders', undefined, { origin: 'https://evil.example' })).status, 403);
    assert.equal((await createOrder(c.env)).res.headers.get('access-control-allow-origin'), ORIGIN);
    const evil = await call(c.env, 'POST', '/api/orders', goodBody(), { origin: 'https://evil.example' });
    assert.equal(evil.status, 403);
    assert.equal((await call(c.env, 'POST', '/api/orders', goodBody(), { origin: null })).status, 403);
    assert.equal(c.rz.calls.filter((x) => x.path === '/v1/orders').length, 1);
  } finally { c.done(); }
});

test('rate limit: 11th order creation within a minute → 429', async () => {
  const c = setup();
  try {
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await createOrder(c.env, goodBody())).status);
    assert.deepEqual(codes.slice(0, 10).every((s) => s === 201), true);
    assert.equal(codes[10], 429);
  } finally { c.done(); }
});

test('config: missing secrets → 503; production needs live keys; test env refuses live keys', async () => {
  const c = setup();
  try {
    assert.equal((await createOrder(makeEnv({ RAZORPAY_KEY_SECRET: '' }))).status, 503);
    assert.equal((await createOrder(makeEnv({ ENVIRONMENT: 'production' }))).status, 503);                       // test key in production
    assert.equal((await createOrder(makeEnv({ RAZORPAY_KEY_ID: 'rzp_live_XXXXXXXXXXXXXX' }))).status, 503);       // live key in test env
    assert.equal((await createOrder(makeEnv({ ENVIRONMENT: 'production', RAZORPAY_KEY_ID: 'rzp_live_XXXXXXXXXXXXXX' }))).status, 201);
    const h = await call(makeEnv(), 'GET', '/api/health', undefined, { origin: null });
    assert.deepEqual(h.data, { ok: true, configured: true, mode: 'test' });
    assert.equal((await call(c.env, 'GET', '/api/nope')).status, 404);
  } finally { c.done(); }
});

test('logging: secrets, signatures and customer details never appear in logs', async () => {
  const c = setup();
  try {
    const o = await newOrder(c);
    c.rz.addPayment(rzpPayment(o));
    await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1)));
    await call(c.env, 'POST', '/api/payments/verify', await verifyBody(o, payId(1), { razorpay_signature: 'b'.repeat(64) }));
    await webhook(c.env, 'payment.captured', rzpPayment(o), { signature: 'c'.repeat(64) });
    const all = c.logs.join('\n');
    assert.ok(all.length > 0);
    for (const s of Object.values(SECRETS)) assert.ok(!all.includes(s));
    for (const pii of ['Asha', '9876543210', 'Whitefield', 'Near the park', 'b'.repeat(64)]) assert.ok(!all.includes(pii), pii);
  } finally { c.done(); }
});

/* ------------------------- catalogue ↔ website consistency ------------------------- */
test('catalogue: the website\'s cart-enabled products match the Worker catalogue exactly (ids and prices)', () => {
  const html = fs.readFileSync(path.join(here, '../../../index.html'), 'utf8');
  const found = [...html.matchAll(/<article[^>]*data-product[^>]*>/g)].map((m) => ({
    id: /data-id="([^"]+)"/.exec(m[0])[1], price: parseInt(/data-price="(\d+)"/.exec(m[0])[1], 10), name: /data-name="([^"]+)"/.exec(m[0])[1]
  }));
  assert.deepEqual(found.map((f) => f.id).sort(), Object.keys(CATALOG).sort());
  for (const f of found) { assert.equal(f.price * 100, CATALOG[f.id].pricePaise, f.id + ' price'); assert.equal(f.name, CATALOG[f.id].name); }
});

test('secrets: nothing in the repository contains a Razorpay secret-looking value', () => {
  const root = path.join(here, '../../..');
  const bad = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|mjs|html|json|toml|md|example|css|txt|xml)$/.test(e.name) && !p.includes('/test/')) {
        const t = fs.readFileSync(p, 'utf8');
        if (/rzp_live_[A-Za-z0-9]{10,}/.test(t) || /rzp_test_[A-Za-z0-9]{14}\b/.test(t.replace(/rzp_test_x+/g, '')) && !/rzp_test_x/.test(t)) bad.push(p);
      }
    }
  })(root);
  assert.deepEqual(bad, []);
});
