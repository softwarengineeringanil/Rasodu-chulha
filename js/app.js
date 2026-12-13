/* Rasodu Chulha — cart, checkout and WhatsApp ordering.
 *
 * Progressive enhancement: the full menu is plain HTML, so it is never empty.
 * This script only adds the cart, the checkout drawer and small UI behaviour.
 * Product data lives in the HTML: <article data-product data-id data-name data-price>.
 */
(function () {
  'use strict';

  /* ---------------- Config (edit js/config.js, not this file) ---------------- */
  var CONFIG = Object.assign({ storageKey: 'rc_cart_v1', maxQty: 20, codCharge: 30, deliveryArea: 'Whitefield, Bengaluru', trialPrice: null }, window.RC_CONFIG || {});

  /* ---------------- Helpers ---------------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var CORE = window.RC_CORE;   // js/core.js: pure pricing / cart / validation logic (unit-tested)
  var rupee = function (n) { return '₹' + Number(n).toLocaleString('en-IN'); };

  /* ---------------- Analytics (no personal data is ever sent) ---------------- */
  (function loadAnalytics() {
    if (!CONFIG.gaMeasurementId || window.gtag) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(CONFIG.gaMeasurementId);
    document.head.appendChild(s);
    window.gtag('js', new Date());
    window.gtag('config', CONFIG.gaMeasurementId, { anonymize_ip: true });
  })();
  function track(name, params) {
    try { if (typeof window.gtag === 'function') window.gtag('event', name, params || {}); } catch (e) { /* ignore */ }
  }
  // GA4 ecommerce "items" (product ids/names/prices only; never customer details).
  function gaItems(lines) {
    return (lines || cart).map(function (i) {
      var p = products[i.id];
      return { item_id: i.id, item_name: p.name, price: p.price, quantity: i.qty || 1, item_category: 'Rajasthani Signature' };
    });
  }
  // Old data-track names -> GA4 recommended / consistent names. Returns null for events fired elsewhere.
  function legacyEvent(name, label) {
    switch (name) {
      case 'menu_enquiry_click': return ['whatsapp_click', { source: 'menu_enquiry', item_id: label }];
      case 'whatsapp_general_click': return ['whatsapp_click', { source: 'general' }];
      case 'meal_plan_enquiry_click': return ['meal_plan_enquiry', { plan: label }];
      case 'trial_enquiry_click': return ['trial_enquiry', { trial: label }];
      case 'signature_order_click': return null;      // add_to_cart already records this
      default: return [name, label ? { label: label } : {}];
    }
  }

  /* ---------------- Products (read from the HTML) ---------------- */
  var products = {};
  $$('[data-product]').forEach(function (el) {
    var price = parseInt(el.getAttribute('data-price'), 10);
    if (!el.dataset.id || !(price > 0)) return;
    products[el.dataset.id] = { id: el.dataset.id, name: el.dataset.name, price: price };
  });

  /* ---------------- State ---------------- */
  var cart = [];            // [{id, qty}]
  var payment = 'online';   // 'online' | 'cod'
  var lastMessage = '';
  var checkoutStarted = false;

  function catalogue() {
    var c = {};
    Object.keys(products).forEach(function (id) { c[id] = { name: products[id].name, pricePaise: products[id].price * 100 }; });
    return c;
  }
  function loadCart() {
    var text = null;
    try { text = localStorage.getItem(CONFIG.storageKey); } catch (e) { /* storage unavailable */ }
    var r = CORE.parseStoredCart(text, catalogue(), CONFIG.maxQty);
    cart = r.items; payment = r.payment;
  }
  function saveCart() {
    try { localStorage.setItem(CONFIG.storageKey, JSON.stringify({ items: cart, payment: payment })); } catch (e) { /* storage unavailable */ }
  }

  /* ---------------- Totals ---------------- */
  // The COD charge is added ONCE PER ORDER (never per item) and only for Cash on Delivery.
  function totals() {
    var r = CORE.priceOrder(cart, payment, catalogue(), { maxQty: CONFIG.maxQty, codPaise: CONFIG.codCharge * 100 });
    return { subtotal: r.subtotalPaise / 100, cod: r.codPaise / 100, total: r.totalPaise / 100, count: r.count };
  }

  /* ---------------- Cart actions ---------------- */
  function clampQty(q) { return CORE.clampQty(q, CONFIG.maxQty); }

  function addToCart(id, qty) {
    if (!products[id]) return;
    qty = clampQty(qty);
    var line = cart.filter(function (i) { return i.id === id; })[0];
    if (line) line.qty = Math.min(CONFIG.maxQty, line.qty + qty);
    else cart.push({ id: id, qty: qty });
    afterChange();
    track('add_to_cart', { currency: 'INR', value: products[id].price * qty, items: gaItems([{ id: id, qty: qty }]) });
    toast(products[id].name + ' added to cart');
  }
  function setQty(id, qty) {
    var line = cart.filter(function (i) { return i.id === id; })[0];
    if (!line) return;
    line.qty = clampQty(qty);
    afterChange();
  }
  function removeItem(id) {
    var gone = cart.filter(function (i) { return i.id === id; });
    if (gone.length) track('remove_from_cart', { currency: 'INR', value: products[id].price * gone[0].qty, items: gaItems(gone) });
    cart = cart.filter(function (i) { return i.id !== id; });
    afterChange();
  }
  function clearCart() {
    cart = [];
    afterChange();
  }
  function afterChange() {
    hide($('#sent'));
    saveCart();
    render();
  }

  /* ---------------- Rendering ---------------- */
  function hide(el) { if (el) el.hidden = true; }
  function show(el) { if (el) el.hidden = false; }

  function render() {
    var t = totals();

    // header badge + mobile bar
    var badge = $('#cartCount');
    badge.textContent = t.count;
    badge.hidden = t.count === 0;
    $('#cartBtn').setAttribute('aria-label', t.count ? 'Open cart, ' + t.count + (t.count === 1 ? ' item' : ' items') : 'Open cart');
    var mb = $('#mbarCart');
    mb.setAttribute('data-action', t.count ? 'open-cart' : 'order-now');
    mb.textContent = t.count ? 'View Cart · ' + t.count + (t.count === 1 ? ' item' : ' items') + ' · ' + rupee(t.subtotal) : 'Order Now';

    // drawer
    var empty = cart.length === 0;
    $('#cartEmpty').hidden = !empty;
    $('#checkoutForm').hidden = empty;
    if (empty) { paySync(); return; }

    var list = $('#cartItems');
    list.innerHTML = '';
    cart.forEach(function (i) {
      var p = products[i.id];
      var div = document.createElement('div');
      div.className = 'cart-item';
      div.setAttribute('data-line', i.id);
      div.innerHTML =
        '<div class="cart-item__top"><div><div class="cart-item__name"></div><div class="cart-item__unit"></div></div><div class="cart-item__total"></div></div>' +
        '<div class="cart-item__bot"><div class="qty qty--sm" role="group">' +
        '<button type="button" data-line-qty="-1">−</button><output aria-live="polite"></output><button type="button" data-line-qty="1">+</button></div>' +
        '<button type="button" class="link-btn" data-line-remove>Remove</button></div>';
      $('.cart-item__name', div).textContent = p.name;
      $('.cart-item__unit', div).textContent = rupee(p.price) + ' each';
      $('.cart-item__total', div).textContent = rupee(p.price * i.qty);
      $('.qty', div).setAttribute('aria-label', 'Quantity for ' + p.name);
      $('output', div).textContent = i.qty;
      var minus = $('[data-line-qty="-1"]', div), plus = $('[data-line-qty="1"]', div);
      minus.setAttribute('aria-label', 'Decrease quantity of ' + p.name);
      plus.setAttribute('aria-label', 'Increase quantity of ' + p.name);
      minus.disabled = i.qty <= 1;
      plus.disabled = i.qty >= CONFIG.maxQty;
      $('[data-line-remove]', div).setAttribute('aria-label', 'Remove ' + p.name + ' from cart');
      list.appendChild(div);
    });

    $$('input[name="payment"]').forEach(function (r) { r.checked = r.value === payment; });
    $('#tSub').textContent = rupee(t.subtotal);
    $('#tCodRow').hidden = t.cod === 0;
    $('#tCod').textContent = rupee(t.cod);
    $('#tTotal').textContent = rupee(t.total);
    paySync();
  }
  function paySync() { if (window.RC_PAY) window.RC_PAY.sync(); }

  /* ---------------- Toast ---------------- */
  var toastTimer;
  function toast(msg) {
    $('#toastMsg').textContent = msg;
    var el = $('#toast');
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 3500);
  }

  /* ---------------- Drawer (dialog) ---------------- */
  var drawer = $('#drawer'), scrim = $('#scrim'), lastFocus = null;
  var pageRegions = ['#siteHeader', '#main', '#siteFooter', '#mbar'];

  function setInert(on) {
    pageRegions.forEach(function (s) {
      var el = $(s); if (!el) return;
      if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    });
  }
  function openCart() {
    if (drawer.classList.contains('is-open')) return;
    lastFocus = document.activeElement;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    scrim.classList.add('is-on');
    document.body.style.overflow = 'hidden';
    setInert(true);
    $('#toast').classList.remove('is-on');
    if (cart.length) track('view_cart', { currency: 'INR', value: totals().subtotal, items: gaItems() });
    var target = cart.length ? $('#drawerBody') : $('#cartEmpty .btn');
    (target || drawer).focus();
  }
  function closeCart() {
    if (!drawer.classList.contains('is-open')) return;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    scrim.classList.remove('is-on');
    document.body.style.overflow = '';
    setInert(false);
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }
  function focusables() {
    return $$('button, a[href], input, textarea, [tabindex]:not([tabindex="-1"])', drawer).filter(function (el) {
      return !el.disabled && el.offsetParent !== null;
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (drawer.classList.contains('is-open')) closeCart();
      else closeNav();
      return;
    }
    if (e.key === 'Tab' && drawer.classList.contains('is-open')) {
      var f = focusables(); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === drawer)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  scrim.addEventListener('click', closeCart);

  /* ---------------- Mobile nav ---------------- */
  var navToggle = $('#navToggle'), nav = $('#siteNav');
  function closeNav() {
    if (!nav.classList.contains('is-open')) return;
    nav.classList.remove('is-open');
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-label', 'Open menu');
  }
  navToggle.addEventListener('click', function () {
    var open = nav.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  nav.addEventListener('click', function (e) { if (e.target.closest('a')) closeNav(); });
  document.addEventListener('click', function (e) {
    if (nav.classList.contains('is-open') && !e.target.closest('#siteNav') && !e.target.closest('#navToggle')) closeNav();
  });

  /* ---------------- Order Now behaviour ---------------- */
  function orderNow() {
    closeNav();
    if (cart.length) { openCart(); return; }
    var target = $('#signature');
    if (target) target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    var sig = $('[data-action="add-signature"]');
    if (sig) setTimeout(function () { try { sig.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }, 400);
  }

  /* ---------------- Delegated clicks ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target;

    var tr = t.closest('[data-track]');
    if (tr) { var ev = legacyEvent(tr.getAttribute('data-track'), tr.getAttribute('data-label')); if (ev) track(ev[0], ev[1]); }

    var card = t.closest('[data-product]');
    if (card && !t.closest('[data-add]') && !t.closest('[data-qty]')) track('select_item', { item_list_name: 'Menu', items: gaItems([{ id: card.dataset.id, qty: 1 }]) });

    // product card quantity stepper
    var q = t.closest('[data-qty]');
    if (q && card) {
      var out = $('.qty output', card);
      var next = clampQty(parseInt(out.textContent, 10) + parseInt(q.getAttribute('data-qty'), 10));
      out.textContent = next;
      $('[data-qty="-1"]', card).disabled = next <= 1;
      $('[data-qty="1"]', card).disabled = next >= CONFIG.maxQty;
      return;
    }
    // product card add
    if (t.closest('[data-add]') && card) {
      var o = $('.qty output', card);
      addToCart(card.dataset.id, parseInt(o.textContent, 10));
      o.textContent = '1';
      $('[data-qty="-1"]', card).disabled = true;
      $('[data-qty="1"]', card).disabled = false;
      return;
    }
    // cart line controls
    var line = t.closest('[data-line]');
    if (line) {
      var id = line.getAttribute('data-line');
      var lq = t.closest('[data-line-qty]');
      if (lq) {
        var cur = cart.filter(function (i) { return i.id === id; })[0];
        if (cur) setQty(id, cur.qty + parseInt(lq.getAttribute('data-line-qty'), 10));
        var again = $('[data-line="' + id + '"] [data-line-qty="' + lq.getAttribute('data-line-qty') + '"]');
        if (again && !again.disabled) again.focus(); else { var any = $('[data-line="' + id + '"] button:not(:disabled)'); if (any) any.focus(); }
        return;
      }
      if (t.closest('[data-line-remove]')) {
        removeItem(id);
        var nf = $('#cartItems button:not(:disabled)') || $('#cartEmpty .btn');
        if (nf) nf.focus();
        return;
      }
    }

    var a = t.closest('[data-action]');
    if (!a) return;
    switch (a.getAttribute('data-action')) {
      case 'order-now': e.preventDefault(); orderNow(); break;
      case 'open-cart': e.preventDefault(); openCart(); break;
      case 'close-cart': closeCart(); break; // anchors keep their default scroll
      case 'add-signature':
        addToCart('royal-thali', 1);
        openCart();
        break;
      case 'clear-cart':
        if (window.confirm('Remove everything from your cart?')) { clearCart(); var eb = $('#cartEmpty .btn'); if (eb) eb.focus(); }
        break;
    }
  });

  /* ---------------- Payment toggle ---------------- */
  $$('input[name="payment"]').forEach(function (r) {
    r.addEventListener('change', function () {
      payment = r.value;
      saveCart();
      hide($('#sent'));
      render();
    });
  });

  /* ---------------- Checkout ---------------- */
  var form = $('#checkoutForm');
  form.addEventListener('focusin', function () {
    if (checkoutStarted) return;
    checkoutStarted = true;
    track('begin_checkout', { currency: 'INR', value: totals().subtotal, items: gaItems() });
  });

  var normalisePhone = CORE.normalisePhone;
  function setErr(field, msg) {
    var input = $('#f' + field), err = $('#e' + field);
    if (msg) {
      err.textContent = msg; err.hidden = false; input.setAttribute('aria-invalid', 'true');
    } else {
      err.hidden = true; err.textContent = ''; input.removeAttribute('aria-invalid');
    }
    return !msg;
  }
  function validate() {
    var name = $('#fName').value.trim();
    var phone = normalisePhone($('#fPhone').value);
    var address = $('#fAddress').value.trim();
    var bad = [];
    if (!setErr('Name', name.length < 2 ? 'Please enter your name.' : '')) bad.push('#fName');
    if (!setErr('Phone', !/^[6-9]\d{9}$/.test(phone) ? 'Please enter a valid 10-digit Indian mobile number.' : '')) bad.push('#fPhone');
    if (!setErr('Address', address.length < 8 ? 'Please enter your full delivery address.' : '')) bad.push('#fAddress');
    if (!$('#fArea').checked) { $('#eArea').textContent = 'Please confirm your delivery address is in ' + CONFIG.deliveryArea + '.'; $('#eArea').hidden = false; $('#fArea').setAttribute('aria-invalid', 'true'); bad.push('#fArea'); }
    else { $('#eArea').hidden = true; $('#fArea').removeAttribute('aria-invalid'); }
    return { ok: bad.length === 0, first: bad[0], name: name, phone: phone, address: address };
  }
  $('#fArea').addEventListener('change', function () { if (!$('#eArea').hidden) validate(); });
  ['Name', 'Phone', 'Address'].forEach(function (f) {
    $('#f' + f).addEventListener('input', function () { if (!$('#e' + f).hidden) validate(); });
  });

  function buildMessage(c) {
    var t = totals();
    var L = [];
    L.push('Hello Rasodu Chulha! I would like to place an order.');
    L.push('');
    L.push('*Items*');
    cart.forEach(function (i, idx) {
      var p = products[i.id];
      L.push((idx + 1) + '. ' + p.name + ' × ' + i.qty + ' — ' + rupee(p.price) + ' each = ' + rupee(p.price * i.qty));
    });
    L.push('');
    L.push('Subtotal: ' + rupee(t.subtotal));
    if (t.cod) L.push('COD charge: ' + rupee(t.cod) + ' (added once per order)');
    L.push('*Total payable: ' + rupee(t.total) + '*');
    L.push('Payment method: ' + (payment === 'cod' ? 'Cash on Delivery (includes the COD charge)' : 'Online payment (no COD charge)'));
    L.push('');
    L.push('*Customer*');
    L.push('Name: ' + c.name);
    L.push('Mobile: ' + c.phone);
    L.push('Delivery address: ' + c.address);
    if (c.landmark) L.push('Landmark: ' + c.landmark);
    L.push('Delivery area: ' + CONFIG.deliveryArea + ' (customer confirmed; please confirm availability)');
    if (c.meal) L.push('Meal preference: ' + c.meal);
    if (c.date) L.push('Preferred delivery date: ' + c.date);
    if (c.time) L.push('Preferred delivery time: ' + c.time);
    if (c.notes) L.push('Delivery instructions: ' + c.notes);
    L.push('');
    L.push('Please confirm availability and my order. (This is an order request; it is confirmed only after you reply.)');
    return L.join('\n');
  }
  function fmtDate(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    if (!m) return '';
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', weekday: 'short', timeZone: 'UTC' });
  }
  function waUrl(msg) { return 'https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent(msg); }

  var submitting = false;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submitting) return;                       // ignore double clicks / double Enter
    var msgBox = $('#formMsg');
    hide(msgBox);
    if (!cart.length) {
      msgBox.textContent = 'Your cart is empty. Please add an item before ordering.';
      show(msgBox);
      return;
    }
    var v = validate();
    if (!v.ok) {
      msgBox.textContent = 'Please fix the highlighted fields.';
      show(msgBox);
      var f = $(v.first); if (f) f.focus();
      return;
    }
    var cust = {
      name: v.name, phone: v.phone, address: v.address,
      landmark: $('#fLandmark').value.trim(), time: $('#fTime').value.trim(), meal: $('#fMeal').value,
      date: $('#fDate').value, notes: $('#fNotes').value.trim()
    };
    // Secure online payment (js/pay.js) takes over for Online Payment when the payments service is configured.
    if (window.RC_PAY && window.RC_PAY.intercept(cust)) return;
    lastMessage = buildMessage({
      name: v.name, phone: v.phone, address: v.address,
      landmark: $('#fLandmark').value.trim(),
      time: $('#fTime').value.trim(),
      meal: $('#fMeal').value,
      date: fmtDate($('#fDate').value),
      notes: $('#fNotes').value.trim()
    });
    var url = waUrl(lastMessage);
    var t = totals();
    submitting = true;
    var sb = $('#submitBtn'), sbHtml = sb.innerHTML;
    sb.disabled = true; sb.setAttribute('aria-busy', 'true');
    sb.textContent = 'Opening WhatsApp\u2026';
    setTimeout(function () { submitting = false; sb.disabled = false; sb.removeAttribute('aria-busy'); sb.innerHTML = sbHtml; }, 2500);
    // Cash on Delivery = an order REQUEST sent on WhatsApp. It is not a completed sale, so no `purchase` event.
    track('add_payment_info', { currency: 'INR', value: t.total, payment_type: 'cod', items: gaItems() });
    track('whatsapp_click', { source: 'cod_order_request' });
    track('cod_order_requested', { currency: 'INR', value: t.total, item_count: t.count });

    $('#sentLink').href = url;
    show($('#sent'));
    hide($('#copyNote'));
    var w = null;
    try { w = window.open(url, '_blank'); if (w) w.opener = null; } catch (err) { w = null; }
    // If the browser blocked the window, the visible "Open WhatsApp" link below is the fallback.
    $('#sent').scrollIntoView({ block: 'center' });
    if (!w) $('#sentLink').focus();
  });

  $('#copyBtn').addEventListener('click', function () {
    var done = function () { show($('#copyNote')); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(lastMessage).then(done, fallbackCopy);
    } else fallbackCopy();
    function fallbackCopy() {
      var ta = document.createElement('textarea');
      ta.value = lastMessage; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (err) { window.prompt('Copy your order message:', lastMessage); }
      document.body.removeChild(ta);
    }
  });

  /* A menu photo that fails to load is removed so the card falls back to its normal text layout. */
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG') return;
    var poster = img.closest('.combo-poster');
    if (poster) { poster.remove(); return; }   /* the menu text below stands on its own */
    var frame = img.closest('.item__photo, .addon__photo');
    if (!frame) return;
    var host = frame.closest('.item, .addon');
    frame.remove();
    if (host) host.classList.remove('item--photo', 'addon--photo');
  }, true);

  /* Small API for js/pay.js (secure online payment). Nothing here can mark an order as paid. */
  window.RC_APP = {
    $: $, rupee: rupee, track: track, gaItems: gaItems, waUrl: waUrl, totals: totals, sync: paySync,
    getCart: function () { return cart.map(function (i) { return { id: i.id, qty: i.qty }; }); },
    getPayment: function () { return payment; },
    setPayment: function (v) { payment = v === 'cod' ? 'cod' : 'online'; saveCart(); render(); },
    clearCart: clearCart,
    openCart: function () { openCart(); }
  };
  if (window.RC_PAY) paySync();

  /* ---------------- Misc ---------------- */
  var yr = $('#year'); if (yr) yr.textContent = new Date().getFullYear();

  if ('IntersectionObserver' in window && $('#menu')) {
    var seen = false;
    new IntersectionObserver(function (entries, obs) {
      if (!seen && entries.some(function (en) { return en.isIntersecting; })) {
        seen = true;
        track('view_item_list', { item_list_name: 'Menu', items: gaItems(Object.keys(products).map(function (id) { return { id: id, qty: 1 }; })) });
        obs.disconnect();
      }
    }, { threshold: 0, rootMargin: '0px 0px -25% 0px' }).observe($('#menu'));   // the menu is far taller than a phone screen, so a % threshold would never be reached
  }
  if ('IntersectionObserver' in window && $('#signature')) {
    var seenSig = false;
    new IntersectionObserver(function (entries, obs) {
      if (!seenSig && entries.some(function (en) { return en.isIntersecting; })) {
        seenSig = true;
        track('view_item', { currency: 'INR', value: products['royal-thali'] ? products['royal-thali'].price : 0, items: gaItems([{ id: 'royal-thali', qty: 1 }]) });
        obs.disconnect();
      }
    }, { threshold: 0.4 }).observe($('#signature'));
  }


  /* ---------------- Menu search (names + descriptions) ---------------- */
  (function menuSearch() {
    var f = $('#menuSearch'), q = $('#menuQ');
    if (!f || !q) return;
    var reset = $('#menuQReset'), status = $('#menuQStatus'), empty = $('#menuEmpty');
    var cats = $$('#menu .menu-cat');
    var nodes = $$('#menu .item, #menu .addon, #menu [data-product]').map(function (el) {
      return { el: el, text: (el.textContent || '').replace(/\s+/g, ' ').toLowerCase() };
    });
    function apply() {
      var term = q.value.trim().toLowerCase(), words = term.split(/\s+/).filter(Boolean), shown = 0;
      nodes.forEach(function (n) {
        var hit = words.every(function (w) { return n.text.indexOf(w) !== -1; });
        n.el.hidden = !hit; if (hit) shown++;
      });
      cats.forEach(function (c) {
        var any = $$('.item, .addon, [data-product]', c).some(function (x) { return !x.hidden; });
        c.hidden = !any;
      });
      var chips = $('#menu .chips'); if (chips) chips.hidden = !!term && shown === 0;
      reset.hidden = !term;
      empty.hidden = !(term && shown === 0);
      var ask = $('#menuEmptyAsk');
      if (ask) ask.href = 'https://wa.me/' + CONFIG.whatsapp + '?text=' + encodeURIComponent(term ? 'Hello Rasodu Chulha! I am looking for "' + q.value.trim() + '". Is it available?' : 'Hello Rasodu Chulha! I would like to ask about your menu.');
      status.textContent = !term ? '' : (shown ? shown + (shown === 1 ? ' dish found' : ' dishes found') : 'No dishes found');
    }
    function clear() { q.value = ''; apply(); q.focus(); }
    q.addEventListener('input', apply);
    f.addEventListener('submit', function (e) { e.preventDefault(); apply(); });
    q.addEventListener('keydown', function (e) { if (e.key === 'Escape' && q.value) { e.preventDefault(); clear(); } });
    reset.addEventListener('click', clear);
    $('#menuEmptyReset').addEventListener('click', clear);
  })();

  /* ---------------- Trial price (configurable; unconfirmed = ask on WhatsApp) ---------------- */
  (function trialPrice() {
    var el = $('#trialPrice'), tp = Number(CONFIG.trialPrice);
    if (el && tp > 0) el.textContent = 'One-day trial: ' + rupee(tp) + '. Ask us on WhatsApp to confirm availability.';
  })();
  (function dateMin() {
    var d = $('#fDate'); if (!d) return;
    var n = new Date(), pad = function (x) { return String(x).padStart(2, '0'); };
    d.min = n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate());
  })();


  /* ---------------- Active nav link while scrolling ---------------- */
  function spy(links) {
    if (!('IntersectionObserver' in window) || !links.length) return;
    var map = {}, vis = {};
    links.forEach(function (a) { var id = a.getAttribute('href').slice(1); if (document.getElementById(id)) map[id] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { vis[en.target.id] = en.isIntersecting ? en.intersectionRatio : 0; });
      var best = null, bv = 0;
      Object.keys(vis).forEach(function (k) { if (vis[k] > bv) { bv = vis[k]; best = k; } });
      links.forEach(function (a) { a.removeAttribute('aria-current'); });
      if (best && map[best]) map[best].setAttribute('aria-current', 'true');
    }, { rootMargin: '-25% 0px -50% 0px', threshold: [0, .05, .25, .5, 1] });
    Object.keys(map).forEach(function (id) { io.observe(document.getElementById(id)); });
  }
  spy($$('#siteNav a[href^="#"]'));   /* header: which section is on screen */
  spy($$('.chips a[href^="#"]'));     /* menu: which category is on screen */

  /* ---------------- Init ---------------- */
  loadCart();
  render();
})();
