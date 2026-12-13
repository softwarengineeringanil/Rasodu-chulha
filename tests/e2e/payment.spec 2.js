// Payment tests. They run the REAL Worker code with a MOCKED Razorpay API (no network, no real payments).
// Real Razorpay test-mode verification is a separate manual step: see payments/README.md.
const { test, expect, helpers, cartOf, API } = require('./fixtures');
const { customer } = require('../fixtures/orders.js');
const crypto = require('node:crypto');

const ORIGIN = 'http://localhost:4173';
const H = { Origin: ORIGIN, 'Content-Type': 'application/json' };
let seq = 0;
const key = () => 'idem-' + Date.now() + '-' + (++seq) + '-xxxxxxxxxxxx';
const body = (over = {}) => Object.assign({ payment: 'online', items: [{ id: 'royal-thali', qty: 1 }], customer: customer(), idempotencyKey: key() }, over);

async function create(request, over) {
  const r = await request.post(API + '/api/orders', { headers: H, data: body(over) });
  return { status: r.status(), data: await r.json(), text: await r.text().catch(() => '') };
}
const verify = (request, o, pay, over = {}) => request.post(API + '/api/payments/verify', { headers: H, data: Object.assign({ orderRef: o.orderRef, token: o.token, razorpay_order_id: o.razorpayOrderId, razorpay_payment_id: pay.razorpay_payment_id, razorpay_signature: pay.razorpay_signature }, over) });
const hmac = (secret, s) => crypto.createHmac('sha256', secret).update(s).digest('hex');

