// Shared Playwright fixtures: a page wired to the mock payments service, a stubbed Razorpay Checkout window,
// a captured analytics layer, and helpers. Nothing here reaches the internet, WhatsApp or Razorpay.
const base = require('@playwright/test');
const { customer } = require('../fixtures/orders.js');

const API = 'http://localhost:4787';

// Stand-in for https://checkout.razorpay.com/v1/checkout.js. window.__rzp selects the scenario.
const CHECKOUT_STUB = `
window.Razorpay=function(o){this.o=o;this.h={};window.__rzpOpts=o;};
Razorpay.prototype.on=function(e,f){this.h[e]=f};
Razorpay.prototype.open=function(){var o=this.o,self=this,mode=window.__rzp||'success';window.__rzpOpened=(window.__rzpOpened||0)+1;
 setTimeout(async function(){
  if(mode==='hang') return;
  if(mode==='dismiss') return o.modal.ondismiss();
  if(mode==='fail'){ self.h['payment.failed']&&self.h['payment.failed']({error:{}}); return o.modal.ondismiss(); }
  var j=await (await fetch('${API}/__pay?order='+o.order_id+(mode==='authorized'?'&status=authorized':''))).json();
  if(mode==='verify-down') await fetch('${API}/__down?v=1');
  if(mode==='bad-sig') j.razorpay_signature='0'.repeat(64);
  o.handler(j);
 },60)};`;

exports.test = base.test.extend({
  api: async ({}, use) => {
    const call = (p) => fetch(API + p).then((r) => r.json());
    await call('/__reset');
    await use({
      url: API,
      reset: () => call('/__reset'),
      down: (v) => call('/__down?v=' + (v ? 1 : 0)),
      state: () => call('/__state'),
      pay: (order, q = '') => call('/__pay?order=' + order + q),
      webhook: (body) => fetch(API + '/__webhook', { method: 'POST', body: JSON.stringify(body) }).then((r) => r.json())
    });
  },

  // opts: { payments: true|false (point the site at the mock Worker), cart: {items,payment}|null }
  openSite: async ({ page, api }, use) => {
    await use(async (opts = {}) => {
      const o = Object.assign({ payments: false, cart: null, path: '/index.html', base: '' }, opts);
      await page.route('**/js/config.js', async (route) => {
        const r = await route.fetch(); let t = await r.text();
        if (o.payments) t = t.replace("paymentApi: ''", "paymentApi: '" + API + "'");
        await route.fulfill({ response: r, body: t });
      });
      await page.route('https://checkout.razorpay.com/**', (route) => route.fulfill({ contentType: 'application/javascript', body: CHECKOUT_STUB }));
      await page.route(/^https?:\/\/(fonts\.(googleapis|gstatic)\.com|wa\.me|www\.googletagmanager\.com)/, (route) => route.abort());
      await page.addInitScript((cart) => {
        window.__ev = [];                                                   // mocked analytics layer
        window.gtag = function () { window.__ev.push([].slice.call(arguments).slice(1)); };
        window.__opened = [];                                               // WhatsApp links are captured, never opened
        window.open = function (u) { window.__opened.push(String(u)); return { opener: null }; };
        if (cart && !localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('rc_cart_v1', JSON.stringify(cart)); }
      }, o.cart);
      await page.goto(o.base + o.path);
      return page;
    });
  }
});
exports.expect = base.expect;
exports.API = API;
exports.PHOTO_SITE = 'http://localhost:4174';

const CART1 = { items: [{ id: 'royal-thali', qty: 1 }], payment: 'online' };
exports.cartOf = (qty, payment = 'online') => ({ items: [{ id: 'royal-thali', qty }], payment });
exports.CART1 = CART1;

exports.helpers = {
  openDrawer: async (page) => {
    if ((await page.locator('#drawer').getAttribute('aria-hidden')) !== 'false') await page.locator('#cartBtn').click();
    await base.expect(page.locator('#drawer')).toHaveAttribute('aria-hidden', 'false');
  },
  fillCustomer: async (page, over = {}) => {
    const c = customer(over);
    await page.fill('#fName', c.name); await page.fill('#fPhone', c.phone); await page.fill('#fAddress', c.address);
    if (c.landmark) await page.fill('#fLandmark', c.landmark);
    if (c.areaConfirmed) await page.check('#fArea');
  },
  events: (page) => page.evaluate(() => window.__ev.map((e) => e[0])),
  eventData: (page, name) => page.evaluate((n) => window.__ev.filter((e) => e[0] === n).map((e) => e[1]), name),
  scrollAll: (page) => page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 350) { window.scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 50)); } window.scrollTo({ top: 0, behavior: 'instant' }); }),
  waitPanel: (page, re) => base.expect(page.locator('#payPanel')).toContainText(re, { timeout: 10000 })
};
