// Все текстуры поверхностей рисуются кодом: цвет + карта высот (-> нормали) + шероховатость/металл + свечение.
import * as THREE from 'three';
import { makeRng, tileNoise, clamp, lerp, TAU } from './util.js';

const canvas = (w, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const css = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const grey = (v) => css(v * 255, v * 255, v * 255);

let maxAniso = 8;
export const setAnisotropy = (v) => {
  maxAniso = Math.min(16, v);
};

function toTexture(c, srgb, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  return t;
}

/** Карта нормалей из карты высот (Собель с заворотом через край). */
function normalCanvas(hc, strength) {
  const w = hc.width,
    h = hc.height,
    src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const H = new Float32Array(w * h);
  for (let i = 0; i < H.length; i++) H[i] = src[i * 4] / 255;
  const out = canvas(w, h),
    ctx = out.getContext('2d'),
    im = ctx.createImageData(w, h),
    d = im.data;
  for (let y = 0; y < h; y++) {
    const u = ((y + h - 1) % h) * w,
      m = y * w,
      b = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++) {
      const l = x ? x - 1 : w - 1,
        r = x < w - 1 ? x + 1 : 0;
      const dx = (H[u + r] + 2 * H[m + r] + H[b + r] - H[u + l] - 2 * H[m + l] - H[b + l]) * strength;
      const dy = (H[b + l] + 2 * H[b + x] + H[b + r] - H[u + l] - 2 * H[u + x] - H[u + r]) * strength;
      const k = 1 / Math.hypot(dx, dy, 1),
        i = (m + x) * 4;
      d[i] = (-dx * k * 0.5 + 0.5) * 255;
      d[i + 1] = (dy * k * 0.5 + 0.5) * 255;
      d[i + 2] = (k * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(im, 0, 0);
  return out;
}

/** Набор слоёв, в которых рисуем одновременно: c — цвет, h — высота, o — G:шероховатость B:металл, e — свечение. */
class Surface {
  constructor(w, h = w, { color = '#888', height = 0.5, rough = 0.8, metal = 0, emissive = false } = {}) {
    this.w = w;
    this.hh = h;
    this.c = canvas(w, h).getContext('2d');
    this.h = canvas(w, h).getContext('2d', { willReadFrequently: true });
    this.o = canvas(w, h).getContext('2d');
    this.rect(0, 0, w, h, { color, height, rough, metal });
    if (emissive) {
      this.e = canvas(w, h).getContext('2d');
      this.e.fillStyle = '#000';
      this.e.fillRect(0, 0, w, h);
    }
  }
  each(p, fn) {
    if (p.color !== undefined) {
      this.c.fillStyle = this.c.strokeStyle = p.color;
      fn(this.c);
    }
    if (p.height !== undefined) {
      this.h.fillStyle = this.h.strokeStyle = grey(p.height);
      fn(this.h);
    }
    if (p.rough !== undefined) {
      this.o.fillStyle = this.o.strokeStyle = css(0, p.rough * 255, (p.metal || 0) * 255);
      fn(this.o);
    }
    if (p.glow !== undefined && this.e) {
      this.e.fillStyle = this.e.strokeStyle = p.glow;
      fn(this.e);
    }
    return this;
  }
  rect(x, y, w, h, p) {
    return this.each(p, (g) => g.fillRect(x, y, w, h));
  }
  round(x, y, w, h, r, p) {
    return this.each(p, (g) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fill();
    });
  }
  circle(x, y, r, p) {
    return this.each(p, (g) => {
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    });
  }
  line(pts, width, p) {
    return this.each(p, (g) => {
      g.lineWidth = width;
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
      g.stroke();
    });
  }
  /** Пиксельная обработка цвета и высоты шумом: fn(i, x, y, rgb[3]) меняет rgb; hf(i) — добавка к высоте. */
  pixels(fn, hf, rf) {
    const { w, hh } = this,
      im = this.c.getImageData(0, 0, w, hh),
      d = im.data,
      q = [0, 0, 0];
    for (let i = 0; i < w * hh; i++) {
      const k = i * 4;
      q[0] = d[k];
      q[1] = d[k + 1];
      q[2] = d[k + 2];
      fn(i, i % w, (i / w) | 0, q);
      d[k] = q[0];
      d[k + 1] = q[1];
      d[k + 2] = q[2];
    }
    this.c.putImageData(im, 0, 0);
    if (hf) {
      const hm = this.h.getImageData(0, 0, w, hh),
        e = hm.data;
      for (let i = 0; i < w * hh; i++) {
        const k = i * 4,
          v = e[k] + hf(i) * 255;
        e[k] = e[k + 1] = e[k + 2] = v;
      }
      this.h.putImageData(hm, 0, 0);
    }
    if (rf) {
      const om = this.o.getImageData(0, 0, w, hh),
        e = om.data;
      for (let i = 0; i < w * hh; i++) e[i * 4 + 1] = clamp(e[i * 4 + 1] + rf(i) * 255, 4, 255);
      this.o.putImageData(om, 0, 0);
    }
    return this;
  }
  build(strength = 2) {
    const half = (c) => {
      const k = canvas(c.width / 2, c.height / 2);
      k.getContext('2d').drawImage(c, 0, 0, k.width, k.height);
      return k;
    };
    const r = {
      map: toTexture(this.c.canvas, true),
      normalMap: toTexture(normalCanvas(this.h.canvas, strength), false),
      roughnessMap: toTexture(half(this.o.canvas), false),
    };
    r.metalnessMap = r.roughnessMap;
    if (this.e) r.emissiveMap = toTexture(half(this.e.canvas), true);
    return r;
  }
}

// ───────────────────────── Дорога и земля ─────────────────────────
export function asphalt() {
  const n = 1024,
    s = new Surface(n, n, { color: '#55565a', height: 0.5, rough: 0.88 }),
    rng = makeRng(11);
  const big = tileNoise(n, 4, 5, 21),
    mid = tileNoise(n, 32, 3, 22),
    fine = tileNoise(n, 256, 2, 23, 0.8);
  // заплатки и битумные швы
  for (let i = 0; i < 4; i++) {
    const w = rng.range(120, 300),
      h = rng.range(90, 240),
      x = rng.range(40, n - w - 40),
      y = rng.range(40, n - h - 40);
    s.round(x, y, w, h, 6, { color: css(62, 63, 67, 0.75), height: 0.56 });
    s.line(
      [
        [x, y],
        [x + w, y],
        [x + w, y + h],
        [x, y + h],
        [x, y],
      ],
      5,
      { color: css(28, 28, 30, 0.85), height: 0.46, rough: 0.6 },
    );
  }
  // трещины: случайное блуждание с ветками
  const crack = (x, y, a, len, w) => {
    const pts = [[x, y]];
    for (let i = 0; i < len; i++) {
      a += rng.range(-0.55, 0.55);
      x += Math.cos(a) * 9;
      y += Math.sin(a) * 9;
      pts.push([x, y]);
      if (w > 1 && rng.chance(0.07))
        crack(x, y, a + rng.pick([-1, 1]) * rng.range(0.5, 1.2), len * 0.4, w * 0.6);
    }
    s.line(pts, w + 1.5, { color: css(38, 38, 41, 0.55) });
    s.line(pts, w, { color: css(20, 20, 22, 0.9), height: 0.22 });
  };
  for (let i = 0; i < 9; i++) crack(rng() * n, rng() * n, rng() * TAU, rng.int(18, 55), rng.range(1.2, 2.6));
  // камешки в асфальте
  for (let i = 0; i < 26000; i++) {
    const v = rng.range(70, 165),
      r = rng.range(0.5, 1.7);
    s.circle(rng() * n, rng() * n, r, {
      color: css(v, v, v * 1.02, rng.range(0.25, 0.7)),
      height: rng.range(0.5, 0.72),
    });
  }
  // масляные пятна
  for (let i = 0; i < 7; i++) {
    const x = rng() * n,
      y = rng() * n,
      r = rng.range(14, 46),
      g = s.c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(18,18,20,.5)');
    g.addColorStop(1, 'rgba(18,18,20,0)');
    s.c.fillStyle = g;
    s.c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  s.pixels(
    (i, x, y, q) => {
      const k = 0.72 + big[i] * 0.42 + (mid[i] - 0.5) * 0.2 + (fine[i] - 0.5) * 0.28;
      q[0] *= k;
      q[1] *= k;
      q[2] *= k * 1.01;
    },
    (i) => (fine[i] - 0.5) * 0.25 + (mid[i] - 0.5) * 0.12,
    (i) => (mid[i] - 0.5) * 0.2,
  );
  return s.build(2.4);
}

export function paving() {
  // тротуарная плитка
  const n = 1024,
    s = new Surface(n, n, { color: '#6f6a64', height: 0.2, rough: 0.9 }),
    rng = makeRng(31),
    bw = 128,
    bh = 64;
  for (let r = 0; r < n / bh; r++)
    for (let c = -1; c < n / bw; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0),
        y = r * bh,
        v = rng.range(-16, 14),
        warm = rng.range(-4, 6),
        tone = rng.chance(0.16) ? [150, 98, 84] : [158, 152, 144];
      const p = {
        color: css(tone[0] + v + warm, tone[1] + v, tone[2] + v - warm),
        height: 0.62 + rng.range(-0.05, 0.05),
        rough: rng.range(0.72, 0.9),
      };
      s.round(x + 2.5, y + 2.5, bw - 5, bh - 5, 6, p);
      if (c === -1) s.round(x + n + 2.5, y + 2.5, bw - 5, bh - 5, 6, p);
    }
  const a = tileNoise(n, 8, 5, 32),
    f = tileNoise(n, 128, 3, 33);
  for (let i = 0; i < 60; i++)
    s.circle(rng() * n, rng() * n, rng.range(2, 6), { color: css(40, 38, 38, 0.5) }); // жвачка
  s.pixels(
    (i, x, y, q) => {
      const k = 0.74 + a[i] * 0.4 + (f[i] - 0.5) * 0.25;
      q[0] *= k;
      q[1] *= k;
      q[2] *= k;
    },
    (i) => (f[i] - 0.5) * 0.16,
  );
  return s.build(2.2);
}

export function grass() {
  const n = 1024,
    s = new Surface(n, n, { color: '#4a6a2c', height: 0.4, rough: 0.95 }),
    rng = makeRng(41);
  const a = tileNoise(n, 5, 5, 42),
    b = tileNoise(n, 24, 4, 43);
  s.pixels((i, x, y, q) => {
    const m = clamp((a[i] - 0.52) * 6);
    q[0] = lerp(q[0] * (0.6 + b[i] * 0.7), 104, m * 0.45);
    q[1] = lerp(q[1] * (0.6 + b[i] * 0.7), 92, m * 0.45);
    q[2] = lerp(q[2] * (0.6 + b[i] * 0.7), 58, m * 0.45);
  });
  for (let i = 0; i < 24000; i++) {
    const x = rng() * n,
      y = rng() * n,
      l = rng.range(5, 16),
      t = rng.range(-1, 1),
      g = rng.range(0.6, 1.35),
      dry = rng.chance(0.08);
    s.line(
      [
        [x, y],
        [x + t * l * 0.4, y - l],
      ],
      rng.range(0.8, 1.8),
      {
        color: dry ? css(160 * g, 145 * g, 70, 0.7) : css(72 * g, 112 * g, 38 * g, 0.75),
        height: rng.range(0.35, 0.85),
      },
    );
  }
  return s.build(1.6);
}

export function dirt() {
  const n = 512,
    s = new Surface(n, n, { color: '#6d5a45', height: 0.5, rough: 0.96 }),
    rng = makeRng(45),
    a = tileNoise(n, 6, 6, 46),
    f = tileNoise(n, 90, 3, 47);
  for (let i = 0; i < 1400; i++) {
    const v = rng.range(80, 150);
    s.circle(rng() * n, rng() * n, rng.range(0.8, 3.2), {
      color: css(v, v * 0.93, v * 0.82, 0.8),
      height: rng.range(0.5, 0.8),
    });
  }
  s.pixels(
    (i, x, y, q) => {
      const k = 0.6 + a[i] * 0.6 + (f[i] - 0.5) * 0.3;
      q[0] *= k;
      q[1] *= k;
      q[2] *= k;
    },
    (i) => (a[i] - 0.5) * 0.5,
  );
  return s.build(2);
}

export function concrete() {
  const n = 1024,
    s = new Surface(n, n, { color: '#9b9a95', height: 0.5, rough: 0.86 }),
    rng = makeRng(51),
    a = tileNoise(n, 4, 6, 52),
    f = tileNoise(n, 128, 3, 53);
  for (let i = 0; i < 700; i++)
    s.circle(rng() * n, rng() * n, rng.range(0.6, 2.6), { color: css(88, 87, 84, 0.7), height: 0.32 });
  for (let i = 0; i < 24; i++) {
    const x = rng() * n,
      w = rng.range(4, 22),
      g = s.c.createLinearGradient(0, 0, 0, n);
    g.addColorStop(0, 'rgba(58,54,48,.2)');
    g.addColorStop(rng.range(0.4, 1), 'rgba(58,54,48,0)');
    s.c.fillStyle = g;
    s.c.fillRect(x, 0, w, n);
  }
  s.pixels(
    (i, x, y, q) => {
      const k = 0.72 + a[i] * 0.5 + (f[i] - 0.5) * 0.14;
      q[0] *= k;
      q[1] *= k;
      q[2] *= k * 0.99;
    },
    (i) => (f[i] - 0.5) * 0.2,
  );
  return s.build(1.4);
}

export function roofing() {
  // рубероид со стыками и лужицами
  const n = 512,
    s = new Surface(n, n, { color: '#4b4a4c', height: 0.5, rough: 0.92 }),
    rng = makeRng(61),
    a = tileNoise(n, 5, 5, 62),
    f = tileNoise(n, 200, 2, 63);
  for (let x = 0; x < n; x += 128) {
    s.rect(x, 0, 7, n, { color: '#343335', height: 0.7 });
    for (let i = 0; i < 4; i++)
      s.round(x + rng.range(12, 70), rng() * n, rng.range(16, 46), rng.range(16, 60), 3, {
        color: css(60, 59, 61, 0.8),
        height: 0.6,
      });
  }
  s.pixels(
    (i, x, y, q) => {
      const k = 0.62 + a[i] * 0.6 + (f[i] - 0.5) * 0.4;
      q[0] *= k;
      q[1] *= k;
      q[2] *= k;
    },
    (i) => (f[i] - 0.5) * 0.3,
  );
  return s.build(1.6);
}

export function bark(birch) {
  const n = 256,
    s = new Surface(n, n * 2, { color: birch ? '#dcd9d0' : '#5d4a39', height: 0.5, rough: 0.95 }),
    rng = makeRng(birch ? 71 : 72);
  if (birch)
    for (let i = 0; i < 70; i++) {
      const x = rng() * n,
        y = rng() * n * 2,
        w = rng.range(10, 70);
      s.rect(x, y, w, rng.range(1.5, 7), { color: css(38, 34, 32, rng.range(0.5, 0.95)), height: 0.3 });
    }
  else
    for (let i = 0; i < 260; i++) {
      const x = rng() * n,
        y = rng() * n * 2,
        l = rng.range(30, 130);
      s.line(
        [
          [x, y],
          [x + rng.range(-6, 6), y + l * 0.5],
          [x + rng.range(-6, 6), y + l],
        ],
        rng.range(1.5, 5),
        { color: css(34, 26, 20, 0.6), height: rng.range(0.1, 0.4) },
      );
    }
  return s.build(3);
}

// ───────────────────────── Фасады ─────────────────────────
// Тайл: 8 окон × 4 этажа, ячейка 256×256 px (3.2 × 2.9 м).
const CELL = 256,
  COLS = 8,
  ROWS = 4;
const CURTAINS = [
  [236, 228, 210],
  [196, 160, 120],
  [150, 170, 190],
  [200, 120, 110],
  [225, 215, 160],
  [130, 150, 120],
];

function windowUnit(
  s,
  rng,
  x,
  y,
  w,
  h,
  { frame = '#e9ebea', panes = 2, sill = true, litChance = 0.42, brownFrame = false } = {},
) {
  const f = brownFrame ? '#5d3d28' : frame;
  s.rect(x - 7, y - 7, w + 14, h + 14, { color: 'rgba(0,0,0,.35)', height: 0.16 }); // тень откоса
  s.rect(x, y, w, h, { color: f, height: 0.3, rough: 0.45 });
  const lit = rng.chance(litChance),
    curtain = rng.pick(CURTAINS),
    hue = rng.pick([
      [255, 190, 105],
      [255, 205, 130],
      [255, 222, 170],
      [215, 230, 255],
    ]),
    open = rng.range(0.12, 0.42),
    hasCurtain = rng.chance(0.72),
    bw = 8;
  const widths = panes === 2 ? [0.5, 0.5] : panes === 3 ? [0.3, 0.4, 0.3] : [1];
  let px = x;
  for (const k of widths) {
    const gx = px + bw,
      gy = y + bw,
      gw = w * k - bw * 1.6,
      gh = h - bw * 2;
    px += w * k;
    const g = s.c.createLinearGradient(gx, gy, gx + gw, gy + gh);
    g.addColorStop(0, '#2c3a47');
    g.addColorStop(0.45, '#45586a');
    g.addColorStop(0.5, '#2e3d4a');
    g.addColorStop(1, '#161d24');
    s.rect(gx, gy, gw, gh, { color: '#222', height: 0.2, rough: 0.06, metal: 0.55 });
    s.c.fillStyle = g;
    s.c.fillRect(gx, gy, gw, gh);
    if (lit) {
      const e = s.e.createRadialGradient(x + w / 2, y + h * 0.25, 4, x + w / 2, y + h * 0.4, h);
      e.addColorStop(0, css(...hue));
      e.addColorStop(1, css(hue[0] * 0.42, hue[1] * 0.36, hue[2] * 0.3));
      s.e.fillStyle = e;
      s.e.fillRect(gx, gy, gw, gh);
    }
  }
  if (hasCurtain) {
    // шторы видны и днём, и в свете лампы
    for (const side of [0, 1]) {
      const cw = w * open,
        cx = side ? x + w - cw - bw : x + bw;
      for (let i = 0; i < cw; i += 5) {
        const v = 0.52 + 0.26 * Math.sin(i * 0.9);
        s.c.fillStyle = css(curtain[0] * v, curtain[1] * v, curtain[2] * v, 0.8);
        s.c.fillRect(cx + i, y + bw, 5, h - bw * 2);
        if (lit) {
          s.e.fillStyle = css(curtain[0] * v * 0.9, curtain[1] * v * 0.62, curtain[2] * v * 0.36, 0.85);
          s.e.fillRect(cx + i, y + bw, 5, h - bw * 2);
        }
      }
    }
  }
  if (rng.chance(0.3)) {
    const bx = x + rng.range(0.25, 0.7) * w;
    s.c.fillStyle = '#2f5a2c';
    for (let i = 0; i < 7; i++) {
      s.c.beginPath();
      s.c.ellipse(bx + rng.range(-14, 14), y + h - 24 + rng.range(-16, 6), 9, 5, rng() * 3, 0, TAU);
      s.c.fill();
    }
    s.c.fillStyle = '#9a5436';
    s.c.fillRect(bx - 9, y + h - 24, 18, 15);
  }
  // импосты поверх
  px = x;
  for (const k of widths) {
    s.rect(px - (px > x ? bw / 2 : 0), y, bw, h, { color: f, height: 0.36, rough: 0.45 });
    if (s.e) {
      s.e.fillStyle = '#000';
      s.e.fillRect(px - 4, y, bw, h);
    }
    px += w * k;
  }
  s.rect(x + w - bw, y, bw, h, { color: f, height: 0.36, rough: 0.45, glow: '#000' });
  if (sill) {
    s.rect(x - 12, y + h, w + 24, 9, { color: '#b9bfc2', height: 0.85, rough: 0.4, metal: 0.6 });
    s.c.fillStyle = 'rgba(0,0,0,.32)';
    s.c.fillRect(x - 10, y + h + 9, w + 20, 7);
  }
}
function stains(s, rng, count, alpha) {
  for (let i = 0; i < count; i++) {
    const x = rng() * s.w,
      y = rng() * s.hh,
      l = rng.range(40, 260),
      w = rng.range(5, 26),
      g = s.c.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, `rgba(42,36,30,${alpha})`);
    g.addColorStop(1, 'rgba(42,36,30,0)');
    s.c.fillStyle = g;
    s.c.fillRect(x, y, w, l);
  }
}

export function facadePanel(kind) {
  const nine = kind === 'nine',
    base = nine ? '#cfc9ba' : '#a9a7a1';
  const s = new Surface(CELL * COLS, CELL * ROWS, { color: base, height: 0.6, rough: 0.9, emissive: true }),
    rng = makeRng(nine ? 82 : 81);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const x = c * CELL,
        y = r * CELL,
        v = rng.range(-10, 10);
      if (nine) {
        // мелкая керамическая плитка
        const blue = c % 4 === 1 || c % 4 === 2;
        for (let i = 0; i < 16; i++)
          for (let j = 0; j < 16; j++) {
            const t = rng.range(-9, 9) + v * 0.5;
            s.rect(x + i * 16 + 1, y + j * 16 + 1, 14, 14, {
              color: blue && j > 12 ? css(74 + t, 112 + t, 148 + t) : css(206 + t, 200 + t, 184 + t),
              height: 0.7,
              rough: 0.5,
            });
          }
      } else
        s.rect(x + 4, y + 4, CELL - 8, CELL - 8, { color: css(171 + v, 169 + v, 162 + v), height: 0.64 });
      s.rect(x, y, CELL, 5, { color: '#63615d', height: 0.18 });
      s.rect(x, y, 5, CELL, { color: '#63615d', height: 0.18 }); // швы панелей
      if (rng.chance(0.4)) s.rect(x - 4, y, 11, CELL, { color: css(96, 94, 90, 0.6), height: 0.5 }); // промазка шва
      windowUnit(s, rng, x + 60, y + 58, 136, 128, {
        panes: c % 3 === 1 ? 3 : 2,
        brownFrame: rng.chance(0.22),
      });
    }
  stains(s, rng, 90, 0.16);
  const a = tileNoise(1024, 6, 5, 83),
    f = tileNoise(1024, 256, 2, 84),
    W = s.w;
  const at = (i) => ((((i / W) | 0) & 1023) << 10) | ((i % W) & 1023);
  s.pixels(
    (i, x, y, q) => {
      const k = 0.82 + a[at(i)] * 0.3 + (f[at(i)] - 0.5) * 0.16;
      q[0] *= k;
      q[1] *= k;
      q[2] *= k;
    },
    nine ? null : (i) => (f[at(i)] - 0.5) * 0.16,
  );
  return s.build(2);
}