test.describe('Payment API (real Worker, mocked Razorpay)', () => {
  test('1. backend creates a valid payment order', async ({ request, api }) => {
    const r = await create(request);
    expect(r.status).toBe(201);
    expect(r.data.orderRef).toMatch(/^RC-[A-Z2-9]{8}$/);
    expect(r.data.razorpayOrderId).toMatch(/^order_/);
    expect(r.data.currency).toBe('INR');
    expect(r.data.keyId).toMatch(/^rzp_test_/);
    expect((await api.state()).razorpayOrders).toBe(1);
  });

  test('2. correct amount reaches the backend: 1/2/3 thalis = 19900/39800/59700 paise', async ({ request, api }) => {
    for (const [qty, paise] of [[1, 19900], [2, 39800], [3, 59700]]) {
      const r = await create(request, { items: [{ id: 'royal-thali', qty }] });
      expect(r.data.amount).toBe(paise);
    }
    const st = await api.state();
    expect(st.orders.map((o) => o.amountPaise).sort()).toEqual([19900, 39800, 59700]);
    expect(st.orders.every((o) => o.codPaise === 0)).toBe(true);
  });

  test('3. backend ignores a manipulated frontend amount, price, discount and status', async ({ request, api }) => {
    const r = await create(request, { amount: 100, price: 1, total: 1, discount: 99, status: 'paid', items: [{ id: 'royal-thali', qty: 1, price: 1, pricePaise: 1, amount: 1 }] });
    expect(r.status).toBe(201); expect(r.data.amount).toBe(19900);
    expect((await api.state()).orders[0].status).toBe('created');
  });

  test('4. invalid / non-catalogue product ids (plans, trials, unknown) are rejected and Razorpay is never called', async ({ request, api }) => {
    for (const id of ['double-meal-plan', 'daily-roti-meal', 'classic-masala-maggi-promo', 'trial', '__proto__', 'constructor', '']) {
      const r = await create(request, { items: [{ id, qty: 1 }] });
      expect(r.status, id).toBe(400);
    }
    expect((await api.state()).razorpayCalls).toBe(0);
  });

  test('4b. a non-thali product is priced server-side (Classic Masala Maggi x2 = 16000 paise) and tampering is ignored', async ({ request }) => {
    const r = await create(request, { items: [{ id: 'classic-masala-maggi', qty: 2, price: 1 }] });
    expect(r.status).toBe(201);
    expect(r.data.amount).toBe(16000);
  });

  test('5. invalid quantities are rejected', async ({ request, api }) => {
    for (const qty of [0, -1, 21, 1.5, '2', null]) expect((await create(request, { items: [{ id: 'royal-thali', qty }] })).status, String(qty)).toBe(400);
    expect((await api.state()).razorpayOrders).toBe(0);
  });

  test('COD is refused by the payment service (COD stays on the WhatsApp flow)', async ({ request }) => {
    expect((await create(request, { payment: 'cod' })).status).toBe(400);
  });

  test('6. valid payment signature is accepted → paid, verified with Razorpay', async ({ request, api }) => {
    const o = (await create(request)).data;
    const pay = await api.pay(o.razorpayOrderId);
    const r = await verify(request, o, pay);
    const d = await r.json();
    expect(r.status()).toBe(200); expect(d.status).toBe('paid'); expect(d.amount).toBe(19900); expect(d.paymentId).toBe(pay.razorpay_payment_id);
  });

  test('7. invalid payment signature is rejected and the order stays unpaid', async ({ request, api }) => {
    const o = (await create(request)).data;
    const pay = await api.pay(o.razorpayOrderId);
    const r = await verify(request, o, pay, { razorpay_signature: 'a'.repeat(64) });
    expect(r.status()).toBe(400);
    expect((await r.json()).error).toBe('invalid_signature');
    const forged = await verify(request, o, pay, { razorpay_signature: hmac('wrong-secret', o.razorpayOrderId + '|' + pay.razorpay_payment_id) });
    expect(forged.status()).toBe(400);
    expect((await api.state()).orders[0].status).not.toBe('paid');
  });

  test('8. valid webhook signature is accepted and confirms the payment independently of the browser', async ({ request, api }) => {
    const o = (await create(request)).data;
    const r = await api.webhook({ event: 'payment.captured', payment: { id: 'pay_W1', order_id: o.razorpayOrderId, amount: 19900, currency: 'INR', status: 'captured' } });
    expect(r.status).toBe(200);
    const rec = (await api.state()).orders[0];
    expect(rec.status).toBe('paid'); expect(rec.webhookVerified).toBe(true);
  });

  test('9. invalid webhook signature is rejected (401) and changes nothing', async ({ request, api }) => {
    const o = (await create(request)).data;
    const payment = { id: 'pay_W2', order_id: o.razorpayOrderId, amount: 19900, currency: 'INR', status: 'captured' };
    expect((await api.webhook({ event: 'payment.captured', payment, signature: 'f'.repeat(64) })).status).toBe(401);
    expect((await api.webhook({ event: 'payment.captured', payment, secret: 'not-the-secret' })).status).toBe(401);
    expect((await api.webhook({ event: 'payment.captured', payment, signature: '' })).status).toBe(401);
    expect((await api.state()).orders[0].status).toBe('created');
  });

  test('10. a duplicate webhook is processed only once', async ({ request, api }) => {
    const o = (await create(request)).data;
    const ev = { event: 'payment.captured', eventId: 'evt_dup_1', payment: { id: 'pay_W3', order_id: o.razorpayOrderId, amount: 19900, currency: 'INR', status: 'captured' } };
    const a = await api.webhook(ev), b = await api.webhook(ev);
    expect(a.body.duplicate).toBeUndefined();
    expect(b.body.duplicate).toBe(true);
    const st = await api.state();
    expect(st.orders.length).toBe(1);
    expect(st.orders[0].duplicatePayments).toBeUndefined();
  });

  test('11. payment success updates the CORRECT order only', async ({ request, api }) => {
    const a = (await create(request)).data, b = (await create(request)).data;
    await verify(request, a, await api.pay(a.razorpayOrderId));
    const st = await api.state();
    expect(st.orders.find((o) => o.ref === a.orderRef).status).toBe('paid');
    expect(st.orders.find((o) => o.ref === b.orderRef).status).toBe('created');
  });

  test('12. payment failure does not mark the order paid (and a later retry can succeed)', async ({ request, api }) => {
    const o = (await create(request)).data;
    const r = await verify(request, o, await api.pay(o.razorpayOrderId, '&status=failed'));
    expect((await r.json()).status).toBe('payment_failed');
    expect((await api.state()).orders[0].status).toBe('payment_failed');
    const ok = await verify(request, o, await api.pay(o.razorpayOrderId));
    expect((await ok.json()).status).toBe('paid');
  });

  test('14. pending: if Razorpay cannot be reached the order stays pending (HTTP 202), never paid', async ({ request, api }) => {
    const o = (await create(request)).data;
    const pay = await api.pay(o.razorpayOrderId);
    await api.down(true);
    const r = await verify(request, o, pay);
    expect(r.status()).toBe(202); expect((await r.json()).status).toBe('pending');
    await api.down(false);
    const s = await request.get(`${API}/api/orders/${o.orderRef}/status?token=${o.token}`, { headers: { Origin: ORIGIN } });
    expect((await s.json()).status).toBe('paid');             // reconciled with Razorpay on the next status check
  });

  test('17. payment amount must equal the order amount (mismatch is NOT marked paid)', async ({ request, api }) => {
    const o = (await create(request)).data;
    const r = await verify(request, o, await api.pay(o.razorpayOrderId, '&amount=100'));
    expect(r.status()).toBe(400);
    const rec = (await api.state()).orders[0];
    expect(rec.status).not.toBe('paid'); expect(rec.anomaly).toBe('payment_mismatch');
  });

  test('a payment belonging to another order cannot pay this order', async ({ request, api }) => {
    const a = (await create(request)).data, b = (await create(request)).data;
    const payForB = await api.pay(b.razorpayOrderId);
    const r = await verify(request, a, payForB);
    expect(r.status()).toBe(400);
    expect((await api.state()).orders.every((o) => o.status !== 'paid')).toBe(true);
  });

  test('18. secrets are never returned by any endpoint', async ({ request, api }) => {
    const st0 = await api.state();
    const secrets = st0.secrets.filter((s) => !s.startsWith('rzp_test_'));       // the Key ID is public by design
    const seen = [];
    const o = await create(request); seen.push(o.text);
    const pay = await api.pay(o.data.razorpayOrderId);
    seen.push(await (await verify(request, o.data, pay)).text());
    seen.push(await (await verify(request, o.data, pay, { razorpay_signature: 'b'.repeat(64) })).text());
    seen.push(await (await request.get(`${API}/api/orders/${o.data.orderRef}/status?token=${o.data.token}`, { headers: { Origin: ORIGIN } })).text());
    seen.push(await (await request.get(API + '/api/health')).text());
    seen.push(await (await request.get(API + '/api/nope')).text());
    for (const t of seen) for (const s of secrets) expect(t.includes(s)).toBe(false);
    expect(secrets.length).toBeGreaterThanOrEqual(3);
  });

  test('19. customer details are not exposed in public responses', async ({ request, api }) => {
    const o = await create(request);
    expect(o.text).not.toMatch(/Asha|9876543210|Whitefield|Test Street/);
    const noToken = await request.get(`${API}/api/orders/${o.data.orderRef}/status`, { headers: { Origin: ORIGIN } });
    expect(noToken.status()).toBe(403);
    const wrong = await request.get(`${API}/api/orders/${o.data.orderRef}/status?token=${'0'.repeat(32)}`, { headers: { Origin: ORIGIN } });
    expect(wrong.status()).toBe(403);
    const unpaid = await (await request.get(`${API}/api/orders/${o.data.orderRef}/status?token=${o.data.token}`, { headers: { Origin: ORIGIN } })).text();
    expect(unpaid).not.toMatch(/Asha|9876543210|Whitefield|Test Street/);
    const list = await request.get(API + '/api/orders', { headers: { Origin: ORIGIN } });
    expect([404, 405]).toContain(list.status());                                  // no order list endpoint exists
  });

  test('20. payment status is decided by the backend: an unknown or forged order reference is rejected', async ({ request }) => {
    const r = await request.get(`${API}/api/orders/RC-ZZZZZZZZ/status?token=${'0'.repeat(32)}`, { headers: { Origin: ORIGIN } });
    expect(r.status()).toBe(403);
  });

  test('CORS: a foreign origin cannot use the API', async ({ request }) => {
    const r = await request.post(API + '/api/orders', { headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, data: body() });
    expect(r.status()).toBe(403);
  });
});

