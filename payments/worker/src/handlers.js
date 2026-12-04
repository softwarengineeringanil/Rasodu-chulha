import { validateOrderRequest, priceItems } from './validate.js';
import { hmacHex, sha256Hex, safeEqual, newOrderRef, statusToken } from './crypto.js';
import * as rzp from './razorpay.js';
import { CURRENCY } from './catalog.js';

// Structured log: event + order ref only. Never secrets, card/UPI data, or customer details.
export function log(event, fields) {
  console.log(JSON.stringify(Object.assign({ event }, fields || {})));
}

const json = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), { status, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }, extra) });
export { json };

async function readJSON(request, maxBytes = 8192) {
  const text = await request.text();
  if (text.length > maxBytes) return { error: 'too_large' };
  try { return { body: JSON.parse(text) }; } catch (e) { return { error: 'bad_json' }; }
}

async function tokenOk(env, ref, token) {
  return typeof token === 'string' && safeEqual(await statusToken(env, ref), token);
}

// Marks an order paid. PAID IS TERMINAL: it is never downgraded, and a second, different payment against an
// already-paid order is recorded as a duplicate (needs a manual refund) instead of overwriting the first.
function markPaid(rec, payment, source) {
  const now = new Date().toISOString();
  rec.confirmedBy = rec.confirmedBy || [];
  if (!rec.confirmedBy.includes(source)) rec.confirmedBy.push(source);
  if (source === 'webhook') rec.webhookVerified = true;
  if (rec.status === 'paid') {
    if (rec.razorpayPaymentId && payment.id !== rec.razorpayPaymentId) {
      rec.duplicatePayments = rec.duplicatePayments || [];
      if (!rec.duplicatePayments.includes(payment.id)) rec.duplicatePayments.push(payment.id);
      rec.anomaly = 'duplicate_payment_needs_refund';
    }
    return false;
  }
  rec.status = 'paid';
  rec.paidAt = now;
  rec.razorpayPaymentId = payment.id;
  rec.paymentMethod = payment.method || null;
  return true;
}

// A payment may only count if it belongs to this order and matches the server-calculated amount and currency.
function paymentMatches(rec, p) {
  return p && p.order_id === rec.razorpayOrderId && p.amount === rec.amountPaise && p.currency === rec.currency;
}

/* ---------------------------- POST /api/orders ---------------------------- */
export async function createOrderHandler(request, env, store) {
  const { body, error } = await readJSON(request);
  if (error) return json({ error }, error === 'too_large' ? 413 : 400);
  const v = validateOrderRequest(body);
  if (!v.ok) return json({ error: 'invalid_order', fields: v.errors }, 400);
  const { items, customer, idempotencyKey } = v.value;

  const priced = priceItems(items);                       // server-side, authoritative
  const payloadHash = await sha256Hex(JSON.stringify({ items, customer }));

  const prior = await store.getIdem(idempotencyKey);
  if (prior) {
    if (prior.payloadHash !== payloadHash) return json({ error: 'idempotency_conflict' }, 409);
    const rec = await store.getOrder(prior.ref);
    if (rec) return json(publicOrder(env, rec, await statusToken(env, rec.ref)));
  }

  const ref = newOrderRef();
  const itemsText = priced.lines.map((l) => `${l.name} x${l.qty}`).join(', ');
  const notes = {                                          // visible to the kitchen on the Razorpay dashboard
    order_ref: ref,
    items: itemsText.slice(0, 250),
    customer: customer.name,
    phone: customer.phone,
    address: customer.address.slice(0, 250),
    landmark: customer.landmark || '-',
    meal_pref: customer.meal || '-',
    date_pref: customer.date || '-',
    time_pref: customer.time || '-',
    instructions: (customer.notes || '-').slice(0, 250)
  };

  let order;
  try {
    order = await rzp.createOrder(env, { amount: priced.amountPaise, receipt: ref, notes });
  } catch (e) {
    log('rzp_create_order_failed', { ref, status: e.status });
    return json({ error: 'payment_service_unavailable' }, 502);
  }
  if (!order || !order.id || order.amount !== priced.amountPaise) {
    log('rzp_create_order_mismatch', { ref });
    return json({ error: 'payment_service_unavailable' }, 502);
  }

  const rec = {
    ref, status: 'created', currency: CURRENCY, items: priced.lines,
    subtotalPaise: priced.subtotalPaise, codPaise: 0, amountPaise: priced.amountPaise,
    customer, paymentMethodChoice: 'online',
    razorpayOrderId: order.id, razorpayPaymentId: null, paymentMethod: null,
    webhookVerified: false, confirmedBy: [], createdAt: new Date().toISOString()
  };
  await store.saveOrder(rec);
  await store.mapRazorpayOrder(order.id, ref);
  await store.putIdem(idempotencyKey, { ref, payloadHash });
  log('order_created', { ref, amountPaise: rec.amountPaise });
  return json(publicOrder(env, rec, await statusToken(env, ref)), 201);
}

