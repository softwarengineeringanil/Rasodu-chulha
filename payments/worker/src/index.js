import { makeStore } from './store.js';
import { createOrderHandler, verifyPaymentHandler, statusHandler, webhookHandler, json, log } from './handlers.js';

const REQUIRED = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET', 'ORDER_TOKEN_SECRET'];

function configProblem(env) {
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length || !env.ORDERS) return { error: 'not_configured', missing: missing.concat(env.ORDERS ? [] : ['ORDERS (KV binding)']) };
  const isLive = env.RAZORPAY_KEY_ID.startsWith('rzp_live_');
  const isTest = env.RAZORPAY_KEY_ID.startsWith('rzp_test_');
  // Safety rail: never let a test deployment charge real money, or a production deployment run on test keys.
  if (env.ENVIRONMENT === 'production' && !isLive) return { error: 'misconfigured', detail: 'production requires rzp_live_ keys' };
  if (env.ENVIRONMENT !== 'production' && !isTest) return { error: 'misconfigured', detail: 'non-production requires rzp_test_ keys' };
  return null;
}

function corsHeaders(env, origin) {
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return null;
  return { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const origin = request.headers.get('Origin');
    const cors = corsHeaders(env, origin);
    const reply = (res) => { if (cors) for (const [k, v] of Object.entries(cors)) res.headers.set(k, v); return res; };

    if (path === '/api/health') {
      const live = String(env.RAZORPAY_KEY_ID || '').startsWith('rzp_live_');
      return json({ ok: true, configured: !configProblem(env), mode: live ? 'live' : 'test' });
    }

    const problem = configProblem(env);
    if (problem) { log('config_problem', { error: problem.error, missing: problem.missing }); return json({ error: problem.error }, 503); }
    const store = makeStore(env.ORDERS);

    // Razorpay → Worker. Authenticated by the webhook signature, not by browser origin.
    if (path === '/api/razorpay/webhook' && request.method === 'POST') {
      try { return await webhookHandler(request, env, store); }
      catch (e) { log('webhook_error', { message: String(e && e.message).slice(0, 120) }); return json({ error: 'server_error' }, 500); }   // 500 → Razorpay retries
    }

    // Browser API: only from the allowed website origin(s).
    const statusMatch = /^\/api\/orders\/(RC-[A-Z0-9]{8})\/status$/.exec(path);
    const known = path === '/api/orders' || path === '/api/payments/verify' || statusMatch;
    if (!known) return json({ error: 'not_found' }, 404);
    if (request.method === 'OPTIONS') return cors ? new Response(null, { status: 204, headers: cors }) : json({ error: 'forbidden_origin' }, 403);
    if (!cors) return json({ error: 'forbidden_origin' }, 403);

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const limits = { '/api/orders': 10, '/api/payments/verify': 20 };
    const bucket = statusMatch ? 'status' : path;
    if (!(await store.hit(bucket + ':' + ip, statusMatch ? 60 : limits[path]))) return reply(json({ error: 'rate_limited' }, 429, { 'Retry-After': '60' }));

    try {
      if (path === '/api/orders' && request.method === 'POST') return reply(await createOrderHandler(request, env, store));
      if (path === '/api/payments/verify' && request.method === 'POST') return reply(await verifyPaymentHandler(request, env, store));
      if (statusMatch && request.method === 'GET') return reply(await statusHandler(url, statusMatch[1], env, store));
      return reply(json({ error: 'method_not_allowed' }, 405));
    } catch (e) {
      log('unhandled_error', { message: String(e && e.message).slice(0, 120) });
      return reply(json({ error: 'server_error' }, 500));
    }
  }
};
