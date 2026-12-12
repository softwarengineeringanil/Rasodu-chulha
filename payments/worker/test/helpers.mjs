import worker from '../src/index.js';
import { hmacHex } from '../src/crypto.js';

export const SECRETS = {
  RAZORPAY_KEY_ID: 'rzp_test_AAAAAAAAAAAAAA',
  RAZORPAY_KEY_SECRET: 'test_key_secret_VALUE_1234567890',
  RAZORPAY_WEBHOOK_SECRET: 'test_webhook_secret_VALUE_abcdef',
  ORDER_TOKEN_SECRET: 'test_token_secret_VALUE_zzzzzz'
};
export const ORIGIN = 'https://softwarengineeringanil.github.io';

export class FakeKV {
  constructor() { this.m = new Map(); }
  async get(k) { return this.m.has(k) ? this.m.get(k) : null; }
  async put(k, v) { this.m.set(k, v); }
}

export function makeEnv(over = {}) {
  return Object.assign({}, SECRETS, { ENVIRONMENT: 'test', ALLOWED_ORIGINS: ORIGIN + ',http://localhost:8765', ORDERS: new FakeKV() }, over);
}

/* Mock of the Razorpay API. Behaviour is controlled by `rz` so each test can script it. */
export function installRazorpayMock() {
  const rz = {
    calls: [], orders: new Map(), payments: new Map(), down: false, nextId: 1,
    addPayment(p) { rz.payments.set(p.id, p); return p; }
  };
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url); const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    rz.calls.push({ method, path: u.pathname, body, auth: init.headers && init.headers.Authorization });
    if (rz.down) throw new TypeError('network down');
    const ok = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
    if (method === 'POST' && u.pathname === '/v1/orders') {
      const id = 'order_' + String(rz.nextId++).padStart(6, '0');
      const o = { id, amount: body.amount, currency: body.currency, receipt: body.receipt, notes: body.notes, status: 'created' };
      rz.orders.set(id, o); return ok(o);
    }
    let m;
    if ((m = /^\/v1\/payments\/([^/]+)\/capture$/.exec(u.pathname)) && method === 'POST') {
      const p = rz.payments.get(m[1]); if (!p) return ok({ error: { description: 'not found' } }, 404);
      p.status = 'captured'; return ok(p);
    }
    if ((m = /^\/v1\/payments\/([^/]+)$/.exec(u.pathname))) {
      const p = rz.payments.get(m[1]); return p ? ok(p) : ok({ error: { description: 'not found' } }, 404);
    }
    if ((m = /^\/v1\/orders\/([^/]+)\/payments$/.exec(u.pathname))) {
      return ok({ items: [...rz.payments.values()].filter((p) => p.order_id === m[1]) });
    }
    return ok({ error: { description: 'unhandled' } }, 404);
  };
  return rz;
}

export const goodBody = (over = {}) => Object.assign({
  payment: 'online',
  items: [{ id: 'royal-thali', qty: 1 }],
  customer: { name: 'Asha Rao', phone: '9876543210', address: '12 Test Street, Whitefield', landmark: 'Near the park', meal: 'Lunch', date: '', time: '1 PM', notes: 'Ring the bell', areaConfirmed: true },
  idempotencyKey: 'idem-' + Math.random().toString(36).slice(2).padEnd(20, 'x')
}, over);

export async function call(env, method, path, body, { origin = ORIGIN, headers = {}, raw } = {}) {
  const h = Object.assign({}, origin ? { Origin: origin } : {}, headers);
  if (body !== undefined && raw === undefined) h['Content-Type'] = 'application/json';
  const req = new Request('https://pay.example.workers.dev' + path, { method, headers: h, body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined });
  const res = await worker.fetch(req, env);
  let data = null; try { data = await res.clone().json(); } catch (e) { /* none */ }
  return { res, status: res.status, data, text: await res.text() };
}

export async function createOrder(env, body = goodBody()) {
  const r = await call(env, 'POST', '/api/orders', body);
  return Object.assign(r, { body });
}

export const payId = (n = 1) => 'pay_' + String(n).padStart(6, '0');

export async function signPayment(orderId, paymentId, secret = SECRETS.RAZORPAY_KEY_SECRET) {
  return hmacHex(secret, orderId + '|' + paymentId);
}
export function rzpPayment(o, over = {}) {
  return Object.assign({ id: payId(1), entity: 'payment', order_id: o.razorpayOrderId, amount: o.amount, currency: 'INR', status: 'captured', method: 'upi' }, over);
}

export async function webhook(env, event, payment, { id = 'evt_' + Math.random().toString(36).slice(2), secret = SECRETS.RAZORPAY_WEBHOOK_SECRET, signature, order } = {}) {
  const payload = { entity: 'event', event, payload: { payment: { entity: payment } } };
  if (order) payload.payload.order = { entity: order };
  const raw = JSON.stringify(payload);
  const sig = signature !== undefined ? signature : await hmacHex(secret, raw);
  return call(env, 'POST', '/api/razorpay/webhook', undefined, { origin: null, raw, headers: { 'X-Razorpay-Signature': sig, 'X-Razorpay-Event-Id': id, 'Content-Type': 'application/json' } });
}

export const verifyBody = async (o, paymentId, over = {}) => Object.assign({
  orderRef: o.orderRef, token: o.token, razorpay_order_id: o.razorpayOrderId, razorpay_payment_id: paymentId,
  razorpay_signature: await signPayment(o.razorpayOrderId, paymentId)
}, over);

export const stored = async (env, ref) => JSON.parse(await env.ORDERS.get('order:' + ref));