function publicOrder(env, rec, token) {
  return {
    orderRef: rec.ref, token, status: rec.status,
    razorpayOrderId: rec.razorpayOrderId, amount: rec.amountPaise, currency: rec.currency,
    keyId: env.RAZORPAY_KEY_ID, name: 'Rasodu Chulha', description: 'Order ' + rec.ref
  };
}

/* ------------------------- POST /api/payments/verify ------------------------- */
export async function verifyPaymentHandler(request, env, store) {
  const { body, error } = await readJSON(request, 4096);
  if (error) return json({ error }, 400);
  const { orderRef, token, razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = body || {};
  if (typeof orderRef !== 'string' || typeof oid !== 'string' || typeof pid !== 'string' || typeof sig !== 'string') return json({ error: 'invalid_request' }, 400);
  if (!(await tokenOk(env, orderRef, token))) return json({ error: 'forbidden' }, 403);

  const rec = await store.getOrder(orderRef);
  if (!rec) return json({ error: 'not_found' }, 404);
  if (rec.razorpayOrderId !== oid) return json({ error: 'order_mismatch' }, 400);

  // Official Razorpay check: HMAC_SHA256(order_id + "|" + payment_id, key_secret)
  const expected = await hmacHex(env.RAZORPAY_KEY_SECRET, oid + '|' + pid);
  if (!safeEqual(expected, sig.toLowerCase())) {
    log('signature_invalid', { ref: orderRef });
    return json({ error: 'invalid_signature', status: rec.status }, 400);
  }

  if (rec.status === 'paid') return json(statusBody(rec));

  rec.attempted = true;
  // The signature proves the payment belongs to this order, but we still confirm status/amount with Razorpay itself.
  let payment;
  try {
    payment = await rzp.fetchPayment(env, pid);
    if (payment && payment.status === 'authorized' && paymentMatches(rec, payment)) {
      payment = await rzp.capturePayment(env, pid, rec.amountPaise);   // when auto-capture is off
    }
  } catch (e) {
    log('rzp_fetch_payment_failed', { ref: orderRef, status: e.status });
    rec.status = 'pending';
    await store.saveOrder(rec);
    return json(statusBody(rec), 202);                                 // signature valid but unconfirmed: NOT paid
  }
  if (!paymentMatches(rec, payment)) {
    rec.anomaly = 'payment_mismatch';
    await store.saveOrder(rec);
    log('payment_mismatch', { ref: orderRef });
    return json({ error: 'payment_mismatch', status: rec.status }, 400);
  }
  if (payment.status === 'captured') {
    markPaid(rec, payment, 'verify');
    await store.saveOrder(rec);
    log('order_paid', { ref: orderRef, source: 'verify' });
    return json(statusBody(rec));
  }
  rec.status = payment.status === 'failed' ? 'payment_failed' : 'pending';
  await store.saveOrder(rec);
  return json(statusBody(rec), rec.status === 'pending' ? 202 : 200);
}

/* -------------------- GET /api/orders/:ref/status?token= -------------------- */
export async function statusHandler(url, ref, env, store) {
  if (!(await tokenOk(env, ref, url.searchParams.get('token')))) return json({ error: 'forbidden' }, 403);
  const rec = await store.getOrder(ref);
  if (!rec) return json({ error: 'not_found' }, 404);

  if (rec.status !== 'paid' && rec.razorpayOrderId) {          // reconciliation: covers "closed the tab before confirmation"
    try {
      const list = await rzp.fetchOrderPayments(env, rec.razorpayOrderId);
      const hit = ((list && list.items) || []).find((p) => p.status === 'captured' && paymentMatches(rec, p));
      if (hit) { markPaid(rec, hit, 'reconcile'); await store.saveOrder(rec); log('order_paid', { ref, source: 'reconcile' }); }
    } catch (e) { log('reconcile_failed', { ref, status: e.status }); }
  }
  return json(statusBody(rec));
}

function statusBody(rec) {
  const out = { orderRef: rec.ref, status: rec.status, amount: rec.amountPaise, currency: rec.currency };
  if (rec.status === 'paid') {
    out.paymentId = rec.razorpayPaymentId;
    out.summary = {
      items: rec.items.map((l) => ({ name: l.name, qty: l.qty })),
      customer: { name: rec.customer.name, phone: rec.customer.phone, address: rec.customer.address, landmark: rec.customer.landmark, meal: rec.customer.meal, date: rec.customer.date, time: rec.customer.time, notes: rec.customer.notes }
    };
  }
  return out;
}

/* ------------------------- POST /api/razorpay/webhook ------------------------- */
export async function webhookHandler(request, env, store) {
  const raw = await request.text();                           // signature is computed over the RAW body
  const sig = request.headers.get('x-razorpay-signature') || '';
  const expected = await hmacHex(env.RAZORPAY_WEBHOOK_SECRET, raw);
  if (!safeEqual(expected, sig.toLowerCase())) {
    log('webhook_signature_invalid');
    return json({ error: 'invalid_signature' }, 401);
  }
  let evt;
  try { evt = JSON.parse(raw); } catch (e) { return json({ error: 'bad_json' }, 400); }

  const evtId = request.headers.get('x-razorpay-event-id') || 'h:' + (await sha256Hex(raw));
  if (await store.eventSeen(evtId)) return json({ ok: true, duplicate: true });

  const pay = evt && evt.payload && evt.payload.payment && evt.payload.payment.entity;
  const ord = evt && evt.payload && evt.payload.order && evt.payload.order.entity;
  const orderId = (pay && pay.order_id) || (ord && ord.id);
  const ref = orderId ? await store.refByRazorpayOrder(orderId) : null;
  const rec = ref ? await store.getOrder(ref) : null;
  if (!rec) {
    log('webhook_unknown_order', { type: evt.event });
    await store.markEvent(evtId);
    return json({ ok: true, ignored: true });                 // 200 so Razorpay does not retry forever
  }

  if (evt.event === 'payment.captured' || evt.event === 'order.paid') {
    if (!pay) { await store.markEvent(evtId); return json({ ok: true, ignored: true }); }
    if (!paymentMatches(rec, pay) || (evt.event === 'order.paid' && ord && ord.amount_paid !== rec.amountPaise)) {
      rec.anomaly = 'webhook_payment_mismatch';
      await store.saveOrder(rec);
      log('webhook_payment_mismatch', { ref: rec.ref });
    } else if (pay.status === 'captured') {
      markPaid(rec, pay, 'webhook');
      await store.saveOrder(rec);
      log('order_paid', { ref: rec.ref, source: 'webhook' });
    }
  } else if (evt.event === 'payment.failed') {
    if (rec.status !== 'paid') {                              // a later successful retry can still make it paid
      rec.status = 'payment_failed';
      rec.lastFailure = { code: String((pay && pay.error_code) || '').slice(0, 60), at: new Date().toISOString() };
      await store.saveOrder(rec);
    }
  }
  await store.markEvent(evtId);
  return json({ ok: true });
}