export function facadeBrick() {
  const s = new Surface(CELL * COLS, CELL * ROWS, {
      color: '#8d8479',
      height: 0.35,
      rough: 0.92,
      emissive: true,
    }),
    rng = makeRng(91),
    bw = 32,
    bh = 10.667;
  for (let r = 0; r < s.hh / bh; r++)
    for (let c = -1; c < s.w / bw; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0),
        y = r * bh,
        v = rng.range(0.72, 1.16),
        dark = rng.chance(0.07) ? 0.6 : 1;
      const p = {
        color: css(152 * v * dark, 74 * v * dark, 54 * v * dark),
        height: rng.range(0.6, 0.76),
        rough: rng.range(0.8, 0.95),
      };
      s.rect(x + 1, y + 1, bw - 2, bh - 2, p);
      if (c === -1) s.rect(x + s.w + 1, y + 1, bw - 2, bh - 2, p);
    }
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const x = c * CELL + 62,
        y = r * CELL + 54;
      for (let i = -1; i < 12; i++)
        s.rect(x - 8 + i * 12.5 + 8, y - 28, 11, 24, {
          color: css(214 + rng.range(-14, 12), 204, 186),
          height: 0.85,
        }); // перемычка светлым кирпичом
      windowUnit(s, rng, x, y, 132, 138, { panes: rng.pick([2, 3]), brownFrame: rng.chance(0.12) });
    }
  stains(s, rng, 60, 0.2);
  const f = tileNoise(1024, 8, 6, 93),
    W = s.w;
  s.pixels((i, x, y, q) => {
    const k = 0.78 + f[((y & 1023) << 10) | (x & 1023)] * 0.4;
    q[0] *= k;
    q[1] *= k;
    q[2] *= k;
  });
  return s.build(1.8);
}

