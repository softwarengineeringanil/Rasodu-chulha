/* Rasodu Chulha — pure pricing, cart and validation logic (no DOM, no storage).
 * Loaded by the browser (window.RC_CORE) and by the unit tests (require). All money is INTEGER PAISE,
 * so there is no floating-point rounding. The payments Worker re-implements the same rules on the server
 * (payments/worker/src/validate.js) and never trusts these numbers. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RC_CORE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var DEFAULT_MAX_QTY = 20;
  var DEFAULT_COD_PAISE = 3000;

  function isQty(q, max) { return typeof q === 'number' && Number.isInteger(q) && q >= 1 && q <= (max || DEFAULT_MAX_QTY); }
  function clampQty(q, max) { return Math.max(1, Math.min(max || DEFAULT_MAX_QTY, Math.floor(Number(q)) || 1)); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  /* catalogue: { id: { name, pricePaise } }.  lines: [{ id, qty }].  payment: 'online' | 'cod'. */
  function priceOrder(lines, payment, catalogue, opts) {
    opts = opts || {};
    var max = opts.maxQty || DEFAULT_MAX_QTY, codPaise = opts.codPaise == null ? DEFAULT_COD_PAISE : opts.codPaise;
    var errors = [], out = [], subtotal = 0;
    if (payment !== 'online' && payment !== 'cod') errors.push('payment');
    if (!Array.isArray(lines) || lines.length === 0) errors.push('items');
    (Array.isArray(lines) ? lines : []).forEach(function (l) {
      if (!l || typeof l.id !== 'string' || !has(catalogue || {}, l.id)) { errors.push('item_unknown'); return; }
      var p = catalogue[l.id].pricePaise;
      if (!Number.isInteger(p) || p <= 0) { errors.push('item_price'); return; }   // unconfirmed / unknown price: never payable
      if (!isQty(l.qty, max)) { errors.push('item_qty'); return; }
      out.push({ id: l.id, name: catalogue[l.id].name, qty: l.qty, unitPaise: p, linePaise: p * l.qty });
      subtotal += p * l.qty;
    });
    var cod = (payment === 'cod' && subtotal > 0) ? codPaise : 0;        // ONCE per order, never per item or quantity
    var uniq = errors.filter(function (e, i) { return errors.indexOf(e) === i; });
    return { ok: uniq.length === 0, errors: uniq, lines: out, subtotalPaise: subtotal, codPaise: cod, totalPaise: subtotal + cod, count: out.reduce(function (s, l) { return s + l.qty; }, 0) };
  }

  /* Cart helpers return NEW arrays (never mutate). */
  function addItem(cart, id, qty, catalogue, max) {
    if (!has(catalogue || {}, id)) return cart.slice();
    var q = clampQty(qty, max), found = false;
    var next = cart.map(function (l) { if (l.id !== id) return l; found = true; return { id: id, qty: Math.min(max || DEFAULT_MAX_QTY, l.qty + q) }; });
    if (!found) next.push({ id: id, qty: q });
    return next;
  }
  function setQty(cart, id, qty, max) { return cart.map(function (l) { return l.id === id ? { id: id, qty: clampQty(qty, max) } : { id: l.id, qty: l.qty }; }); }
  function removeItem(cart, id) { return cart.filter(function (l) { return l.id !== id; }); }

  /* Restore a cart from localStorage text. Anything invalid is dropped; bad JSON gives an empty cart. */
  function parseStoredCart(text, catalogue, max) {
    var res = { items: [], payment: 'online' };
    try {
      var raw = JSON.parse(text || '{}');
      if (!raw || typeof raw !== 'object') return res;
      if (raw.payment === 'cod' || raw.payment === 'online') res.payment = raw.payment;
      if (Array.isArray(raw.items)) {
        raw.items.forEach(function (i) {
          if (i && typeof i.id === 'string' && has(catalogue || {}, i.id) && isQty(i.qty, max) && !res.items.some(function (x) { return x.id === i.id; })) res.items.push({ id: i.id, qty: i.qty });
        });
      }
    } catch (e) { /* corrupt storage → empty cart */ }
    return res;
  }

  function normalisePhone(raw) {
    var d = String(raw == null ? '' : raw).replace(/[\s\-().]/g, '');
    if (d.indexOf('+91') === 0) d = d.slice(3);
    else if (/^91\d{10}$/.test(d)) d = d.slice(2);
    else if (/^0\d{10}$/.test(d)) d = d.slice(1);
    return d;
  }

  function validateCustomer(c) {
    c = c || {};
    var errors = {}, name = String(c.name || '').trim(), phone = normalisePhone(c.phone), address = String(c.address || '').trim();
    if (name.length < 2) errors.name = 'Please enter your name.';
    if (!/^[6-9]\d{9}$/.test(phone)) errors.phone = 'Please enter a valid 10-digit Indian mobile number.';
    if (address.length < 8) errors.address = 'Please enter your full delivery address.';
    if (c.areaConfirmed !== true) errors.area = 'Please confirm your delivery address is in Whitefield, Bengaluru.';
    return { ok: Object.keys(errors).length === 0, errors: errors, name: name, phone: phone, address: address };
  }

  /* Whole-order check used before checkout: payment chosen, cart valid, customer valid. */
  function validateCheckout(input, catalogue, opts) {
    var p = priceOrder(input.items, input.payment, catalogue, opts), c = validateCustomer(input.customer);
    return { ok: p.ok && c.ok, pricing: p, customer: c };
  }

  function formatRupees(paise) { var r = paise / 100; return '₹' + (Number.isInteger(r) ? r : r.toFixed(2)).toLocaleString('en-IN'); }

  return { priceOrder: priceOrder, addItem: addItem, setQty: setQty, removeItem: removeItem, parseStoredCart: parseStoredCart,
           normalisePhone: normalisePhone, validateCustomer: validateCustomer, validateCheckout: validateCheckout, clampQty: clampQty, isQty: isQty, formatRupees: formatRupees };
});
