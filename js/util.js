export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const UNITS = ['', 'K', 'M', 'B', 'T', 'Q'];

// $950 · $9,500 · $12.5K · $3.42M
export function money(n) {
  n = Math.floor(n);
  if (n < 10000) return '$' + n.toLocaleString('en-US');
  let u = 0;
  let v = n;
  while (v >= 1000 && u < UNITS.length - 1) {
    v /= 1000;
    u++;
  }
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  // Trim, never round up: a price tag must not look cheaper than it is.
  const f = Math.pow(10, digits);
  return '$' + (Math.floor(v * f) / f).toFixed(digits) + UNITS[u];
}

export const secs = (s) => (s >= 10 ? s.toFixed(0) : s.toFixed(1)) + 's';

export function shortestAngle(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