export function facadeStucco() {
  // «сталинка»: штукатурка, наличники, пояски
  const s = new Surface(CELL * COLS, CELL * ROWS, {
      color: '#e2cd9d',
      height: 0.55,
      rough: 0.88,
      emissive: true,
    }),
    rng = makeRng(101),
    W = s.w;
  for (let r = 0; r < ROWS; r++) {
    const y = r * CELL;
    s.rect(0, y + CELL - 16, W, 16, { color: '#efe7d6', height: 0.82 }).rect(0, y + CELL - 5, W, 5, {
      color: '#b4ab99',
      height: 0.5,
    });
    for (let c = 0; c < COLS; c++) {
      const x = c * CELL + 66;
      s.rect(x - 20, y + 28, 164, 190, { color: '#efe8d8', height: 0.75 }).rect(x - 28, y + 20, 180, 15, {
        color: '#f7f1e3',
        height: 0.95,
      });
      if (c % 2)
        s.each({ color: '#f3ecdc', height: 0.95 }, (g) => {
          g.beginPath();
          g.moveTo(x - 24, y + 20);
          g.lineTo(x + 62, y + 1);
          g.lineTo(x + 148, y + 20);
          g.fill();
        });
      s.round(x + 52, y + 20, 20, 30, 3, { color: '#fff8ea', height: 1 });
      windowUnit(s, rng, x, y + 50, 124, 150, { panes: 2, brownFrame: rng.chance(0.4) });
    }
  }
  stains(s, rng, 60, 0.14);
  const a = tileNoise(1024, 5, 6, 103),
    f = tileNoise(1024, 200, 2, 104);
  s.pixels(
    (i, x, y, q) => {
      const j = ((y & 1023) << 10) | (x & 1023),
        k = 0.8 + a[j] * 0.34 + (f[j] - 0.5) * 0.08;
      q[0] *= k;
      q[1] *= k;
      q[2] *= k;
    },
    (i) => (f[((((i / W) | 0) & 1023) << 10) | ((i % W) & 1023)] - 0.5) * 0.08,
  );
  return s.build(1.9);
}

