// Runs the REAL payments Worker code (payments/worker/src) behind a local HTTP server, with a MOCKED Razorpay API
// (no network, no real payments) and an in-memory KV. Extra /__ control endpoints exist only for the tests.
import http from 'node:http';
import worker from '../../payments/worker/src/index.js';
import * as H from '../../payments/worker/test/helpers.mjs';

const port = Number(process.env.API_PORT || 4787);
const SITE = process.env.SITE_ORIGIN || 'http://localhost:4173';
let env, rz;
const reset = () => { rz = H.installRazorpayMock(); env = H.makeEnv({ ALLOWED_ORIGINS: SITE + ',http://127.0.0.1:4173' }); };
reset();
const origLog = console.log; console.log = () => {};          // Worker logs are not test output

const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString();
  if (url.pathname.startsWith('/__')) {
    try {
      if (url.pathname === '/__reset') { reset(); return send(res, 200, { ok: 1 }); }
      if (url.pathname === '/__down') { rz.down = url.searchParams.get('v') === '1'; return send(res, 200, {}); }
      if (url.pathname === '/__pay') {                               // a customer "pays" inside the (stubbed) Razorpay window
        const oid = url.searchParams.get('order'), o = rz.orders.get(oid);
        if (!o) return send(res, 404, { error: 'unknown order' });
        const id = 'pay_T' + String(Date.now()).slice(-7) + Math.floor(Math.random() * 90 + 10);
        rz.addPayment({ id, entity: 'payment', order_id: oid, amount: Number(url.searchParams.get('amount')) || o.amount, currency: 'INR', status: url.searchParams.get('status') || 'captured', method: 'upi' });
        return send(res, 200, { razorpay_order_id: oid, razorpay_payment_id: id, razorpay_signature: await H.signPayment(oid, id) });
      }
      if (url.pathname === '/__webhook') {                           // deliver a webhook the way Razorpay would (signed unless told otherwise)
        const b = JSON.parse(raw); const r = await H.webhook(env, b.event, b.payment, { id: b.eventId, signature: b.signature, secret: b.secret });
        return send(res, 200, { status: r.status, body: r.data });
      }
      if (url.pathname === '/__state') return send(res, 200, { orders: [...env.ORDERS.m.entries()].filter(([k]) => k.startsWith('order:')).map(([, v]) => JSON.parse(v)), razorpayOrders: rz.orders.size, razorpayCalls: rz.calls.length, secrets: Object.values(H.SECRETS) });
    } catch (e) { return send(res, 500, { error: String(e) }); }
    return send(res, 404, {});
  }
  const headers = {};
  for (const k of ['origin', 'content-type', 'x-razorpay-signature', 'x-razorpay-event-id']) if (req.headers[k]) headers[k] = req.headers[k];
  const r = await worker.fetch(new Request('http://localhost' + req.url, { method: req.method, headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : raw }), env);
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; });
  res.writeHead(r.status, h); res.end(await r.text());
}).listen(port, () => origLog('payments mock on ' + port));
