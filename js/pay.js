/* Rasodu Chulha — secure online payment (Razorpay Standard Checkout).
 *
 * This file only talks to OUR payments service (RC_CONFIG.paymentApi) and opens Razorpay's own payment window.
 * It never sees card / UPI / bank details and it never decides that an order is paid:
 * "paid" is shown only when the payments service says so after verifying the signature with Razorpay.
 * When RC_CONFIG.paymentApi is empty, this file does nothing and the site keeps its WhatsApp order flow.
 */
(function () {
  'use strict';
  var CFG = window.RC_CONFIG || {};
  var API = String(CFG.paymentApi || '').replace(/\/+$/, '');
  var A = window.RC_APP;
  if (!API || !A) { window.RC_PAY = { enabled: function () { return false; }, intercept: function () { return false; }, sync: function () {} }; return; }

  var CHECKOUT_URL = CFG.razorpayCheckoutUrl || 'https://checkout.razorpay.com/v1/checkout.js';
  var METHODS = CFG.onlineMethodsLabel || 'UPI, Cards, Net Banking and supported Wallets';
  var KEY = 'rc_pay_v1';
  var MAX_AGE = 24 * 3600 * 1000;
  var $ = A.$, rupee = A.rupee;

  var state = 'idle';          // idle | creating | checkout | verifying | pending | success | failed | cancelled
  var rec = null;              // { ref, token, idemKey, hash, stage, ts }  — NO personal data is stored here
  var order = null;            // last order returned by the service (kept in memory only)
  var summary = null;          // paid summary from the service (memory only)
  var info = {};               // small bits for the panel (amount, paymentId, message)
  var pollTimer = null, polls = 0;
  var orig = null;             // original WhatsApp-flow texts, restored for Cash on Delivery

  /* ---------------- tiny storage helpers (no personal data) ---------------- */
  function load() {
    try {
      var r = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (r && (r.ref || r.idemKey) && Date.now() - (r.ts || 0) < MAX_AGE) return r;
    } catch (e) { /* ignore */ }
    return null;
  }
  function save() { try { if (rec) { rec.ts = rec.ts || Date.now(); localStorage.setItem(KEY, JSON.stringify(rec)); } } catch (e) { /* ignore */ } }
  function forget() { rec = null; order = null; summary = null; info = {}; try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

  // Small non-cryptographic digest (cyrb53): only used to notice that the order changed between attempts.
  function digest(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0; i < str.length; i++) { var ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }

  function newKey() {
    var a = new Uint8Array(16);
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256); }
    return 'k' + Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }

  /* ---------------- network ---------------- */
  function api(method, path, body) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
    return fetch(API + path, {
      method: method, mode: 'cors', credentials: 'omit', cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl ? ctl.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () { return {}; }).then(function (data) { return { status: res.status, data: data || {} }; });
    }, function (err) { clearTimeout(timer); throw err; });
  }

  function loadCheckout() {
    return new Promise(function (resolve, reject) {
      if (window.Razorpay) return resolve();
      var s = document.createElement('script');
      var t = setTimeout(function () { s.remove(); reject(new Error('timeout')); }, 15000);
      s.src = CHECKOUT_URL; s.async = true;
      s.onload = function () { clearTimeout(t); window.Razorpay ? resolve() : reject(new Error('missing')); };
      s.onerror = function () { clearTimeout(t); s.remove(); reject(new Error('load')); };
      document.head.appendChild(s);
    });
  }

  /* ---------------- panel ---------------- */
  var panel = $('#payPanel');
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function btn(label, cls, fn) { var b = el('button', 'btn ' + cls + ' btn--block', label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function row(k, v) { var d = el('div'); d.appendChild(el('span', null, k)); d.appendChild(el('span', 'mono', v)); return d; }

  function setState(next) {
    state = next;
    if (rec) { rec.stage = next; save(); }
    draw();
    A.sync();
    if (panel && !panel.hidden) { var h = panel.querySelector('h3'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: false }); } }
  }

  function draw() {
    if (!panel) return;
    panel.innerHTML = '';
    panel.className = 'paypanel paypanel--' + state;
    panel.hidden = state === 'idle';
    panel.removeAttribute('role');
    var h, p;
    if (state === 'idle') return;

    if (state === 'creating' || state === 'checkout' || state === 'verifying') {
      panel.setAttribute('role', 'status');
      panel.appendChild(el('span', 'spinner'));
      panel.lastChild.setAttribute('aria-hidden', 'true');
      panel.appendChild(el('h3', null, 'Processing your payment...'));
      panel.appendChild(el('p', null, state === 'checkout' ? 'Complete your payment in the secure Razorpay window. Please do not close or refresh this page.' : 'Please do not close or refresh this page, and do not press Pay again.'));
      return;
    }

    if (state === 'pending') {
      panel.setAttribute('role', 'status');
      panel.appendChild(el('h3', null, 'Confirming your payment'));
      panel.appendChild(el('p', null, info.message || 'We have not received confirmation of your payment yet. This can take a minute. Please do not pay again until we confirm.'));
      if (rec) panel.appendChild(row('Order reference', rec.ref));
      var b = btn('Check payment status', 'btn--primary', function () { b.disabled = true; check(true); });
      panel.appendChild(b);
      if (info.canRetry) panel.appendChild(btn('Payment not taken? Try again', 'btn--ghost', function () { goIdle(); }));
      panel.appendChild(el('p', 'fine', 'If money was deducted and this does not update, message us on WhatsApp with the order reference above. Do not pay a second time.'));
      return;
    }

    if (state === 'success') {
      panel.setAttribute('role', 'status');
      var ok = el('span', 'tick'); ok.setAttribute('aria-hidden', 'true'); ok.textContent = '✓';
      panel.appendChild(ok);
      panel.appendChild(el('h3', null, 'Payment successful!'));
      var dl = el('div', 'paydl');
      dl.appendChild(row('Order reference', rec ? rec.ref : ''));
      dl.appendChild(row('Amount paid', rupee((info.amount || 0) / 100)));
      if (info.paymentId) dl.appendChild(row('Payment reference', info.paymentId));
      panel.appendChild(dl);
      panel.appendChild(el('p', null, 'Thank you! Your payment is confirmed. Our kitchen will confirm your delivery details shortly.'));
      if (summary) {
        var wa = el('a', 'btn btn--wa btn--block', 'Send order details on WhatsApp (optional)');
        wa.href = A.waUrl(paidMessage()); wa.target = '_blank'; wa.rel = 'noopener';
        wa.addEventListener('click', function () { A.track('whatsapp_click', { source: 'paid_order' }); });
        panel.appendChild(wa);
        panel.appendChild(el('p', 'fine', 'Optional. Your payment is already complete and does not depend on WhatsApp.'));
      }
      panel.appendChild(btn('Done', 'btn--ghost', function () { forget(); goIdle(); }));
      return;
    }

    if (state === 'failed' || state === 'cancelled') {
      panel.setAttribute('role', 'alert');
      panel.appendChild(el('h3', null, state === 'failed' ? 'Payment was not completed.' : 'Payment cancelled'));
      p = el('p', null, info.message || (state === 'failed'
        ? 'No order has been placed. Your cart and details are saved, so you can safely try again.'
        : 'You closed the payment window. No payment was taken and your cart is saved. You can try again, or choose Cash on Delivery.'));
      panel.appendChild(p);
      if (rec && info.showRef) panel.appendChild(row('Reference', rec.ref));
      panel.appendChild(btn('Try again', 'btn--primary', function () { goIdle(); var s = $('#submitBtn'); if (s) s.focus(); }));
      panel.appendChild(btn('Choose Cash on Delivery', 'btn--ghost', function () { goIdle(); A.setPayment('cod'); }));
    }
  }

  function goIdle() { stopPoll(); info = {}; if (state !== 'idle') { state = 'idle'; draw(); } A.sync(); }

  function paidMessage() {
    var c = summary.customer, L = [];
    L.push('Hello Rasodu Chulha! I have paid for my order online.');
    L.push('');
    L.push('*Order reference:* ' + rec.ref);
    L.push('*Items*');
    summary.items.forEach(function (i, n) { L.push((n + 1) + '. ' + i.name + ' × ' + i.qty); });
    L.push('');
    L.push('*Amount paid:* ' + rupee((info.amount || 0) / 100));
    L.push('*Payment status: Paid*');
    if (info.paymentId) L.push('Payment reference: ' + info.paymentId);
    L.push('');
    L.push('Name: ' + c.name);
    L.push('Contact number: ' + c.phone);
    L.push('Delivery address: ' + c.address);
    if (c.landmark) L.push('Landmark: ' + c.landmark);
    if (c.meal) L.push('Meal preference: ' + c.meal);
    if (c.date) L.push('Preferred delivery date: ' + c.date);
    if (c.time) L.push('Preferred delivery time: ' + c.time);
    if (c.notes) L.push('Delivery instructions: ' + c.notes);
    return L.join('\n');
  }

  /* GA4 `purchase`: only after the SERVER says paid, once per order reference (survives refreshes / repeated checks).
   * The value is the verified amount; no name, phone or address is ever sent. */
  function trackPurchase(d) {
    if (!rec || !rec.ref) return;
    var done = [];
    try { done = JSON.parse(localStorage.getItem('rc_purchased_v1') || '[]'); } catch (e) { done = []; }
    if (done.indexOf(rec.ref) !== -1) return;
    done.push(rec.ref);
    try { localStorage.setItem('rc_purchased_v1', JSON.stringify(done.slice(-20))); } catch (e) { /* ignore */ }
    var items = (d.summary && d.summary.items || []).map(function (i) { return { item_name: i.name, quantity: i.qty }; });
    A.track('purchase', { transaction_id: rec.ref, value: (d.amount || 0) / 100, currency: 'INR', payment_type: 'online', items: items });
  }
  function trackFailed(reason) { A.track('payment_failed', { reason: reason, transaction_id: rec && rec.ref }); }

  /* ---------------- outcome handling: ONLY the service's answer counts ---------------- */
  function applyServer(d, httpStatus) {
    info.amount = d.amount || info.amount;
    if (d.status === 'paid') {
      info.paymentId = d.paymentId; summary = d.summary || null; stopPoll();
      A.clearCart();                                   // cart is cleared only after the backend confirms payment
      trackPurchase(d);
      setState('success');
      return 'paid';
    }
    if (d.status === 'payment_failed') { stopPoll(); info.message = ''; trackFailed('declined'); setState('failed'); return 'failed'; }
    if (httpStatus === 202 || d.status === 'pending') { return 'pending'; }
    return 'created';
  }

  function toPending(message) {
    info.message = message || ''; info.canRetry = false;
    setState('pending');
    startPoll();
  }

  function startPoll() {
    stopPoll(); polls = 0;
    pollTimer = setInterval(function () { polls++; if (polls > 12) { stopPoll(); return; } check(false); }, 5000);
  }
  function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }

  /* Ask the service what it knows. `manual` = the customer pressed "Check payment status". */
  function check(manual) {
    if (!rec) return Promise.resolve();
    return api('GET', '/api/orders/' + encodeURIComponent(rec.ref) + '/status?token=' + encodeURIComponent(rec.token)).then(function (r) {
      if (r.status === 403 || r.status === 404) { forget(); goIdle(); return; }
      var out = applyServer(r.data, r.status);
      if (out === 'created') {                        // the service has no payment for this order: safe to retry
        if (state === 'pending') {
          stopPoll(); info.canRetry = true;
          info.message = 'We have not received a payment for this order. If you were charged, wait a minute and check again; otherwise you can safely try again.';
          setState('pending');
        }
      }
    }, function () {
      if (manual) { info.message = 'We could not reach the payment service. Please check your connection and try again. Do not pay again yet.'; if (state !== 'pending') { setState('pending'); } else { draw(); } }
    });
  }

  /* ---------------- the payment flow ---------------- */
  var busy = false;
  function intercept(c) {
    if (!enabled() || A.getPayment() !== 'online') return false;
    if (busy || ['creating', 'checkout', 'verifying', 'pending'].indexOf(state) !== -1) return true;   // duplicate click: ignore
    start(c);
    return true;
  }
  function enabled() { return true; }

  function start(c) {
    var items = A.getCart().map(function (i) { return { id: i.id, qty: i.qty }; });
    var body = {
      payment: 'online', items: items,
      customer: { name: c.name, phone: c.phone, address: c.address, landmark: c.landmark, meal: c.meal, date: c.date, time: c.time, notes: c.notes, areaConfirmed: true }
    };
    var hash = digest(JSON.stringify([body.items, body.customer]));   // a digest, so no personal data is kept in storage
    var fresh = load();
    if (fresh && fresh.hash === hash && fresh.idemKey && fresh.stage !== 'success') rec = fresh;
    else rec = { idemKey: fresh && fresh.hash === hash && fresh.idemKey ? fresh.idemKey : newKey(), hash: hash };
    body.idempotencyKey = rec.idemKey;

    busy = true;
    A.track('add_payment_info', { currency: 'INR', value: A.totals().total, payment_type: 'online', items: A.gaItems() });
    setState('creating');
    api('POST', '/api/orders', body).then(function (r) {
      var d = r.data;
      if (r.status === 400 && d.error === 'invalid_order') { throw fail('Some details need fixing. Please check your cart and delivery details and try again.'); }
      if (r.status === 409) { rec.idemKey = newKey(); throw fail('Your order changed while submitting. Please press Pay Securely again.'); }
      if (r.status === 429) { throw fail('Too many attempts. Please wait a minute and try again.'); }
      if (r.status !== 200 && r.status !== 201) { throw fail('We could not start the payment. Nothing was charged. Please try again in a moment.'); }
      order = d; rec.ref = d.orderRef; rec.token = d.token; rec.amount = d.amount; save();
      info.amount = d.amount;
      if (d.status === 'paid') { check(false); return null; }
      return loadCheckout().then(function () { return d; }, function () { throw fail('The secure payment window could not load. Nothing was charged. Please check your connection and try again.'); });
    }).then(function (d) {
      if (d) openCheckout(d, c);
    }).catch(function (e) {
      busy = false;
      if (e && e.rcFail) { info.message = e.message; setState('failed'); return; }
      info.message = 'We could not reach the payment service. Nothing was charged. Please check your connection and try again.';
      setState('failed');
    });
  }
  function fail(msg) { var e = new Error(msg); e.rcFail = true; return e; }

  function openCheckout(d, c) {
    var sawFailure = false, settled = false;
    var rzp;
    try {
      rzp = new window.Razorpay({
        key: d.keyId, amount: d.amount, currency: d.currency, name: d.name || 'Rasodu Chulha', description: d.description,
        order_id: d.razorpayOrderId,
        prefill: { name: c.name, contact: '+91' + c.phone },
        theme: { color: '#9E472D' },
        modal: {
          confirm_close: true, escape: true,
          ondismiss: function () {
            if (settled) return;
            settled = true; busy = false;
            info.message = '';
            if (sawFailure) { trackFailed('declined'); setState('failed'); return; }
            setState('cancelled');
            check(false);                              // quiet check in case the payment went through as the window closed
          }
        },
        handler: function (resp) {
          settled = true;
          busy = true; setState('verifying');
          api('POST', '/api/payments/verify', {
            orderRef: rec.ref, token: rec.token,
            razorpay_order_id: resp.razorpay_order_id, razorpay_payment_id: resp.razorpay_payment_id, razorpay_signature: resp.razorpay_signature
          }).then(function (r) {
            busy = false;
            if (r.status === 400 && r.data.error === 'invalid_signature') {
              info.message = 'We could not verify this payment, so the order has not been placed. If money was deducted, it will normally be refunded by your bank; message us on WhatsApp with the reference below.';
              info.showRef = true; trackFailed('verification_failed'); setState('failed'); return;
            }
            var out = applyServer(r.data, r.status);
            if (out === 'pending') toPending('Your payment is being confirmed by the bank. Please do not pay again.');
            else if (out === 'created') toPending('We are still confirming your payment. Please do not pay again.');
          }, function () {
            busy = false;
            toPending('We could not reach our server to confirm your payment. It may still have gone through. Please do not pay again; check the status below.');
          });
        }
      });
      rzp.on('payment.failed', function () { sawFailure = true; });     // the window stays open so the customer can retry inside it
      setState('checkout');
      rzp.open();
    } catch (e) {
      busy = false; info.message = 'The secure payment window could not open. Nothing was charged. Please try again.'; setState('failed');
    }
  }

  /* ---------------- UI sync (called by app.js after every render) ---------------- */
  var holdStates = ['creating', 'checkout', 'verifying', 'pending', 'success'];
  function sync() {
    var form = $('#checkoutForm'), empty = $('#cartEmpty');
    if (holdStates.indexOf(state) !== -1) { if (form) form.hidden = true; if (empty) empty.hidden = true; return; }
    var hasItems = A.getCart().length > 0;                   // leaving a hold state: restore the normal drawer view
    if (form) form.hidden = !hasItems;
    if (empty) empty.hidden = hasItems;
    if (!form || form.hidden) return;
    var online = A.getPayment() === 'online';
    var sb = $('#submitBtn'), fine = $('#payFine'), secure = $('#secureNote'), note = $('#tNote');
    if (!orig) orig = { sb: sb.innerHTML, fine: fine ? fine.innerHTML : '', note: note ? note.textContent : '', cls: sb.className };
    if (online) {
      sb.className = 'btn btn--pay btn--block';
      sb.innerHTML = '<svg aria-hidden="true"><use href="#i-lock"/></svg>Pay Securely · ' + rupee(A.totals().total);
      if (fine) fine.innerHTML = '<strong>Your order is confirmed once payment is verified.</strong> You pay on Razorpay’s secure page. We never see or store your card, UPI or bank details.';
      if (note) note.textContent = 'You will complete payment in a secure Razorpay window.';
      if (secure) secure.hidden = false;
    } else {
      sb.className = orig.cls; sb.innerHTML = orig.sb;
      if (fine) fine.innerHTML = orig.fine;
      if (note) note.textContent = orig.note;
      if (secure) secure.hidden = true;
    }
  }

  function initLabels() {
    var on = document.querySelector('input[name="payment"][value="online"] ~ span'), cod = document.querySelector('input[name="payment"][value="cod"] ~ span');
    var lg = document.querySelector('#checkoutForm .fieldset legend');
    if (lg) lg.textContent = 'Payment Method';
    if (on) { on.querySelector('b').textContent = 'Online Payment'; on.querySelector('small').textContent = METHODS + '. No COD charge.'; }
    if (cod) { cod.querySelector('b').textContent = 'Cash on Delivery'; cod.querySelector('small').textContent = '₹30 additional charge, added once per order. Pay when your food arrives. Order is sent on WhatsApp.'; }
  }

  /* ---------------- startup: recover after refresh / returning ---------------- */
  initLabels();
  rec = load();
  if (rec && rec.ref && rec.token && rec.stage && rec.stage !== 'idle' && rec.stage !== 'failed') {
    info.message = 'Checking the status of your payment…';
    state = rec.stage === 'success' ? 'verifying' : 'pending';
    draw(); A.sync();
    A.openCart();
    check(true).then(function () { if (state === 'verifying') { state = 'pending'; draw(); A.sync(); } });
    if (state === 'pending') startPoll();
  }

  window.RC_PAY = { enabled: enabled, intercept: intercept, sync: sync };
  A.sync();
})();