export function facadeGlass() {
  const s = new Surface(CELL * COLS, CELL * ROWS, {
      color: '#2c3942',
      height: 0.4,
      rough: 0.07,
      metal: 0.75,
      emissive: true,
    }),
    rng = makeRng(111);
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS * 2; c++) {
      const x = (c * CELL) / 2,
        y = r * CELL,
        v = rng.range(0.82, 1.14),
        g = s.c.createLinearGradient(x, y, x + 128, y + 200);
      g.addColorStop(0, css(92 * v, 124 * v, 146 * v));
      g.addColorStop(1, css(52 * v, 76 * v, 94 * v));
      s.c.fillStyle = g;
      s.c.fillRect(x, y, 128, 200);
      s.rect(x, y + 200, 128, 56, { color: css(64 * v, 78 * v, 90 * v), rough: 0.25, metal: 0.7 });
      if (rng.chance(0.38)) {
        const e = s.e.createLinearGradient(0, y, 0, y + 200);
        const t = rng.pick(['#fff0d0', '#e6f1ff', '#ffe2ac']);
        e.addColorStop(0, t);
        e.addColorStop(0.12, t);
        e.addColorStop(1, '#4b4336');
        s.e.fillStyle = e;
        s.e.fillRect(x, y, 128, 200);
        for (let i = 0; i < 3; i++) {
          s.e.fillStyle = 'rgba(10,10,14,.7)';
          s.e.fillRect(x + rng.range(0, 100), y + rng.range(140, 160), rng.range(14, 34), 60);
        }
      }
      s.rect(x - 3, y, 6, CELL, { color: '#a8b0b5', height: 0.95, rough: 0.35, metal: 0.8, glow: '#000' });
    }
  for (let r = 0; r < ROWS; r++) {
    s.rect(0, r * CELL - 3, s.w, 7, {
      color: '#a8b0b5',
      height: 0.95,
      rough: 0.35,
      metal: 0.8,
      glow: '#000',
    });
    s.rect(0, r * CELL + 198, s.w, 5, {
      color: '#8d969c',
      height: 0.85,
      rough: 0.35,
      metal: 0.8,
      glow: '#000',
    });
  }
  return s.build(1.5);
}