test.describe('Payment UI (stubbed Razorpay Checkout window)', () => {
  const start = async (openSite, cart = cartOf(1)) => {
    const page = await openSite({ payments: true, cart });
    await helpers.openDrawer(page);
    await helpers.fillCustomer(page);
    return page;
  };

  test('Online Payment shows Pay Securely, the lock note and the method labels; no QR / UPI ID / phone', async ({ openSite }) => {
    const page = await start(openSite);
    await expect(page.locator('#submitBtn')).toContainText(/Pay Securely\s*·\s*₹199/);
    await expect(page.locator('#submitBtn use[href="#i-lock"]')).toHaveCount(1);
    await expect(page.locator('#secureNote')).toContainText('Secure payment powered by Razorpay');
    const t = (await page.locator('#drawer').innerText()).replace(/\s+/g, ' ');
    expect(t).toContain('Payment Method');
    expect(t).toContain('Online Payment'); expect(t).toContain('UPI, Cards, Net Banking and supported Wallets');
    expect(t).toContain('Cash on Delivery'); expect(t).toContain('₹30 additional charge');
    expect(t).not.toMatch(/UPI ID|\bQR\b|scan|screenshot|transfer to/i);
    expect(await page.locator('#drawer img').count()).toBe(0);
    expect(await page.content()).not.toMatch(/[\w.-]+@(ybl|okhdfcbank|okaxis|oksbi|paytm|upi)\b/i);
  });

  test('COD stays on the WhatsApp flow even when payments are enabled (₹229, no Razorpay order)', async ({ openSite, api }) => {
    const page = await start(openSite);
    await page.check('input[value="cod"]');
    await expect(page.locator('#submitBtn')).toContainText('Send Order on WhatsApp');
    await expect(page.locator('#tTotal')).toHaveText('₹229');
    await expect(page.locator('#secureNote')).toBeHidden();
    await page.locator('#submitBtn').click();
    expect((await page.evaluate(() => window.__opened))[0]).toMatch(/wa\.me\/916355538898/);
    expect((await api.state()).razorpayOrders).toBe(0);
  });

  test('success: order ref, amount, payment ref; cart cleared only after backend confirmation; server order is paid', async ({ openSite, api }) => {
    const page = await start(openSite);
    await page.evaluate(() => { window.__rzp = 'success'; });
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment successful!');
    const t = (await page.locator('#payPanel').innerText()).replace(/\s+/g, ' ');
    expect(t).toMatch(/RC-[A-Z2-9]{8}/); expect(t).toContain('₹199'); expect(t).toMatch(/pay_/); expect(t).toContain('kitchen will confirm');
    const st = await api.state();
    expect(st.orders.length).toBe(1); expect(st.orders[0].status).toBe('paid'); expect(st.orders[0].amountPaise).toBe(19900);
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('rc_cart_v1'))).items).toEqual([]);
  });

  test('optional WhatsApp message after payment contains the required fields', async ({ openSite }) => {
    const page = await start(openSite, cartOf(2));
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment successful!');
    const href = await page.locator('#payPanel a[href*="wa.me"]').getAttribute('href');
    const msg = decodeURIComponent(href.split('text=')[1]);
    for (const s of ['Order reference:* RC-', 'Dal Baati Royal Thali × 2', 'Amount paid:* ₹398', 'Payment status: Paid', 'Name: Asha Rao', 'Contact number: 9876543210', 'Delivery address: 12 Test Street']) expect(msg).toContain(s);
    await expect(page.locator('#payPanel')).toContainText('does not depend on WhatsApp');
  });

  test('success never depends on WhatsApp opening (window.open blocked)', async ({ openSite }) => {
    const page = await start(openSite);
    await page.evaluate(() => { window.open = () => null; });
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment successful!');
  });

  test('failure: message shown, cart and details kept, nothing marked paid', async ({ openSite, api }) => {
    const page = await start(openSite);
    await page.evaluate(() => { window.__rzp = 'fail'; });
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment was not completed.');
    await expect(page.locator('#payPanel')).toContainText('No order has been placed');
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('rc_cart_v1'))).items.length).toBe(1);
    expect((await api.state()).orders.every((o) => o.status !== 'paid')).toBe(true);
    await page.locator('#payPanel button', { hasText: 'Try again' }).click();
    await expect(page.locator('#fName')).toHaveValue('Asha Rao');
  });

  test('13. cancelled checkout preserves the cart, offers retry or COD, and retry reuses the same order', async ({ openSite, api }) => {
    const page = await start(openSite);
    await page.evaluate(() => { window.__rzp = 'dismiss'; });
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment cancelled');
    await expect(page.locator('#payPanel')).toContainText('Cash on Delivery');
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('rc_cart_v1'))).items.length).toBe(1);
    await page.waitForTimeout(500);
    await page.locator('#payPanel button', { hasText: 'Try again' }).click();
    await page.evaluate(() => { window.__rzp = 'success'; });
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment successful!');
    const st = await api.state();
    expect(st.orders.length).toBe(1); expect(st.razorpayOrders).toBe(1);
  });

  test('14. pending payment stays pending: not marked paid, cart kept, tells the customer not to pay again, then resolves', async ({ openSite, api }) => {
    const page = await start(openSite);
    await page.evaluate(() => { window.__rzp = 'verify-down'; });
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Confirming your payment');
    await expect(page.locator('#payPanel')).toContainText(/do not pay again/i);
    await expect(page.locator('#payPanel')).not.toContainText('Payment successful');
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('rc_cart_v1'))).items.length).toBe(1);
    await expect(page.locator('#payPanel button', { hasText: 'Try again' })).toHaveCount(0);      // no retry until the backend has been asked
    await api.down(false);
    await page.locator('#payPanel button', { hasText: 'Check payment status' }).click();
    await helpers.waitPanel(page, 'Payment successful!');
  });

  test('15. refresh after payment shows the confirmed result from the backend and creates no duplicate order', async ({ openSite, api }) => {
    const page = await start(openSite);
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment successful!');
    await page.reload();
    await helpers.waitPanel(page, 'Payment successful!');
    const st = await api.state();
    expect(st.orders.length).toBe(1); expect(st.razorpayOrders).toBe(1);
    await page.locator('#payPanel button', { hasText: 'Done' }).click();
    expect(await page.evaluate(() => localStorage.getItem('rc_pay_v1'))).toBeNull();
  });

  test('refresh while the payment window is open: backend is asked, never assumed paid', async ({ openSite, api }) => {
    const page = await start(openSite);
    await page.evaluate(() => { window.__rzp = 'hang'; });
    await page.locator('#submitBtn').click();
    await expect(page.locator('#payPanel')).toContainText('Processing your payment...');
    await page.reload();
    await helpers.waitPanel(page, /Confirming your payment/);
    await expect(page.locator('#payPanel')).not.toContainText('Payment successful');
    expect((await api.state()).orders[0].status).not.toBe('paid');
  });

  test('16. repeated clicks create ONE order and open ONE payment window', async ({ openSite, api }) => {
    const page = await start(openSite);
    await page.evaluate(() => { window.__rzp = 'hang'; });
    await page.evaluate(() => { const b = document.querySelector('#submitBtn'); for (let i = 0; i < 6; i++) b.click(); document.querySelector('#checkoutForm').requestSubmit(); });
    await expect(page.locator('#payPanel')).toContainText('Processing your payment...');
    await page.waitForTimeout(800);
    expect((await api.state()).razorpayOrders).toBe(1);
    expect(await page.evaluate(() => window.__rzpOpened)).toBe(1);
    await expect(page.locator('#checkoutForm')).toBeHidden();                            // no edits / second submit while processing
  });

  test('invalid signature from the browser: shown as not completed, order NOT paid', async ({ openSite, api }) => {
    const page = await start(openSite);
    await page.evaluate(() => { window.__rzp = 'bad-sig'; });
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment was not completed.');
    await expect(page.locator('#payPanel')).toContainText('could not verify');
    expect((await api.state()).orders[0].status).not.toBe('paid');
  });

  test('20. a forged success record in browser storage is not believed (backend decides)', async ({ openSite }) => {
    const page = await openSite({ payments: true });
    await page.evaluate(() => localStorage.setItem('rc_pay_v1', JSON.stringify({ ref: 'RC-FAKEFAKE', token: 'f'.repeat(32), stage: 'success', ts: Date.now() })));
    await page.reload();
    await page.waitForTimeout(1000);
    await expect(page.locator('#payPanel')).not.toContainText('Payment successful');
  });

  test('Razorpay amount comes from the server even if the page prices are tampered', async ({ openSite }) => {
    const page = await start(openSite, cartOf(2));
    await page.evaluate(() => { document.querySelectorAll('[data-price]').forEach((e) => e.setAttribute('data-price', '1')); window.__rzp = 'hang'; });
    await page.locator('#submitBtn').click();
    await page.waitForFunction(() => window.__rzpOpts);
    expect(await page.evaluate(() => window.__rzpOpts.amount)).toBe(39800);
  });

  test('payment service unreachable at checkout: clear message, nothing charged, cart kept', async ({ openSite }) => {
    const page = await start(openSite);
    await page.route('**/api/orders', (r) => r.abort());
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment was not completed.');
    await expect(page.locator('#payPanel')).toContainText('Nothing was charged');
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('rc_cart_v1'))).items.length).toBe(1);
  });

  test('Razorpay Checkout script fails to load: clear message, nothing charged', async ({ openSite }) => {
    const page = await start(openSite);
    await page.unroute('https://checkout.razorpay.com/**');
    await page.route('https://checkout.razorpay.com/**', (r) => r.abort());
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'could not load');
  });

  test('browser storage holds no secrets, signatures or personal data for payments', async ({ openSite }) => {
    const page = await start(openSite);
    await page.locator('#submitBtn').click();
    await helpers.waitPanel(page, 'Payment successful!');
    const dump = await page.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage));
    expect(dump).not.toMatch(/secret|signature|Asha|9876543210|Whitefield|Test Street/i);
  });

  test('payments disabled by default: site behaves as the honest WhatsApp flow (no Razorpay loaded)', async ({ openSite }) => {
    const page = await openSite({ cart: cartOf(1) });
    await helpers.openDrawer(page);
    await expect(page.locator('#submitBtn')).toContainText('Send Order on WhatsApp');
    await expect(page.locator('#secureNote')).toBeHidden();
    expect(await page.evaluate(() => !!window.Razorpay)).toBe(false);
  });
});
