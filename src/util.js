// Мелкие помощники: случайные числа, интерполяция, шум.
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

/** Детерминированный генератор: город каждый раз одинаковый. */
export function makeRng(seed) {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (a, b) => a + r() * (b - a);
  r.int = (a, b) => Math.floor(r.range(a, b + 1));
  r.pick = (a) => a[Math.floor(r() * a.length)];
  r.chance = (p) => r() < p;
  r.shuffle = (a) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return r;
}

/** Тайлящийся value-noise fbm размером n×n, значения примерно 0..1. */
export function tileNoise(n, baseFreq, octaves, seed, gain = 0.5) {
  const out = new Float32Array(n * n),
    rng = makeRng(seed);
  let amp = 1,
    total = 0,
    f = baseFreq;
  for (let o = 0; o < octaves && f <= n; o++) {
    const g = new Float32Array(f * f);
    for (let i = 0; i < g.length; i++) g[i] = rng();
    const x0 = new Int32Array(n),
      x1 = new Int32Array(n),
      fx = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const p = (i / n) * f,
        k = Math.floor(p),
        t = p - k;
      x0[i] = k % f;
      x1[i] = (k + 1) % f;
      fx[i] = t * t * (3 - 2 * t);
    }
    for (let y = 0; y < n; y++) {
      const a = x0[y] * f,
        b = x1[y] * f,
        ty = fx[y],
        row = y * n;
      for (let x = 0; x < n; x++) {
        const i0 = x0[x],
          i1 = x1[x],
          tx = fx[x];
        const p = g[a + i0] + (g[a + i1] - g[a + i0]) * tx,
          q = g[b + i0] + (g[b + i1] - g[b + i0]) * tx;
        out[row + x] += (p + (q - p) * ty) * amp;
      }
    }
    total += amp;
    amp *= gain;
    f *= 2;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Монотонная кубическая интерполяция (без выбросов): точки [[x,y],...] -> f(x). */
export function pchip(pts) {
  const n = pts.length,
    x = pts.map((p) => p[0]),
    y = pts.map((p) => p[1]);
  if (n === 1) return () => y[0];
  const d = [],
    m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (v) => {
    if (v <= x[0]) return y[0];
    if (v >= x[n - 1]) return y[n - 1];
    let i = 0;
    while (v > x[i + 1]) i++;
    const h = x[i + 1] - x[i],
      t = (v - x[i]) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (
      y[i] * (2 * t3 - 3 * t2 + 1) +
      m[i] * h * (t3 - 2 * t2 + t) +
      y[i + 1] * (-2 * t3 + 3 * t2) +
      m[i + 1] * h * (t3 - t2)
    );
  };
}