/** Первый этаж: витрины и двери, 2048×512 px = 25.6 × 4 м. */
export function shopfront() {
  const W = 2048,
    H = 512,
    s = new Surface(W, H, { color: '#77736d', height: 0.5, rough: 0.7, emissive: true }),
    rng = makeRng(121);
  for (let i = 0; i < 4; i++) {
    const x = i * 512,
      wall = ['#8a8178', '#5d6468', '#a39177', '#6d5a50'][i];
    s.rect(x, 0, 512, H, { color: wall, height: 0.5 });
    for (let k = 0; k < 8; k++)
      s.rect(x + k * 64, 430, 62, 82, {
        color: css(92 + rng.range(-8, 8), 90, 88),
        height: 0.68,
        rough: 0.4,
      }); // цоколь — гранит
    const glow = ['#ffd79a', '#e9f2ff', '#ffe5b8', '#ffcf94'][i];
    const pane = (px, pw, top, bot) => {
      s.rect(x + px - 8, top - 8, pw + 16, bot - top + 16, {
        color: '#2e3133',
        height: 0.8,
        rough: 0.4,
        metal: 0.7,
      });
      s.rect(x + px, top, pw, bot - top, { color: '#1d2730', height: 0.3, rough: 0.05, metal: 0.5 });
      const g = s.c.createLinearGradient(x + px, top, x + px + pw, bot);
      g.addColorStop(0, '#4d6072');
      g.addColorStop(0.5, '#2b3844');
      g.addColorStop(0.52, '#445667');
      g.addColorStop(1, '#1b242c');
      s.c.fillStyle = g;
      s.c.fillRect(x + px, top, pw, bot - top);
      const e = s.e.createLinearGradient(0, top, 0, bot);
      e.addColorStop(0, glow);
      e.addColorStop(1, '#6b5336');
      s.e.fillStyle = e;
      s.e.fillRect(x + px, top, pw, bot - top);
    };
    pane(30, 290, 120, 416);
    // товары за стеклом
    for (let sh = 0; sh < 3; sh++) {
      const y = 215 + sh * 72;
      s.rect(x + 34, y, 282, 5, { color: '#8c8474', glow: '#5c4c36' });
      for (let k = 0; k < 18; k++) {
        const h = rng.range(18, 44),
          col = `hsl(${rng.int(0, 359)},34%,${rng.int(24, 50)}%)`;
        s.c.fillStyle = col;
        s.e.fillStyle = col;
        s.c.fillRect(x + 38 + k * 15.4, y - h, 12, h);
        s.e.globalAlpha = 0.55;
        s.e.fillRect(x + 38 + k * 15.4, y - h, 12, h);
        s.e.globalAlpha = 1;
      }
    }
    pane(356, 120, 120, 424);
    s.rect(x + 412, 120, 6, 304, { color: '#2e3133', height: 0.8, glow: '#000' });
    s.rect(x + 400, 250, 5, 70, { color: '#d9d9d9', height: 1, rough: 0.2, metal: 1 });
    s.rect(x + 428, 250, 5, 70, { color: '#d9d9d9', height: 1, rough: 0.2, metal: 1 });
    s.rect(x, 0, 10, H, { color: '#4c4a47', height: 0.7 });
  }
  const f = tileNoise(1024, 8, 6, 122);
  s.pixels((i, x, y, q) => {
    const k = 0.84 + f[((y & 1023) << 10) | (x & 1023)] * 0.3;
    q[0] *= k;
    q[1] *= k;
    q[2] *= k;
  });
  return s.build(1.6);
}

