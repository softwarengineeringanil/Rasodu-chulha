// Deterministic "photo" colour per product id. The fixture site paints each synthetic image with this colour, and the
// tests read the rendered pixels back, which proves every card shows ITS OWN image file (not a neighbour's).
function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function hsl(id) { return { h: hash(id) % 360, s: 55, l: 52 }; }
function toRgb({ h, s, l }) {
  s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
}
module.exports = { colorFor: (id) => toRgb(hsl(id)), cssFor: (id) => { const c = hsl(id); return `hsl(${c.h} ${c.s}% ${c.l}%)`; } };
