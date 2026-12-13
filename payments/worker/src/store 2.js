// Order storage on Cloudflare KV. Nothing here is exposed by a public listing endpoint.
const DAY = 86400;
const TTL_PAID = 400 * DAY;   // keep paid orders ~13 months for accounting / refunds, then they are deleted
const TTL_OPEN = 30 * DAY;    // unpaid / abandoned orders are deleted after 30 days
const TTL_EVT = 3 * DAY;      // webhook event ids (Razorpay retries for ~24h)

export function makeStore(kv) {
  const getJSON = async (k) => { const v = await kv.get(k); return v ? JSON.parse(v) : null; };
  return {
    getOrder: (ref) => getJSON('order:' + ref),
    async saveOrder(rec) {
      rec.updatedAt = new Date().toISOString();
      await kv.put('order:' + rec.ref, JSON.stringify(rec), { expirationTtl: rec.status === 'paid' ? TTL_PAID : TTL_OPEN });
    },
    refByRazorpayOrder: (id) => kv.get('rzp:' + id),
    mapRazorpayOrder: (id, ref) => kv.put('rzp:' + id, ref, { expirationTtl: TTL_PAID }),
    getIdem: (key) => getJSON('idem:' + key),
    putIdem: (key, v) => kv.put('idem:' + key, JSON.stringify(v), { expirationTtl: TTL_OPEN }),
    eventSeen: async (id) => (await kv.get('evt:' + id)) !== null,
    markEvent: (id) => kv.put('evt:' + id, '1', { expirationTtl: TTL_EVT }),
    async hit(bucket, limit) {              // best-effort fixed-window rate limit (KV is not atomic)
      const k = 'rl:' + bucket + ':' + Math.floor(Date.now() / 60000);
      const n = parseInt((await kv.get(k)) || '0', 10) + 1;
      await kv.put(k, String(n), { expirationTtl: 120 });
      return n <= limit;
    }
  };
}