export function garageDoors() {
  const s = new Surface(1024, 512, { color: '#8d6f5b', height: 0.4, rough: 0.8 }),
    rng = makeRng(131);
  for (let i = 0; i < 4; i++) {
    const x = i * 256,
      col = [
        [84, 108, 92],
        [112, 66, 48],
        [70, 88, 118],
        [120, 118, 112],
      ][i];
    for (let r = 0; r < 24; r++)
      for (let c = 0; c < 8; c++) {
        const v = rng.range(0.8, 1.1);
        s.rect(x + c * 32 + (r % 2) * 16 - 15, r * 21.3, 30, 19, {
          color: css(168 * v, 158 * v, 146 * v),
          height: 0.6,
        });
      }
    s.rect(x + 28, 92, 200, 420, { color: css(...col), height: 0.72, rough: 0.55, metal: 0.3 });
    for (let k = 0; k < 7; k++)
      s.rect(x + 34, 100 + k * 58, 188, 4, {
        color: css(col[0] * 0.7, col[1] * 0.7, col[2] * 0.7),
        height: 0.5,
      });
    s.rect(x + 126, 92, 4, 420, { color: '#222', height: 0.2 });
    s.circle(x + 140, 310, 7, { color: '#333', height: 1 });
    for (let k = 0; k < 26; k++)
      s.circle(x + rng.range(30, 226), rng.range(330, 505), rng.range(3, 17), {
        color: css(118, 62, 34, 0.35),
        rough: 0.95,
      });
    s.c.fillStyle = 'rgba(255,255,255,.75)';
    s.c.font = 'bold 44px "PT Sans",Arial';
    s.c.fillText(String(rng.int(11, 99)), x + 50, 170);
  }
  return s.build(2);
}

