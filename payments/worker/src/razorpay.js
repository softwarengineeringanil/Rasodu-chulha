// Thin Razorpay REST client (official API, Basic auth with Key ID : Key Secret). Secrets never leave the Worker.
const API = 'https://api.razorpay.com/v1';

export class RazorpayError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function call(env, method, path, body) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: 'Basic ' + btoa(env.RAZORPAY_KEY_ID + ':' + env.RAZORPAY_KEY_SECRET), 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl.signal
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* non-JSON */ }
    if (!res.ok) throw new RazorpayError(res.status, (data && data.error && data.error.description) || 'razorpay_error');
    return data;
  } catch (e) {
    if (e instanceof RazorpayError) throw e;
    throw new RazorpayError(0, e && e.name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
}

export const createOrder = (env, { amount, receipt, notes }) => call(env, 'POST', '/orders', { amount, currency: 'INR', receipt, notes });
export const fetchPayment = (env, id) => call(env, 'GET', '/payments/' + encodeURIComponent(id));
export const capturePayment = (env, id, amount) => call(env, 'POST', '/payments/' + encodeURIComponent(id) + '/capture', { amount, currency: 'INR' });
export const fetchOrderPayments = (env, orderId) => call(env, 'GET', '/orders/' + encodeURIComponent(orderId) + '/payments');
