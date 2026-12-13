import { CATALOG, MAX_QTY_PER_LINE, MAX_LINES } from './catalog.js';

const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function normalisePhone(raw) {
  let d = String(raw == null ? '' : raw).replace(/[\s\-().]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (/^91\d{10}$/.test(d)) d = d.slice(2);
  else if (/^0\d{10}$/.test(d)) d = d.slice(1);
  return d;
}

function todayIST() {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

// Validates an order request. Prices, totals and statuses supplied by the browser are never read.
export function validateOrderRequest(body) {
  const errors = [];
  if (!body || typeof body !== 'object') return { ok: false, errors: ['body'] };

  if (body.payment !== 'online') errors.push('payment');

  const merged = new Map();
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > MAX_LINES) errors.push('items');
  else {
    for (const it of body.items) {
      if (!it || typeof it.id !== 'string' || !Object.prototype.hasOwnProperty.call(CATALOG, it.id)) { errors.push('item_unknown'); continue; }
      if (!Number.isInteger(it.qty) || it.qty < 1 || it.qty > MAX_QTY_PER_LINE) { errors.push('item_qty'); continue; }
      merged.set(it.id, (merged.get(it.id) || 0) + it.qty);
    }
    for (const q of merged.values()) if (q > MAX_QTY_PER_LINE) errors.push('item_qty');
  }

  const c = body.customer || {};
  const customer = {
    name: clean(c.name, 80),
    phone: normalisePhone(c.phone),
    address: clean(c.address, 400),
    landmark: clean(c.landmark, 120),
    meal: clean(c.meal, 10),
    date: clean(c.date, 10),
    time: clean(c.time, 40),
    notes: clean(c.notes, 300)
  };
  if (customer.name.length < 2) errors.push('name');
  if (!/^[6-9]\d{9}$/.test(customer.phone)) errors.push('phone');
  if (customer.address.length < 8) errors.push('address');
  if (customer.meal && !['Lunch', 'Dinner'].includes(customer.meal)) errors.push('meal');
  if (customer.date) {
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(customer.date) && !Number.isNaN(Date.parse(customer.date));
    if (!valid || customer.date < todayIST()) errors.push('date');
  }
  if (c.areaConfirmed !== true) errors.push('area');

  const key = body.idempotencyKey;
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(key)) errors.push('idempotencyKey');

  if (errors.length) return { ok: false, errors: [...new Set(errors)] };
  return { ok: true, value: { items: [...merged].map(([id, qty]) => ({ id, qty })).sort((a, b) => a.id.localeCompare(b.id)), customer, idempotencyKey: key } };
}

// Server-side price calculation (online orders: subtotal only — never a COD fee).
export function priceItems(items) {
  const lines = items.map(({ id, qty }) => {
    const p = CATALOG[id];
    return { id, name: p.name, qty, unitPaise: p.pricePaise, linePaise: p.pricePaise * qty };
  });
  const subtotalPaise = lines.reduce((s, l) => s + l.linePaise, 0);
  return { lines, subtotalPaise, codPaise: 0, amountPaise: subtotalPaise };
}