export function wood() {
  const n = 512,
    s = new Surface(n, n, { color: '#8a6238', height: 0.5, rough: 0.7 }),
    rng = makeRng(141);
  for (let i = 0; i < 8; i++) {
    const v = rng.range(0.8, 1.15);
    s.rect(0, i * 64 + 2, n, 60, { color: css(142 * v, 101 * v, 60 * v), height: 0.66 });
    for (let k = 0; k < 26; k++) {
      const y = i * 64 + rng.range(4, 60);
      s.line(
        [
          [0, y],
          [n * 0.3, y + rng.range(-4, 4)],
          [n * 0.7, y + rng.range(-4, 4)],
          [n, y],
        ],
        rng.range(0.6, 2),
        { color: css(80, 50, 26, 0.35), height: 0.55 },
      );
    }
    s.rect(0, i * 64, n, 3, { color: '#2b1c10', height: 0.15 });
  }
  return s.build(1.6);
}

export function corrugated() {
  // профлист
  const n = 256,
    s = new Surface(n, n, { color: '#b9bec2', height: 0.5, rough: 0.5, metal: 0.6 }),
    a = tileNoise(n, 4, 5, 151);
  const im = s.h.getImageData(0, 0, n, n);
  for (let i = 0; i < n * n; i++) {
    const v = (Math.sin(((i % n) / n) * TAU * 8) * 0.5 + 0.5) ** 0.6 * 255;
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
  }
  s.h.putImageData(im, 0, 0);
  s.pixels((i, x, y, q) => {
    const k = 0.7 + a[i] * 0.5;
    q[0] *= k;
    q[1] *= k;
    q[2] *= k;
  });
  return s.build(3);
}

