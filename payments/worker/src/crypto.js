const enc = new TextEncoder();

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacHex(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

export async function sha256Hex(data) {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(data)));
}

// Constant-time comparison of two hex strings.
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
export function newOrderRef() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return 'RC-' + [...bytes].map((b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('');
}

// Per-order status token: lets only the browser that created the order read its status.
export async function statusToken(env, ref) {
  return (await hmacHex(env.ORDER_TOKEN_SECRET, 'rc-status:' + ref)).slice(0, 32);
}