// ───────────────────────── Декали, листва, вывески ─────────────────────────
/** Белая разметка с потёртостями (альфа). */
export function paintWear() {
  const n = 512,
    c = canvas(n),
    g = c.getContext('2d'),
    im = g.createImageData(n, n),
    a = tileNoise(n, 10, 5, 161),
    f = tileNoise(n, 128, 2, 162);
  for (let i = 0; i < n * n; i++) {
    const v = clamp((a[i] * 0.65 + f[i] * 0.35 - 0.3) * 5.5, 0.12, 0.94);
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255;
    im.data[i * 4 + 3] = v * 255;
  }
  g.putImageData(im, 0, 0);
  return toTexture(c, true);
}
export function manhole() {
  const n = 256,
    s = new Surface(n, n, { color: '#4a4643', height: 0.4, rough: 0.55, metal: 0.6 });
  s.circle(128, 128, 124, { color: '#2c2a29', height: 0.2 }).circle(128, 128, 112, {
    color: '#6a625b',
    height: 0.6,
    rough: 0.5,
    metal: 0.7,
  });
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++)
      if (Math.hypot(i, j) < 5)
        s.rect(120 + i * 18, 120 + j * 18, 13, 13, { color: '#857b72', height: 0.9, rough: 0.4, metal: 0.8 });
  s.circle(128, 128, 26, { color: '#746a61', height: 0.85 });
  s.c.fillStyle = '#2b2725';
  s.c.font = 'bold 24px Arial';
  s.c.textAlign = 'center';
  s.c.fillText('ГТТ', 128, 137);
  const g = s.c;
  g.globalCompositeOperation = 'destination-in';
  g.beginPath();
  g.arc(128, 128, 125, 0, TAU);
  g.fill();
  const r = s.build(2);
  for (const k in r) r[k].wrapS = r[k].wrapT = THREE.ClampToEdgeWrapping;
  return r;
}
export function leafCluster(kind) {
  const n = 512,
    c = canvas(n),
    g = c.getContext('2d'),
    rng = makeRng(kind === 'birch' ? 171 : 172),
    birch = kind === 'birch';
  g.strokeStyle = '#4a3a28';
  g.lineWidth = 4;
  for (let i = 0; i < 9; i++) {
    const a = rng() * TAU;
    g.beginPath();
    g.moveTo(256, 256);
    g.quadraticCurveTo(
      256 + Math.cos(a) * 90 + 20,
      256 + Math.sin(a) * 90,
      256 + Math.cos(a) * 200,
      256 + Math.sin(a) * 200,
    );
    g.stroke();
  }
  for (let i = 0; i < 620; i++) {
    const a = rng() * TAU,
      r = Math.sqrt(rng()) * 222,
      x = 256 + Math.cos(a) * r,
      y = 256 + Math.sin(a) * r,
      l = rng.range(12, 23),
      v = rng.range(0.55, 1.3) * (1.05 - r / 700);
    g.save();
    g.translate(x, y);
    g.rotate(rng() * TAU);
    g.fillStyle = birch ? css(124 * v, 146 * v, 52 * v) : css(66 * v, 108 * v, 42 * v);
    g.beginPath();
    g.moveTo(0, -l);
    g.quadraticCurveTo(l * 0.62, 0, 0, l);
    g.quadraticCurveTo(-l * 0.62, 0, 0, -l);
    g.fill();
    g.strokeStyle = 'rgba(220,235,160,.25)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -l);
    g.lineTo(0, l);
    g.stroke();
    g.restore();
  }
  return toTexture(c, true, false);
}
export function grassBlades() {
  const c = canvas(256, 128),
    g = c.getContext('2d'),
    rng = makeRng(181);
  for (let i = 0; i < 90; i++) {
    const x = rng.range(8, 248),
      h = rng.range(45, 122),
      b = rng.range(-22, 22),
      v = rng.range(0.6, 1.25);
    g.fillStyle = css(86 * v, 124 * v, 46 * v);
    g.beginPath();
    g.moveTo(x - 3, 128);
    g.quadraticCurveTo(x + b * 0.3, 128 - h * 0.6, x + b, 128 - h);
    g.quadraticCurveTo(x + b * 0.3 + 5, 128 - h * 0.5, x + 3, 128);
    g.fill();
  }
  return toTexture(c, true, false);
}
/** Вывеска магазина. */
export function sign(text, bg, fg, w = 1024, h = 160) {
  const c = canvas(w, h),
    g = c.getContext('2d'),
    gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, bg);
  gr.addColorStop(1, '#101010');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.28;
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 1;
  g.strokeStyle = fg;
  g.lineWidth = 6;
  g.strokeRect(9, 9, w - 18, h - 18);
  g.fillStyle = fg;
  let fs = h * 0.62;
  do {
    g.font = `900 ${fs}px "Arial Black","PT Sans",Arial,sans-serif`;
    fs -= 4;
  } while (g.measureText(text).width > w - 70);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 5);
  return toTexture(c, true, false);
}
/** Мягкая круглая частица / дым. */
export function softDot(noisy) {
  const n = 128,
    c = canvas(n),
    g = c.getContext('2d'),
    im = g.createImageData(n, n),
    a = tileNoise(n, 4, 4, 191);
  for (let i = 0; i < n * n; i++) {
    const r = Math.hypot((i % n) - 63.5, ((i / n) | 0) - 63.5) / 64,
      v = clamp(1 - r) ** 1.6 * (noisy ? clamp(a[i] * 2.2 - 0.35) : 1);
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255;
    im.data[i * 4 + 3] = v * 255;
  }
  g.putImageData(im, 0, 0);
  return toTexture(c, true, false);
}

// ───────────────────────── Лужи ─────────────────────────
// Маска (R — глубина, G/B — рябь). Массив нужен и физике: где вода, там брызги и скользко.
export const PUDDLE_TILE = 97,
  PUDDLE_N = 512;
export function puddleMask() {
  const n = PUDDLE_N,
    a = tileNoise(n, 12, 5, 201, 0.48),
    b = tileNoise(n, 26, 4, 202, 0.45),
    r1 = tileNoise(n, 64, 3, 203),
    r2 = tileNoise(n, 64, 3, 204);
  const depth = new Float32Array(n * n),
    data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    depth[i] = Math.floor(clamp((a[i] * 0.66 + b[i] * 0.34 - 0.2) / 0.6) * 255) / 255;
    data[i * 4] = depth[i] * 255;
    data[i * 4 + 1] = r1[i] * 255;
    data[i * 4 + 2] = r2[i] * 255;
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return { texture: t, depth };
}

/** Легендарный бетонный забор ПО-2 с «пирамидками». */
export function fencePO2() {
  const n = 512,
    s = new Surface(n, n, { color: '#a7a59e', height: 0.3, rough: 0.9 }),
    rng = makeRng(211);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = i * 124 + 12,
        y = j * 120 + 20,
        k = 116;
      const tri = (a, b, shade, hh) =>
        s.each({ color: css(168 * shade, 166 * shade, 158 * shade), height: hh }, (g) => {
          g.beginPath();
          g.moveTo(x + a[0] * k, y + a[1] * k);
          g.lineTo(x + b[0] * k, y + b[1] * k);
          g.lineTo(x + k / 2, y + k / 2);
          g.fill();
        });
      tri([0, 0], [1, 0], 1.18, 0.5);
      tri([1, 0], [1, 1], 0.95, 0.5);
      tri([1, 1], [0, 1], 0.7, 0.5);
      tri([0, 1], [0, 0], 1.02, 0.5);
      const g = s.h.createRadialGradient(x + k / 2, y + k / 2, 2, x + k / 2, y + k / 2, k * 0.6);
      g.addColorStop(0, '#fff');
      g.addColorStop(1, '#4a4a4a');
      s.h.fillStyle = g;
      s.h.fillRect(x, y, k, k);
    }
  s.rect(0, 0, 6, n, { color: '#45433f', height: 0.05 });
  stains(s, rng, 24, 0.3);
  const a = tileNoise(n, 5, 6, 212);
  s.pixels((i, x, y, q) => {
    const k = 0.7 + a[i] * 0.55;
    q[0] *= k;
    q[1] *= k;
    q[2] *= k;
  });
  return s.build(2);
}
