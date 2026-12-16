// Город: сетка 6×6 кварталов, дома, дворы, парк, стройка, рынок, кафе Кира и всё уличное барахло.
import * as THREE from 'three';
import { Batch } from './batch.js';
import { M, pictureMaterial } from './materials.js';
import * as T from './textures.js';
import { makeRng, TAU, lerp } from './util.js';
import { SHOP_INFO } from './products.js';

export const PITCH = 84,
  ROAD = 14,
  N = 6,
  HALF = (PITCH * N) / 2,
  BLOCK = PITCH - ROAD,
  CURB_H = 0.15,
  LIMIT = HALF + ROAD / 2 + 4.6;
export const roadPos = (k) => -HALF + k * PITCH;
export const blockCenter = (i) => -HALF + PITCH * (i + 0.5);
const HB = BLOCK / 2;

const PLAN = ['NHSGBR', 'HPSSHN', 'BSGMSH', 'HSMKPB', 'RBSSHN', 'NHPBRC'];
export const CAFE_BLOCK = [3, 3];

const SHOPS = [
  ['ПРОДУКТЫ 24', '#1c7a3c', '#ffffff'],
  ['ШЕСТЁРОЧКА', '#c8202a', '#ffffff'],
  ['АПТЕКА', '#0f8a5f', '#eafff4'],
  ['ЦВЕТЫ', '#8d2a6a', '#ffe9f6'],
  ['ПАРИКМАХЕРСКАЯ ЛОКОН', '#3b3f8f', '#ffffff'],
  ['ШАУРМА У АШОТА', '#d8801c', '#fff6d8'],
  ['РЕМОНТ ТЕЛЕФОНОВ', '#1d1f24', '#ffd83a'],
  ['ХЛЕБ', '#7a4a1e', '#fff0cf'],
  ['КНИГИ', '#274b5e', '#ffffff'],
  ['ЛОМБАРД', '#e2b512', '#1a1a1a'],
  ['ОБУВЬ', '#4e2430', '#ffffff'],
  ['ПИВОМИР', '#2a4a24', '#ffe27a'],
];

export class City {
  constructor(scene, images) {
    this.scene = scene;
    this.images = images;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.b = new Batch(M);
    this.rng = makeRng(2026);
    this.boxes = [];
    this.circles = [];
    this.spots = [];
    this.doors = []; // двери, в которые можно войти
    this.lamps = [];
    this.trees = { birch: [], poplar: [], bush: [] };
    this.grassAreas = [];
    this.fires = [];
    this.steam = [];
    this.parked = [];
    this.props = [];
    this.signKeys = SHOPS.map((s) => pictureMaterial(T.sign(...s, 1024, 128), { glow: 1.3 }));
    this.geo = {
      cyl8: new THREE.CylinderGeometry(1, 1, 1, 8),
      cyl16: new THREE.CylinderGeometry(1, 1, 1, 16),
      ball: new THREE.SphereGeometry(1, 12, 8),
      cone: new THREE.ConeGeometry(1, 1, 12),
    };
  }

  // ── столкновения ──
  solid(x, z, w, d, rot = 0, h = 10) {
    const o = {
      x,
      z,
      hw: w / 2,
      hd: d / 2,
      s: Math.sin(rot),
      c: Math.cos(rot),
      h,
      r: Math.hypot(w, d) / 2,
    };
    this.boxes.push(o);
    return o;
  }
  /** Машину припарковали / угнали: препятствие появляется и исчезает на ходу. */
  addBox(x, z, w, d, rot, h) {
    const o = this.solid(x, z, w, d, rot, h);
    this.boxes.pop();
    o.car = true;
    this.putBox(o, o.r + 2);
    return o;
  }
  removeBox(o) {
    for (const l of this.grid.values()) {
      const i = l.indexOf(o);
      if (i >= 0) l.splice(i, 1);
    }
  }
  post(x, z, r, h = 3) {
    this.circles.push({ x, z, r, h });
  }
  finalizeColliders() {
    this.cell = 21;
    this.grid = new Map();
    const put = (this.putBox = (o, r) => {
      for (let i = Math.floor((o.x - r) / this.cell); i <= Math.floor((o.x + r) / this.cell); i++)
        for (let j = Math.floor((o.z - r) / this.cell); j <= Math.floor((o.z + r) / this.cell); j++) {
          const k = i * 1000 + j;
          if (!this.grid.has(k)) this.grid.set(k, []);
          this.grid.get(k).push(o);
        }
    });
    for (const o of this.boxes) put(o, o.r + 2);
    for (const o of this.circles) put(o, o.r + 2);
  }
  near(x, z) {
    return this.grid.get(Math.floor(x / this.cell) * 1000 + Math.floor(z / this.cell)) || [];
  }
  /** Высота земли: тротуары на 15 см выше дороги. */
  ground(x, z) {
    const a = Math.abs(((((x + HALF + PITCH / 2) % PITCH) + PITCH) % PITCH) - PITCH / 2),
      b = Math.abs(((((z + HALF + PITCH / 2) % PITCH) + PITCH) % PITCH) - PITCH / 2);
    if (Math.abs(x) > HALF + ROAD / 2 || Math.abs(z) > HALF + ROAD / 2) return CURB_H;
    const k = Math.min(a, b) - ROAD / 2;
    return k <= -0.12 ? 0 : k >= 0.1 ? CURB_H : (CURB_H * (k + 0.12)) / 0.22;
  }

  // ── сборка ──
  *build() {
    this.roads();
    yield 'Расчерчиваем дороги';
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) this.block(i, j, PLAN[j][i]);
      yield `Квартал ${j + 1} из ${N}`;
    }
    this.outskirts();
    yield 'Ставим забор';
    this.crossings();
    yield 'Включаем светофоры';
    this.b.build(this.group);
    this.vegetation();
    this.finalizeColliders();
    yield 'Город готов';
  }

  roads() {
    const b = this.b,
      S = HALF + ROAD / 2,
      rng = this.rng;
    for (let i = -3; i < 3; i++)
      for (let j = -3; j < 3; j++) b.flat('road', (i + 0.5) * 88, (j + 0.5) * 88, 88, 88, 0);
    const white = '#e9e9e4',
      yellow = '#f0c23c';
    for (let k = 0; k <= N; k++)
      for (let m = 0; m < N; m++)
        for (const ns of [0, 1]) {
          const r = roadPos(k),
            c = blockCenter(m),
            L = BLOCK - 11,
            put = (off, along, w, l, col) =>
              ns
                ? b.flat('paint', r + off, c + along, w, l, 0.012, { color: col })
                : b.flat('paint', c + along, r + off, l, w, 0.012, { color: col });
          put(-0.13, 0, 0.13, L, white);
          put(0.13, 0, 0.13, L, white); // двойная сплошная
          for (let t = -L / 2 + 2; t < L / 2 - 1; t += 5.2) {
            put(-3.45, t, 0.12, 2.4, white);
            put(3.45, t, 0.12, 2.4, white);
          } // прерывистые
          put(-6.45, 0, 0.12, L, yellow);
          put(6.45, 0, 0.12, L, yellow);
          for (const e of [-1, 1]) {
            // стоп-линии и зебры
            put(e * -3.4, e * (L / 2 + 0.3), 6.2, 0.4, white);
            for (let x = -6; x <= 6; x += 1.2)
              put(x, e * (HB - 2.6), 0.6, 3, Math.round(x / 1.2) % 2 ? white : yellow);
          }
          if (rng.chance(0.85))
            b.flat(
              'manhole',
              ns ? r + rng.pick([-1.8, 1.8, 5]) : c + rng.range(-25, 25),
              ns ? c + rng.range(-25, 25) : r + rng.pick([-1.8, 1.8, 5]),
              0.95,
              0.95,
              0.014,
              { rot: rng() * 6, fit: true },
            );
          // решётки ливнёвки у бордюра
          const g = rng.range(-26, 26);
          for (let q = -4; q <= 4; q++)
            ns
              ? b.box('metal', r + 6.6, 0.005, c + g + q * 0.09, 0.5, 0.02, 0.05, { color: '#3a3735' })
              : b.box('metal', c + g + q * 0.09, 0.005, r + 6.6, 0.05, 0.02, 0.5, { color: '#3a3735' });
        }
  }

  rounded(cx, cz, half, r, seg = 6) {
    const p = [];
    for (const [sx, sz, a0] of [
      [1, 1, 0],
      [1, -1, 1],
      [-1, -1, 2],
      [-1, 1, 3],
    ])
      for (let i = 0; i <= seg; i++) {
        const a = Math.PI / 2 - ((a0 + i / seg) * Math.PI) / 2;
        p.push([cx + sx * (half - r) + Math.cos(a) * r, cz + sz * (half - r) + Math.sin(a) * r]);
      }
    return p;
  }

  block(i, j, type) {
    const x = blockCenter(i),
      z = blockCenter(j),
      b = this.b,
      rng = this.rng;
    const A = this.rounded(x, z, HB, 5),
      B = this.rounded(x, z, HB - 0.3, 4.7);
    b.strip('curb', A, A, CURB_H, 0);
    b.strip('curb', B, A, CURB_H, CURB_H); // гранитный бордюр
    b.poly('paving', B, CURB_H);
    const inner = {
      H: 'grass',
      N: 'grass',
      B: 'grass',
      P: 'grass',
      S: 'lot',
      G: 'paving',
      K: 'lot',
      R: 'dirt',
      M: 'lot',
      C: 'dirt',
    }[type];
    if (inner !== 'paving') {
      b.flat(inner, x, z, 60, 60, CURB_H + 0.012);
      if (inner === 'grass') this.grassAreas.push([x, z, 30]);
    }
    if (inner === 'grass')
      for (const [dx, dz, w, d] of [
        [0, 30, 60.4, 0.18],
        [0, -30, 60.4, 0.18],
        [30, 0, 0.18, 60.4],
        [-30, 0, 0.18, 60.4],
      ])
        b.box('curb', x + dx, CURB_H, z + dz, w, 0.09, d);
    ({
      H: this.khrushchevYard,
      N: this.towers,
      B: this.brickYard,
      S: this.avenue,
      G: this.business,
      P: this.park,
      K: this.cafe,
      R: this.garages,
      M: this.market,
      C: this.construction,
    })[type].call(this, x, z, rng);
    this.street(x, z, type, i, j);
  }

  /** Тротуары вокруг квартала: фонари, урны, лавки, остановки, деревья, точки бомжей. */
  street(x, z, type, i, j) {
    const b = this.b,
      rng = this.rng,
      cafe = type === 'K';
    for (let s = 0; s < 4; s++) {
      const rot = (s * Math.PI) / 2,
        sn = Math.sin(rot),
        cs = Math.cos(rot),
        W = (a, o) => [x + a * cs + o * sn, z - a * sn + o * cs]; // a — вдоль, o — наружу
      for (const a of [-24, 0, 24]) {
        if (cafe && a === 0 && s === 0) continue;
        const [px, pz] = W(a + (a ? 0 : 5.5), HB - 0.9);
        this.lamp(px, pz, rot);
      }
      for (const a of [-17, -8, 14.5])
        if (type !== 'K' && rng.chance(0.62)) {
          const [px, pz] = W(a + rng.range(-1, 1), HB - 1.5);
          b.box('dirt', px, CURB_H, pz, 1.3, 0.02, 1.3, { rot });
          this.tree(px, pz, rng.chance(0.35) ? 'birch' : 'poplar', rng.range(0.8, 1.15));
        }
      const [ux, uz] = W(rng.pick([-27, 27]), HB - 1);
      this.bin(ux, uz);
      if (rng.chance(0.5)) {
        const [bx, bz] = W(-12 + rng.range(-1, 1), HB - 4.2);
        this.bench(bx, bz, rot);
      }
      if (rng.chance(0.3) && !cafe) {
        const [bx, bz] = W(20, HB - 2.2);
        this.busStop(bx, bz, rot);
      } else if (rng.chance(0.45) && !cafe) {
        // место бомжа у дороги: сам на тротуаре, зона остановки — в правом ряду
        const a = rng.pick([-20.5, 18.5]),
          [bx, bz] = W(a, HB - 2.3),
          [qx, qz] = W(a, HB + 2.5);
        this.camp(bx, bz, rot, qx, qz);
      }
      if (rng.chance(0.35)) {
        const [bx, bz] = W(rng.range(-5, -2), HB - 3.8);
        this.hydrantOrBox(bx, bz, rot);
      }
    }
  }

  // ── дома ──
  /** Дом: nx×nz секций по 3.2 м, этажи по 2.9 м. Фасад смотрит в +z локально. */
  house(
    kind,
    x,
    z,
    nx,
    nz,
    floors,
    rot = 0,
    { shop = false, balconies = kind === 'panel' || kind === 'nine', tint, entrances = true } = {},
  ) {
    const b = this.b,
      rng = this.rng,
      w = nx * 3.2,
      d = nz * 3.2,
      g0 = shop ? 4 : 1.0,
      h = g0 + floors * 2.9,
      s = Math.sin(rot),
      c = Math.cos(rot);
    const L = (px, pz) => [x + px * c + pz * s, z - px * s + pz * c],
      y0 = CURB_H;
    const at = (mat, px, py, pz, ww, hh, dd, o = {}) => {
      const [a, q] = L(px, pz);
      b.box(mat, a, y0 + py, q, ww, hh, dd, { rot, ...o });
    };
    tint = tint || rng.pick(['#ffffff', '#f6efe4', '#e9eef2', '#f3e9dc']);
    if (shop) {
      b.box('shop', x, y0, z, w, 4, d, { rot, uv: [rng.int(0, 3) * 0.25, 0], top: false });
      at('concrete', 0, 3.85, 0, w + 0.5, 0.3, d + 0.5, { color: '#d8d2c6' });
    } else {
      at('concrete', 0, 0, 0, w + 0.16, g0, d + 0.16, { color: '#7c7873', top: true });
      for (let k = 0; k < nx; k += 2)
        at('matte', -w / 2 + 1.6 + k * 3.2, 0.35, d / 2 + 0.09, 0.8, 0.38, 0.03, { color: '#16181a' });
    }
    b.box(kind, x, y0 + g0, z, w, floors * 2.9, d, {
      rot,
      uv: [rng.int(0, 7) / 8, rng.int(0, 3) / 4],
      top: false,
      color: tint,
    });
    // кровля
    at('roof', 0, h, 0, w, 0.06, d);
    const pr = '#b8b4ab';
    for (const [px, pz, pw, pd] of [
      [0, d / 2, w + 0.5, 0.28],
      [0, -d / 2, w + 0.5, 0.28],
      [w / 2, 0, 0.28, d + 0.5],
      [-w / 2, 0, 0.28, d + 0.5],
    ]) {
      at('plaster', px, h - 0.1, pz, pw, 0.85, pd, { color: pr });
      at('metal', px, h + 0.75, pz, pw + 0.08, 0.05, pd + 0.1, { color: '#6d7478' });
    }
    if (kind === 'stucco')
      for (const sg of [1, -1]) {
        at('plaster', 0, h - 0.6, sg * (d / 2 + 0.25), w + 0.9, 0.35, 0.55, { color: '#efe7d6' });
        for (let k = 0; k < w; k += 0.8)
          at('plaster', -w / 2 + k + 0.4, h - 0.85, sg * (d / 2 + 0.18), 0.28, 0.26, 0.34, {
            color: '#efe7d6',
          });
      }
    for (let k = 0; k < nx / 4; k++) {
      const px = -w / 2 + 5 + k * 12.8;
      if (px > w / 2 - 2) break;
      at('brick', px, h, rng.range(-1, 1), 1.1, 1.5, 0.8, { uv: [0, 0.01], color: '#cfc5bb' });
      at('metal', px, h + 1.5, 0, 1.4, 0.08, 1.2, { color: '#555' });
    }
    {
      const [ax, az] = L(rng.range(-w / 3, w / 3), d / 4);
      b.rod('metal', [ax, y0 + h, az], [ax, y0 + h + 3.4, az], 0.035, 5, '#777');
      for (let q = 0; q < 4; q++)
        b.rod(
          'metal',
          [ax - 0.6 + q * 0.08, y0 + h + 2.2 + q * 0.3, az],
          [ax + 0.6 - q * 0.08, y0 + h + 2.2 + q * 0.3, az],
          0.015,
          4,
          '#888',
        );
    }
    if (kind === 'nine') at('plaster', 0, h, 0, 6.4, 2.6, 5, { color: '#a9a498' });
    // балконы с остеклением, бельём и хламом
    if (balconies)
      for (let f = shop ? 0 : 1; f < floors; f++)
        for (let k = 0; k < nx; k++) {
          if (k % 4 !== 1 && k % 4 !== 2) continue;
          if (kind === 'panel' && k % 4 === 2 && f % 2) continue;
          for (const sg of [1, -1]) {
            if (sg < 0 && k % 4 === 2) continue;
            const px = -w / 2 + (k + 0.5) * 3.2,
              py = g0 + f * 2.9 + 0.08,
              pz = sg * (d / 2 + 0.55),
              col = rng.pick(['#8fa9b5', '#b7a58a', '#9d6b58', '#7f9a7c', '#c9c4b8', '#b8b4ab']);
            at('concrete', px, py - 0.14, pz, 2.9, 0.14, 1.1, { color: '#b5b2aa', bottom: true });
            at('tin', px, py, pz + sg * 0.5, 2.9, 1.0, 0.05, { color: col });
            at('tin', px - 1.43, py, pz, 0.05, 1, 1.05, { color: col });
            at('tin', px + 1.43, py, pz, 0.05, 1, 1.05, { color: col });
            if (rng.chance(0.55)) {
              at('pane', px, py + 1, pz + sg * 0.5, 2.9, 1.45, 0.03, { top: false });
              for (const q of [-1.43, -0.48, 0.48, 1.43])
                at('matte', px + q, py + 1, pz + sg * 0.5, 0.07, 1.5, 0.07, { color: '#eceeed' });
              at('matte', px, py + 2.45, pz, 3, 0.09, 1.2, { color: '#dfe1e0' });
            } else if (rng.chance(0.5))
              for (let q = 0; q < 4; q++)
                at('cloth', px - 1 + q * 0.62, py + 1.05, pz + sg * 0.58, 0.5, rng.range(0.45, 0.85), 0.015, {
                  color: rng.pick(['#e9e9ee', '#c43b3b', '#3a5fa5', '#e0c35a', '#5b8f5a', '#d88ab0']),
                });
          }
        }
    // кондиционеры и водосток
    if (kind !== 'glass') {
      for (let k = 0; k < nx * 0.7; k++) {
        const px = -w / 2 + rng.int(0, nx - 1) * 3.2 + 0.28,
          py = g0 + rng.int(0, floors - 1) * 2.9 + 0.5,
          sg = rng.pick([1, -1]);
        at('enamel', px, py, sg * (d / 2 + 0.2), 0.72, 0.52, 0.32, { color: '#dcdcd6' });
        at('matte', px - 0.08, py + 0.08, sg * (d / 2 + 0.37), 0.4, 0.36, 0.02, { color: '#3d4042' });
      }
      for (const px of [-w / 2 + 0.12, w / 2 - 0.12])
        for (const sg of [1, -1]) {
          const [qx, qz] = L(px, sg * (d / 2 + 0.1));
          b.rod('metal', [qx, y0 + 0.25, qz], [qx, y0 + h, qz], 0.06, 6, '#9aa0a3');
        }
    }
    // подъезды
    if (entrances && !shop)
      for (let k = 2; k < nx; k += 4) {
        const px = -w / 2 + (k + 1) * 3.2 - 1.6 - 3.2,
          pz = d / 2;
        at('concrete', px, 0, pz + 1, 2.6, 0.3, 2, { color: '#a5a29b' });
        at('concrete', px, 2.75, pz + 1, 2.9, 0.18, 2.1, { color: '#bdb9b0', bottom: true });
        at('enamel', px, 0.3, pz + 0.12, 1.25, 2.15, 0.1, {
          color: rng.pick(['#5c3a2a', '#3f5344', '#4b4f58']),
        });
        at('metal', px + 0.42, 1.3, pz + 0.2, 0.05, 0.3, 0.06, { color: '#ddd' });
        at('matte', px + 0.95, 1.5, pz + 0.1, 0.4, 0.55, 0.05, { color: '#e8e6da' });
        at('lamp', px, 2.6, pz + 0.35, 0.3, 0.12, 0.18);
        for (const q of [-1.25, 1.25]) {
          const [qx, qz] = L(px + q, pz + 1.9);
          b.rod('metal', [qx, y0, qz], [qx, y0 + 2.8, qz], 0.045, 6, '#6b7a84');
        }
        const [bx, bz] = L(px + 3, pz + 1.6);
        this.bench(bx, bz, rot);
      }
    this.solid(x, z, w + 0.4, d + 0.4, rot, h);
    return { w, d, h, L };
  }
  /** Вывески и козырьки вдоль фасада. side: +1 фасад, -1 тыл. */
  signs(H, side, rot, every = 12.8, kind = null) {
    const r = rot + (side < 0 ? Math.PI : 0);
    for (let k = -H.w / 2 + every / 2, i = 0; k < H.w / 2; k += every, i++) {
      if (kind && i === 1) {
        this.shopDoor(H, rot, k, kind);
        continue;
      }
      const [sx, sz] = H.L(k, side * (H.d / 2 + 0.14)),
        key = this.rng.pick(this.signKeys);
      this.b.box(key, sx, CURB_H + 2.95, sz, 6.4, 0.8, 0.18, { rot: r, fit: true, top: false });
      if (this.rng.chance(0.5)) {
        const [ax, az] = H.L(k, side * (H.d / 2 + 0.75)),
          col = this.rng.pick(['#a5352f', '#2f6a4b', '#31558a', '#c98a2b']);
        for (let q = 0; q < 8; q++) {
          const [qx, qz] = H.L(k - 2.8 + q * 0.8, side * (H.d / 2 + 0.75));
          this.b.box('cloth', qx, CURB_H + 2.66, qz, 0.8, 0.04, 1.3, {
            rot: r,
            color: q % 2 ? '#f1ede2' : col,
          });
          this.b.box('cloth', qx, CURB_H + 2.42, qz + 0, 0.8, 0.26, 0.02, {
            rot: r,
            color: q % 2 ? '#f1ede2' : col,
          });
        }
      }
    }
  }

  /** Настоящий вход в магазин: портал, стеклянные двери, маркиза, большая вывеска и свет. */
  shopDoor(H, rot, k, kind) {
    const b = this.b,
      info = SHOP_INFO[kind],
      y = CURB_H,
      P = (a, o) => H.L(k + a, H.d / 2 + o),
      at = (m, a, yy, o, w, h, d, q = {}) => {
        const [x, z] = P(a, o);
        b.box(m, x, y + yy, z, w, h, d, { rot, ...q });
      };
    this.doorTex = this.doorTex || {};
    const key = (this.doorTex[kind] =
        this.doorTex[kind] || pictureMaterial(T.sign(...info.sign, 1400, 180), { glow: 1.6 })),
      win = (this.doorTex.win = this.doorTex.win || pictureMaterial(this.cafeInterior(), { glow: 1.5 })),
      col = info.sign[1];
    M[win].material.emissiveIntensity = 0.4;
    at('plaster', 0, 0, 0.2, 7.6, 3.85, 0.44, { color: col });
    at('plaster', 0, 3.85, 0.26, 7.9, 0.16, 0.66, { color: '#f0e6d4' });
    for (const s of [-1, 1]) {
      at(win, s * 2.4, 0.6, 0.44, 2.3, 2.1, 0.04, { fit: true, top: false });
      at('matte', s * 2.4, 0.5, 0.45, 2.5, 0.1, 0.1, { color: '#f0e6d4' });
      at('matte', s * 2.4, 2.7, 0.45, 2.5, 0.1, 0.1, { color: '#f0e6d4' });
      for (const e of [-1.2, 0, 1.2])
        at('matte', s * 2.4 + e, 0.6, 0.46, 0.08, 2.1, 0.08, { color: '#f0e6d4' });
      at('matte', s * 0.95, 0, 0.46, 0.14, 2.75, 0.14, { color: '#f0e6d4' });
      at(win, s * 0.45, 0.35, 0.44, 0.74, 2.1, 0.04, { fit: true, top: false });
      at('matte', s * 0.45, 0, 0.46, 0.86, 0.35, 0.06, { color: '#4a3020' });
      at('matte', s * 0.45, 2.45, 0.46, 0.86, 0.12, 0.06, { color: '#4a3020' });
      for (const e of [-0.4, 0.4])
        at('matte', s * 0.45 + e, 0.35, 0.46, 0.08, 2.1, 0.06, { color: '#4a3020' });
      at('metal', s * 0.1, 1.0, 0.55, 0.04, 0.6, 0.05, { color: '#e8c46a' });
      at('lamp', s * 3.4, 2.5, 0.5, 0.16, 0.3, 0.16);
      const [px, pz] = P(s * 3.3, 1.1);
      b.box('wood', px, y, pz, 0.8, 0.5, 0.5, { rot, color: '#b5804a' });
      for (let i = 0; i < 12; i++)
        b.at(
          'matte',
          this.geo.ball,
          px + this.rng.range(-0.3, 0.3),
          y + this.rng.range(0.55, 0.85),
          pz + this.rng.range(-0.15, 0.15),
          {
            s: this.rng.range(0.07, 0.15),
            color: this.rng.pick(['#3f7a35', '#4d8f3d', '#e3475c', '#f3c94a']),
          },
        );
      this.post(px, pz, 0.45, 0.6);
    }
    at(key, 0, 2.95, 0.5, 6.6, 0.82, 0.14, { fit: true, top: false });
    for (let q = 0; q < 10; q++) {
      const [x, z] = P(-1.8 + q * 0.4, 1.0);
      b.at('cloth', new THREE.BoxGeometry(0.4, 0.04, 1.25), x, y + 2.78, z, {
        ry: rot,
        rx: 0.3,
        color: q % 2 ? '#fff4e0' : col,
      });
    }
    at('matte', 0, 0.0, 1.0, 1.6, 0.03, 0.9, { color: '#3a2f28' });
    const [dx, dz] = P(0, 1.25),
      [rx, rz] = P(0, 6.4);
    this.doors.push({ x: dx, z: dz, h: rot, kind, name: info.name, rx, rz });
  }

  khrushchevYard(x, z, rng) {
    this.house('panel', x, z - 22, 15, 4, 5, 0);
    this.house('panel', x, z + 22, 15, 4, 5, Math.PI);
    if (rng.chance(0.6)) this.house('panel', x - 22.5, z, 5, 4, 5, Math.PI / 2);
    this.yard(x + 4, z, rng);
  }
  brickYard(x, z, rng) {
    this.house('brick', x - 21, z, 15, 4, rng.int(4, 6), Math.PI / 2, { balconies: true });
    this.house('brick', x + 17, z - 21, 8, 4, rng.int(6, 8), 0, { balconies: true });
    this.house('brick', x + 17, z + 21, 8, 4, rng.int(3, 5), Math.PI, { balconies: true });
    this.yard(x + 8, z, rng);
  }
  towers(x, z, rng) {
    this.house('nine', x - 17, z - 17, 7, 5, 9, 0);
    this.house('nine', x + 17, z + 17, 7, 5, rng.pick([9, 12]), Math.PI);
    this.house('nine', x + 18, z - 18, 6, 5, 9, 0);
    this.yard(x - 14, z + 14, rng);
  }
  yard(x, z, rng) {
    // двор: асфальт, площадка, машины, бельё
    const b = this.b;
    b.flat('lot', x, z + 6, 34, 6, CURB_H + 0.02);
    b.flat('lot', x + 15, z, 5, 18, CURB_H + 0.021);
    for (let k = 0; k < 3; k++)
      if (rng.chance(0.75))
        this.parked.push([x - 12 + k * 7.5, z + 6.8, Math.PI / 2 + (rng.chance(0.5) ? Math.PI : 0), rng()]);
    // песочница
    b.box('wood', x - 6, CURB_H, z - 3, 3.4, 0.3, 0.14, { color: '#d8473a' });
    b.box('wood', x - 6, CURB_H, z - 6.2, 3.4, 0.3, 0.14, { color: '#3f79c2' });
    b.box('wood', x - 7.7, CURB_H, z - 4.6, 0.14, 0.3, 3.2, { color: '#e2b53a' });
    b.box('wood', x - 4.3, CURB_H, z - 4.6, 0.14, 0.3, 3.2, { color: '#55a04e' });
    b.flat('dirt', x - 6, z - 4.6, 3.3, 3.1, CURB_H + 0.18, { color: '#ffe9b8' });
    // горка
    const gx = x + 2,
      gz = z - 5;
    for (const [a, c] of [
      [-0.45, -0.45],
      [0.45, -0.45],
      [-0.45, 0.45],
      [0.45, 0.45],
    ])
      b.rod('enamel', [gx + a, CURB_H, gz + c], [gx + a, CURB_H + 2.9, gz + c], 0.05, 6, '#e0a82e');
    b.box('enamel', gx, CURB_H + 1.7, gz, 1, 0.08, 1, { color: '#c8372e' });
    b.at('enamel', new THREE.BoxGeometry(0.75, 0.06, 3.2), gx, CURB_H + 0.95, gz + 1.85, {
      rx: 0.55,
      color: '#3f88d0',
    });
    b.at('enamel', this.geo.cone, gx, CURB_H + 3.2, gz, { s: [0.95, 0.8, 0.95], color: '#c8372e' });
    this.post(gx, gz, 0.8);
    // качели
    for (const q of [-1.3, 1.3]) {
      b.rod('enamel', [x + 7 + q, CURB_H, z - 6], [x + 7 + q, CURB_H + 2.4, z - 5], 0.05, 6, '#3f79c2');
      b.rod('enamel', [x + 7 + q, CURB_H, z - 4], [x + 7 + q, CURB_H + 2.4, z - 5], 0.05, 6, '#3f79c2');
    }
    b.rod('enamel', [x + 5.7, CURB_H + 2.4, z - 5], [x + 8.3, CURB_H + 2.4, z - 5], 0.05, 6, '#e0a82e');
    for (const q of [-0.5, 0.5]) {
      for (const e of [-0.2, 0.2])
        b.rod(
          'metal',
          [x + 7 + q + e, CURB_H + 2.4, z - 5],
          [x + 7 + q + e, CURB_H + 0.55, z - 5],
          0.012,
          4,
          '#999',
        );
      b.box('wood', x + 7 + q, CURB_H + 0.5, z - 5, 0.46, 0.05, 0.22, { color: '#d8473a' });
    }
    this.post(x + 7, z - 5, 1.3);
    this.dumpsters(x + 14.5, z - 9, 0);
    for (let k = 0; k < 7; k++) {
      const a = rng() * TAU,
        r = rng.range(7, 13);
      this.tree(
        x - 2 + Math.cos(a) * r,
        z - 2 + Math.sin(a) * r * 0.6 - 2,
        rng.pick(['birch', 'birch', 'poplar', 'bush']),
        rng.range(0.75, 1.15),
      );
    }
  }
  avenue(x, z, rng) {
    // «сталинки» с магазинами
    const A = this.house('stucco', x, z + 23.5, 17, 4, rng.int(4, 6), 0, { shop: true }),
      B = this.house(rng.pick(['stucco', 'brick']), x, z - 23.5, 17, 4, rng.int(3, 6), Math.PI, {
        shop: true,
      });
    const kinds = ['market', 'bakery', 'grill'],
      n = (this.avenues = (this.avenues || 0) + 1);
    this.signs(A, 1, 0, 12.8, kinds[n % 3]);
    this.signs(B, 1, Math.PI, 12.8, kinds[(n + 1) % 3]);
    if (rng.chance(0.7)) {
      const C = this.house(rng.pick(['stucco', 'brick']), x - 22, z, 7, 4, rng.int(3, 5), -Math.PI / 2, {
        shop: true,
      });
      this.signs(C, 1, -Math.PI / 2);
    }
    for (let k = 0; k < 6; k++) {
      this.b.flat('paint', x + 2 + k * 3.2, z + 2, 0.12, 5.2, CURB_H + 0.03, { color: '#ddd' });
      if (k < 5 && rng.chance(0.6))
        this.parked.push([x + 3.6 + k * 3.2, z + 2, rng.chance(0.5) ? 0 : Math.PI, rng()]);
    }
    this.dumpsters(x + 8, z - 13, 0);
    for (let k = 0; k < 4; k++)
      this.tree(x + 24 + rng.range(-2, 3), z - 10 + k * 6, 'birch', rng.range(0.7, 1));
    this.camp(x - 6, z - 11, 0, x - 6, z - 4.5);
  }
  business(x, z, rng) {
    const A = this.house('glass', x - 12, z - 10, 8, 8, rng.int(11, 15), 0, {
        entrances: false,
        balconies: false,
        tint: '#fff',
      }),
      B = this.house('glass', x + 16, z + 8, 6, 9, rng.int(6, 9), 0, {
        entrances: false,
        balconies: false,
        tint: '#dfe9ff',
      });
    const b = this.b;
    for (const H of [A, B]) {
      const [ex, ez] = H.L(0, H.d / 2 + 1.5);
      b.box('metal', ex, CURB_H + 3.2, ez, 7, 0.18, 3, { color: '#8e989e', bottom: true });
      b.box('pane', ex, CURB_H, ez - 1.35, 5, 3.2, 0.05);
      for (const q of [-3.2, 3.2])
        b.rod('metal', [ex + q, CURB_H, ez + 1.2], [ex + q, CURB_H + 3.2, ez + 1.2], 0.09, 10, '#c9d0d4');
    }
    for (let k = 0; k < 5; k++) {
      const px = x - 24 + k * 6,
        pz = z + 22;
      b.box('concrete', px, CURB_H, pz, 2.2, 0.6, 2.2, { color: '#c9c6c0' });
      this.post(px, pz, 1.4, 1);
      this.tree(px, pz, 'bush', 1.1, 0.5);
    }
    for (let k = 0; k < 8; k++) {
      const px = x - 28 + k * 8;
      b.at('metal', this.geo.cyl8, px, CURB_H + 0.4, z + 29.6, { s: [0.09, 0.8, 0.09], color: '#c9c9c9' });
      this.post(px, z + 29.6, 0.12, 0.8);
    }
    this.camp(x - 25, z + 14, Math.PI / 2, x - 20, z + 14);
  }
  park(x, z, rng) {
    const b = this.b;
    b.flat('paving', x, z, 4.5, 60, CURB_H + 0.02);
    b.flat('paving', x, z, 60, 4.5, CURB_H + 0.019);
    const ring = (r, y, n = 40) =>
      Array.from({ length: n }, (_, i) => [x + Math.sin((i / n) * TAU) * r, z + Math.cos((i / n) * TAU) * r]);
    b.poly('paving', ring(11), CURB_H + 0.024);
    // фонтан
    b.strip('curb', ring(5), ring(5), 0.75, CURB_H);
    b.strip('curb', ring(4.5), ring(5), 0.75, 0.75);
    b.strip('curb', ring(4.5), ring(4.5), CURB_H, 0.75);
    b.poly('water', ring(4.5), 0.55);
    b.at('curb', this.geo.cyl16, x, 1, z, { s: [0.5, 1.8, 0.5] });
    b.at('curb', new THREE.CylinderGeometry(1.5, 0.4, 0.4, 20), x, 2, z);
    b.at('curb', this.geo.cyl16, x, 2.7, z, { s: [0.2, 1, 0.2] });
    b.at('curb', new THREE.CylinderGeometry(0.75, 0.2, 0.28, 16), x, 3.3, z);
    this.post(x, z, 5.1, 3);
    this.fountain = this.fountain || [];
    this.fountain.push([x, 3.4, z]);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + 0.39;
      this.bench(x + Math.sin(a) * 9.4, z + Math.cos(a) * 9.4, a + Math.PI);
    }
    for (let k = 0; k < 34; k++) {
      const px = x + rng.range(-28, 28),
        pz = z + rng.range(-28, 28);
      if (Math.abs(px - x) < 4 || Math.abs(pz - z) < 4 || Math.hypot(px - x, pz - z) < 13) continue;
      this.tree(px, pz, rng.pick(['birch', 'poplar', 'poplar', 'bush']), rng.range(0.85, 1.35));
    }
    for (const q of [-1, 1])
      for (const e of [-18, 18]) {
        this.lamp(x + q * 3.2, z + e, 0, true);
      }
    this.camp(x + 14, z + 4.4, 0, x + 14, z - 0.6);
    this.camp(x - 17, z - 4.6, 0, x - 17, z + 0.5);
  }
  garages(x, z, rng) {
    const b = this.b;
    for (const [dz, r] of [
      [-20, 0],
      [-3, Math.PI],
      [5, 0],
      [22, Math.PI],
    ]) {
      b.box('garage', x - 3, CURB_H, z + dz, 44.8, 3, 6, { rot: r, uv: [rng.int(0, 3) / 4, 0], top: false });
      b.box('roof', x - 3, CURB_H + 3, z + dz, 45.4, 0.18, 6.5, { rot: r });
      this.solid(x - 3, z + dz, 45.2, 6.4, r, 3.2);
      for (let k = 0; k < 4; k++)
        b.at('tin', this.geo.cyl8, x - 20 + rng.range(0, 34), CURB_H + 3.6, z + dz, {
          s: [0.12, 1.2, 0.12],
          color: '#7a6a5c',
        });
    }
    this.water(x + 25, z - 18);
    for (let k = 0; k < 9; k++) this.tire(x + 22 + rng.range(-2, 4), z + 2 + rng.range(-5, 8), rng);
    this.parked.push([x - 10, z - 11.5, Math.PI / 2, rng()], [x + 6, z + 13.5, -Math.PI / 2, rng()]);
    this.camp(x + 24, z + 18, Math.PI, x + 24, z + 11);
    for (let k = 0; k < 5; k++) this.tree(x - 28, z - 20 + k * 10, 'bush', rng.range(0.8, 1.4));
  }
  water(x, z) {
    // водонапорная башня
    const b = this.b;
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + 0.4;
      b.rod(
        'metal',
        [x + Math.cos(a) * 2.4, CURB_H, z + Math.sin(a) * 2.4],
        [x + Math.cos(a) * 1.5, 13, z + Math.sin(a) * 1.5],
        0.13,
        8,
        '#7d5a48',
      );
    }
    b.at('tin', this.geo.cyl16, x, 15, z, { s: [2.5, 4.4, 2.5], color: '#a86f55', uv: [5, 2] });
    b.at('tin', new THREE.ConeGeometry(2.8, 1.6, 16), x, 18, z, { color: '#6e4a3c' });
    this.post(x, z, 2.7, 18);
  }
  market(x, z, rng) {
    // рынок с палатками и парковка
    const b = this.b,
      cols = ['#b8322c', '#2f6aa8', '#2d8050', '#d08a24', '#7a3f8c'];
    for (let r = 0; r < 2; r++)
      for (let k = 0; k < 8; k++) {
        const px = x - 25 + k * 5.2,
          pz = z - 22 + r * 11,
          col = cols[(k + r * 2) % 5];
        for (const [a, c] of [
          [-2, -1.4],
          [2, -1.4],
          [-2, 1.4],
          [2, 1.4],
        ])
          b.rod('metal', [px + a, CURB_H, pz + c], [px + a, CURB_H + 2.5, pz + c], 0.035, 5, '#aaa');
        for (let q = 0; q < 8; q++)
          for (const sg of [-1, 1])
            b.at(
              'cloth',
              new THREE.BoxGeometry(0.57, 0.03, 1.75),
              px - 2 + q * 0.57,
              CURB_H + 2.75,
              pz + sg * 0.78,
              { rx: sg * 0.42, color: q % 2 ? '#f0ece2' : col },
            );
        b.box('wood', px, CURB_H, pz, 3.8, 0.85, 1.1);
        for (let q = 0; q < 12; q++) {
          const fc = rng.pick(['#d2402c', '#e59a22', '#6fa332', '#f0c93a', '#8d3d77']);
          for (let m = 0; m < 3; m++)
            b.at(
              'enamel',
              new THREE.SphereGeometry(1, 7, 5),
              px - 1.7 + q * 0.31,
              CURB_H + 0.93,
              pz - 0.35 + m * 0.33,
              { s: 0.13, color: fc },
            );
        }
        this.solid(px, pz, 4, 1.4, 0, 2.6);
      }
    const H = this.house('brick', x + 22, z - 16, 4, 8, 2, 0, { shop: true, balconies: false });
    this.signs(H, 1, 0);
    for (let k = 0; k <= 9; k++) {
      b.flat('paint', x - 26 + k * 3.1, z + 16, 0.12, 5.4, CURB_H + 0.03, { color: '#ddd' });
      if (k < 9 && rng.chance(0.55))
        this.parked.push([x - 24.4 + k * 3.1, z + 16, rng.chance(0.5) ? 0 : Math.PI, rng()]);
    }
    this.camp(x + 12, z + 20, Math.PI, x + 12, z + 12);
    this.camp(x - 5, z - 2.5, 0, x - 5, z + 4);
    this.dumpsters(x + 25, z + 22, 0);
  }
  construction(x, z, rng) {
    const b = this.b;
    for (let f = 0; f < 6; f++) {
      const y = CURB_H + f * 3.4;
      b.box('concrete', x - 4, y + 3.1, z - 4, 30, 0.3, 20, { bottom: true, color: '#c5c2bb' });
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 3; j++)
          b.box('concrete', x - 17.5 + i * 6.75, y, z - 12.5 + j * 8.5, 0.55, 3.1, 0.55, {
            color: '#b5b2ab',
          });
      if (f < 3)
        for (let i = 0; i < 4; i++)
          if (rng.chance(0.6))
            b.box('brick', x - 14.1 + i * 6.75, y, z + 5.6, 6.2, rng.range(1, 3.1), 0.35, { uv: [0, 0.0] });
    }
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 3; j++)
        for (let q = 0; q < 4; q++)
          b.rod(
            'metal',
            [x - 17.6 + i * 6.75 + (q % 2) * 0.25, CURB_H + 20.4, z - 12.6 + j * 8.5 + (q > 1) * 0.25],
            [x - 17.6 + i * 6.75 + (q % 2) * 0.25, CURB_H + 21.7, z - 12.6 + j * 8.5 + (q > 1) * 0.25],
            0.02,
            4,
            '#8a5238',
          );
    this.solid(x - 4, z - 4, 30, 20, 0, 21);
    const cx = x + 22,
      cz = z + 14,
      H = 38,
      Y = '#e0a11e',
      lat = (A, B, w, n) => {
        const d = [0, 1, 2].map((i) => (B[i] - A[i]) / n),
          v = Math.abs(d[1]) > 0.1,
          o = v
            ? [
                [-w, 0, -w],
                [w, 0, -w],
                [w, 0, w],
                [-w, 0, w],
              ]
            : [
                [0, -w, -w],
                [0, -w, w],
                [0, w, 0],
              ];
        const P = (i, q) => [A[0] + d[0] * i + q[0], A[1] + d[1] * i + q[1], A[2] + d[2] * i + q[2]];
        for (const q of o) b.rod('enamel', P(0, q), P(n, q), 0.08, 5, Y);
        for (let i = 0; i < n; i++)
          for (let k = 0; k < o.length; k++)
            b.rod('enamel', P(i, o[k]), P(i + 1, o[(k + 1) % o.length]), 0.04, 4, Y);
      };
    lat([cx, 0, cz], [cx, H, cz], 0.8, 18);
    lat([cx + 9, H, cz], [cx - 34, H, cz], 0.6, 22);
    b.box('concrete', cx + 8, H - 2.6, cz, 3, 2.2, 1.6);
    b.box('enamel', cx + 1, H - 2.4, cz + 1.4, 1.6, 2, 1.6, { color: '#e8e4da' });
    b.rod('metal', [cx - 22, H, cz], [cx - 22, 24, cz], 0.03, 4, '#333');
    b.box('concrete', cx, 0, cz, 4.5, 0.8, 4.5);
    this.solid(cx, cz, 4.5, 4.5, 0, 38);
    for (let k = 0; k < 4; k++)
      b.at(
        'dirt',
        new THREE.ConeGeometry(rng.range(2, 3.4), rng.range(1.2, 2.2), 14),
        x - 20 + k * 6,
        CURB_H + 0.8,
        z + 18,
        {},
      );
    for (let k = 0; k < 4; k++) this.post(x - 20 + k * 6, z + 18, 2, 1.5);
    for (let k = 0; k < 10; k++)
      b.box('concrete', x + 20, CURB_H + (k % 5) * 0.24, z - 18 + (k > 4) * 4, 6, 0.22, 1.3, {
        rot: 0.04 * (k % 3),
      });
    this.solid(x + 20, z - 16, 6.4, 6, 0, 1.2);
    this.camp(x + 2, z + 24, 0, x + 2, z + 14);
  }

  // ── кафе Кира ──
  cafe(x, z, rng) {
    const b = this.b,
      cz = z + 4,
      W = 24,
      D = 14,
      Hh = 5.2,
      front = cz + D / 2;
    b.box('brick', x, CURB_H, cz, W, 0.9, D, { color: '#b79a88', uv: [0, 0], top: true });
    b.box('plaster', x, CURB_H + 0.9, cz, W, Hh - 0.9, D, { color: '#6b3220' });
    b.box('plaster', x, CURB_H + Hh, cz, W + 0.8, 0.5, D + 0.8, { color: '#f0692a' });
    b.box('plaster', x, CURB_H + Hh + 0.5, cz, W + 0.3, 0.5, D + 0.3, { color: '#4a2016' });
    b.box('roof', x, CURB_H + Hh + 0.95, cz, W, 0.1, D);
    const win = (wx, wz, w, rot) => {
      b.box('wood', wx, CURB_H + 0.95, wz, w + 0.3, 2.8, 0.16, { rot, color: '#d9b07a' });
      b.box(
        this.cafeWin,
        wx + Math.sin(rot) * 0.09,
        CURB_H + 1.08,
        wz + Math.cos(rot) * 0.09,
        w,
        2.54,
        0.04,
        { rot, fit: true, top: false },
      );
      for (const q of [-0.5, 0, 0.5])
        b.box(
          'wood',
          wx + Math.cos(rot) * q * w + Math.sin(rot) * 0.13,
          CURB_H + 1.05,
          wz - Math.sin(rot) * q * w + Math.cos(rot) * 0.13,
          0.09,
          2.6,
          0.07,
          { rot, color: '#5a3018' },
        );
    };
    this.cafeWin = pictureMaterial(this.cafeInterior(), { glow: 1.5 });
    M[this.cafeWin].material.emissiveIntensity = 0.35;
    for (const q of [-8.6, -4.4, 4.4, 8.6]) win(x + q, front, 3.5, 0);
    for (const q of [-3.5, 2]) {
      win(x + W / 2, cz + q, 4, Math.PI / 2);
      win(x - W / 2, cz + q, 4, -Math.PI / 2);
    }
    // дверь и козырёк
    b.box('wood', x, CURB_H, front + 0.05, 2.5, 3, 0.2, { color: '#a9713c' });
    b.box(this.cafeWin, x, CURB_H + 0.5, front + 0.18, 1.9, 2.2, 0.04, { fit: true, top: false });
    b.box('metal', x + 0.12, CURB_H + 1.1, front + 0.26, 0.06, 0.8, 0.06, { color: '#e8c46a' });
    b.box('metal', x - 0.12, CURB_H + 1.1, front + 0.26, 0.06, 0.8, 0.06, { color: '#e8c46a' });
    for (let q = 0; q < 30; q++) {
      const col = q % 2 ? '#fff4e0' : '#e8551f';
      b.at('cloth', new THREE.BoxGeometry(0.8, 0.05, 1.9), x - 11.6 + q * 0.8, CURB_H + 4.05, front + 0.85, {
        rx: 0.42,
        color: col,
      });
      b.box('cloth', x - 11.6 + q * 0.8, CURB_H + 3.36, front + 1.72, 0.8, 0.32, 0.03, { color: col });
    }
    // логотип с фото на крыше
    this.logoKey = pictureMaterial(this.images.logo, { glow: 0.85, transparent: true, double: true });
    b.quad(
      this.logoKey,
      [x - 5.4, 6.1, front + 0.1],
      [x + 5.4, 6.1, front + 0.1],
      [x + 5.4, 17.5, front + 0.1],
      [x - 5.4, 17.5, front + 0.1],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    );
    for (const q of [-3, 3]) {
      b.rod('metal', [x + q, 6, front - 0.1], [x + q, 12, front - 0.1], 0.09, 8, '#444');
      b.rod('metal', [x + q, 6, front - 3], [x + q, 11, front - 0.1], 0.06, 8, '#444');
    }
    const tx = pictureMaterial(T.sign('ГОРЯЧИЙ · ТОЧНЫЙ · ТРУД', '#3b170d', '#ffc56b', 1400, 110), {
      glow: 1.6,
    });
    b.box(tx, x, CURB_H + 4.45, front + 0.35, 13, 0.95, 0.16, { fit: true, top: false });
    const bk = pictureMaterial(T.sign('КИР КАФЕ', '#6b2414', '#fff'), { glow: 1.3 });
    b.box(bk, x, CURB_H + 3.4, cz - D / 2 - 0.1, 9, 1.4, 0.16, { rot: Math.PI, fit: true, top: false });
    // труба и вентиляция
    b.box('brick', x + 8, CURB_H + Hh + 1, cz - 3, 1.3, 2.6, 1.3, { uv: [0, 0.01] });
    this.steam.push([x + 8, CURB_H + Hh + 3.8, cz - 3]);
    b.box('metal', x - 7, CURB_H + Hh + 1, cz - 2, 3, 1.2, 2, { color: '#b5babd' });
    b.at('metal', this.geo.cyl16, x - 7, CURB_H + Hh + 2.3, cz - 2, {
      s: [0.6, 0.25, 0.6],
      color: '#7c8285',
    });
    // терраса
    for (let k = 0; k < 2; k++)
      for (const sg of [-1, 1]) {
        const px = x + sg * (15.5 + k * 5),
          pz = front - 2 - k * 1.5,
          um = k ? '#fff0dc' : '#e8551f';
        b.at('wood', this.geo.cyl16, px, CURB_H + 0.74, pz, { s: [0.62, 0.06, 0.62], color: '#e6bd86' });
        b.rod('metal', [px, CURB_H, pz], [px, CURB_H + 2.7, pz], 0.035, 8, '#666');
        b.at('cloth', new THREE.ConeGeometry(1.75, 0.75, 8, 1, true), px, CURB_H + 2.6, pz, { color: um });
        for (let q = 0; q < 3; q++) {
          const a = (q / 3) * TAU + 0.5;
          this.chair(px + Math.cos(a) * 1.15, pz + Math.sin(a) * 1.15, -a + Math.PI / 2);
        }
        this.post(px, pz, 1.1, 1);
      }
    for (const q of [-10, -2.6, 2.6, 10]) {
      b.box('wood', x + q, CURB_H, front + 1.7, 1.5, 0.5, 0.5, { color: '#c98f55' });
      for (let m = 0; m < 14; m++)
        b.at(
          'matte',
          this.geo.ball,
          x + q + rng.range(-0.65, 0.65),
          CURB_H + rng.range(0.55, 0.85),
          front + 1.7 + rng.range(-0.2, 0.2),
          {
            s: rng.range(0.06, 0.15),
            color: rng.pick(['#3f7a35', '#4d8f3d', '#e3475c', '#f3c94a', '#f5f0e6']),
          },
        );
    }
    this.solid(x, cz, W + 0.6, D + 0.6, 0, 16);
    for (const s of [-1, 1]) this.solid(x + s * 6.3, front + 1.6, 9.4, 0.9, 0, 1);
    this.doors.push({ x, z: front + 1.25, h: 0, kind: 'cafe', name: 'Кир кафе', rx: x, rz: front + 9.2 });
    this.cafePos = { x, z: front + 9.2, kirX: x + 3.2, kirZ: front + 3.4, front, bx: x, bz: cz };
    // разметка зоны загрузки
    for (let k = 0; k < 10; k++)
      b.flat('paint', x - 8 + k * 1.78, front + 6.1, 1.0, 0.35, CURB_H + 0.03, {
        color: '#ffb13a',
        rot: 0.6,
      });
    b.box('matte', x - 13.5, CURB_H, front + 5, 0.16, 3.2, 0.16, { color: '#222' });
    const ar = pictureMaterial(T.sign('ЗАХОДИ, КОРМИ ►', '#e8551f', '#ffffff', 512, 160), {
      glow: 1.4,
      double: true,
    });
    b.box(ar, x - 13.5, CURB_H + 2.3, front + 5.1, 3, 0.95, 0.1, { fit: true, top: false });
    this.post(x - 13.5, front + 5, 0.2);
    for (let k = 0; k < 7; k++)
      this.parked.length < 0 ||
        b.flat('paint', x - 10 + k * 3.2, z - 14, 0.12, 5.4, CURB_H + 0.03, { color: '#ddd' });
    this.parked.push([x - 5.2, z - 14, 0, 0.31], [x + 4.4, z - 14, Math.PI, 0.77]);
    for (const [px, pz, k] of [
      [-27, -24, 'birch'],
      [27, -24, 'birch'],
      [-27, -14, 'bush'],
      [27, -14, 'bush'],
      [-28, 2, 'birch'],
      [28, 2, 'birch'],
      [-20, -27, 'poplar'],
      [20, -27, 'poplar'],
    ])
      this.tree(x + px, z + pz, k, rng.range(0.9, 1.2));
    this.dumpsters(x + 16, z - 9, 0);
    this.camp(x - 18, z - 24, 0, x - 12, z - 20);
  }
  cafeInterior() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 384;
    const g = c.getContext('2d'),
      r = makeRng(5),
      gr = g.createLinearGradient(0, 0, 0, 384);
    gr.addColorStop(0, '#ffcf87');
    gr.addColorStop(0.6, '#b8672d');
    gr.addColorStop(1, '#4a2211');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 384);
    g.fillStyle = '#5a2c16';
    g.fillRect(0, 250, 512, 70);
    g.fillStyle = '#8a4b24';
    g.fillRect(0, 240, 512, 12);
    for (let s = 0; s < 3; s++) {
      g.fillStyle = '#6b3719';
      g.fillRect(40, 90 + s * 45, 430, 6);
      for (let i = 0; i < 24; i++) {
        g.fillStyle = `hsl(${r.int(10, 60)},60%,${r.int(35, 75)}%)`;
        const h = r.range(12, 32);
        g.fillRect(46 + i * 17.6, 90 + s * 45 - h, 11, h);
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = 70 + i * 125,
        q = g.createRadialGradient(x, 50, 2, x, 50, 80);
      q.addColorStop(0, '#fffbe0');
      q.addColorStop(1, 'rgba(255,220,140,0)');
      g.fillStyle = q;
      g.fillRect(x - 80, 0, 160, 140);
      g.fillStyle = '#2a140a';
      g.fillRect(x - 1, 0, 2, 38);
      g.beginPath();
      g.moveTo(x - 18, 50);
      g.lineTo(x, 34);
      g.lineTo(x + 18, 50);
      g.fill();
    }
    g.fillStyle = 'rgba(30,12,6,.85)';
    for (let i = 0; i < 4; i++) {
      const x = r.range(40, 470);
      g.beginPath();
      g.arc(x, 262, 20, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(x, 335, 38, 60, 0, 0, TAU);
      g.fill();
    }
    const s = g.createLinearGradient(0, 0, 512, 384);
    s.addColorStop(0.3, 'rgba(255,255,255,0)');
    s.addColorStop(0.42, 'rgba(255,255,255,.22)');
    s.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, 512, 384);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // ── мелочи ──
  chair(x, z, rot) {
    const b = this.b,
      s = Math.sin(rot),
      c = Math.cos(rot);
    b.box('wood', x, CURB_H + 0.43, z, 0.44, 0.05, 0.44, { rot, color: '#d8a868' });
    b.box('wood', x - s * 0.2, CURB_H + 0.48, z - c * 0.2, 0.44, 0.5, 0.04, { rot, color: '#d8a868' });
    for (const [a, q] of [
      [-0.18, -0.18],
      [0.18, -0.18],
      [-0.18, 0.18],
      [0.18, 0.18],
    ])
      b.rod('metal', [x + a, CURB_H, z + q], [x + a, CURB_H + 0.43, z + q], 0.018, 4, '#333');
  }
  lamp(x, z, rot, small) {
    const b = this.b,
      s = Math.sin(rot),
      c = Math.cos(rot),
      h = small ? 4 : 8.2,
      y = CURB_H;
    b.at('metal', this.geo.cyl8, x, y + 0.35, z, { s: [0.17, 0.7, 0.17], color: '#4a5054' });
    b.rod('metal', [x, y, z], [x, y + h, z], 0.1, 8, '#6a7276', 0.06);
    const ox = small ? 0 : 2.1,
      lx = x + s * ox,
      lz = z + c * ox;
    if (!small) {
      b.rod('metal', [x, y + h - 0.1, z], [x + s * 1.1, y + h + 0.45, z + c * 1.1], 0.045, 6, '#6a7276');
      b.rod('metal', [x + s * 1.1, y + h + 0.45, z + c * 1.1], [lx, y + h + 0.45, lz], 0.045, 6, '#6a7276');
      b.box('metal', lx, y + h + 0.4, lz, 0.36, 0.13, 0.85, { rot, color: '#4c5357' });
      b.box('lamp', lx, y + h + 0.35, lz, 0.28, 0.05, 0.7, { rot, bottom: true });
    } else {
      b.at('lamp', this.geo.ball, x, y + h + 0.2, z, { s: 0.26 });
    }
    b.flat('glow', lx, lz, small ? 9 : 15, small ? 9 : 15, small ? CURB_H + 0.05 : 0.05, { fit: true });
    this.lamps.push([lx, y + h + 0.2, lz]);
    this.post(x, z, 0.16, 8);
  }
  bin(x, z) {
    this.b.at('metal', new THREE.CylinderGeometry(0.27, 0.22, 0.75, 12, 1), x, CURB_H + 0.42, z, {
      color: '#3e5a4a',
    });
    this.b.at('matte', this.geo.cyl16, x, CURB_H + 0.8, z, { s: [0.23, 0.02, 0.23], color: '#111' });
    this.post(x, z, 0.27, 0.8);
  }
  bench(x, z, rot) {
    const b = this.b,
      s = Math.sin(rot),
      c = Math.cos(rot),
      L = (a, o) => [x + a * c + o * s, z - a * s + o * c];
    for (let k = 0; k < 3; k++) {
      const [px, pz] = L(0, -0.14 + k * 0.15);
      b.box('wood', px, CURB_H + 0.44, pz, 1.8, 0.05, 0.12, { rot, color: '#c98d50' });
      const [qx, qz] = L(0, -0.27);
      b.box('wood', qx, CURB_H + 0.58 + k * 0.15, qz, 1.8, 0.11, 0.04, { rot, color: '#c98d50' });
    }
    for (const q of [-0.75, 0.75]) {
      const [px, pz] = L(q, 0);
      b.box('metal', px, CURB_H, pz, 0.07, 0.44, 0.5, { rot, color: '#2b2e30' });
      const [qx, qz] = L(q, -0.24);
      b.box('metal', qx, CURB_H + 0.4, qz, 0.06, 0.65, 0.05, { rot, color: '#2b2e30' });
    }
    this.solid(x, z, 1.9, 0.6, rot, 0.9);
  }
  busStop(x, z, rot) {
    const b = this.b,
      s = Math.sin(rot),
      c = Math.cos(rot),
      L = (a, o) => [x + a * c + o * s, z - a * s + o * c],
      B = (m, a, y, o, w, h, d, k) => {
        const [px, pz] = L(a, o);
        b.box(m, px, CURB_H + y, pz, w, h, d, { rot, ...k });
      };
    for (const a of [-2.1, 2.1])
      for (const o of [-0.9, 0.6]) B('metal', a, 0, o, 0.1, 2.5, 0.1, { color: '#34495a' });
    B('metal', 0, 2.5, -0.1, 4.8, 0.14, 2.2, { color: '#2d5f93', bottom: true });
    B('pane', 0, 0.3, -0.9, 4.1, 2, 0.04);
    B('pane', -2.1, 0.3, -0.15, 0.04, 2, 1.4);
    B('wood', 0, 0.45, -0.55, 3.2, 0.06, 0.45);
    B('metal', -1.2, 0, -0.55, 0.08, 0.45, 0.3, { color: '#444' });
    B('metal', 1.2, 0, -0.55, 0.08, 0.45, 0.3, { color: '#444' });
    this.busKey =
      this.busKey ||
      pictureMaterial(T.sign('ОСТАНОВКА  А 7  Т 12', '#2d5f93', '#fff', 1024, 100), { glow: 1 });
    B(this.busKey, 0, 2.62, 1.02, 4.4, 0.4, 0.06, { fit: true, top: false });
    const [px, pz] = L(0, -0.9);
    this.solid(px, pz, 4.4, 0.25, rot, 2.5);
  }
  hydrantOrBox(x, z, rot) {
    const b = this.b;
    if (this.rng.chance(0.5)) {
      b.box('enamel', x, CURB_H, z, 1.2, 1.35, 0.5, { rot, color: '#8a9499' });
      b.box('matte', x, CURB_H + 1.35, z, 1.3, 0.06, 0.6, { rot, color: '#5a6266' });
      this.solid(x, z, 1.2, 0.5, rot, 1.4);
    } else {
      b.box('enamel', x, CURB_H, z, 1.1, 1.6, 0.16, { rot, color: '#d8d4c8' });
      for (let k = 0; k < 6; k++)
        b.box('cloth', x - 0.32 + (k % 3) * 0.32 + 0, CURB_H + 0.6 + (k > 2) * 0.42, z, 0.26, 0.34, 0.2, {
          rot,
          color: this.rng.pick(['#fff', '#ffe36a', '#b7e3ff', '#ffc6c6']),
        });
      this.solid(x, z, 1.1, 0.3, rot, 1.6);
    }
  }
  dumpsters(x, z, rot) {
    const b = this.b;
    for (let k = 0; k < 3; k++) {
      const px = x + (k - 1) * 1.7;
      b.box('enamel', px, CURB_H + 0.12, z, 1.45, 1.05, 1, { rot, color: '#2f6a46' });
      b.box('matte', px, CURB_H + 1.17, z, 1.5, 0.08, 1.05, { color: k === 1 ? '#1b1b1b' : '#26563a' });
      for (const q of [-0.6, 0.6])
        b.at('matte', this.geo.cyl8, px + q, CURB_H + 0.07, z + 0.4, {
          rz: Math.PI / 2,
          s: [0.07, 0.06, 0.07],
          color: '#111',
        });
    }
    b.box('tin', x, CURB_H, z - 0.9, 5.8, 1.7, 0.06, { color: '#8a9a88' });
    b.box('tin', x - 2.9, CURB_H, z - 0.1, 0.06, 1.7, 1.6, { color: '#8a9a88' });
    b.box('tin', x + 2.9, CURB_H, z - 0.1, 0.06, 1.7, 1.6, { color: '#8a9a88' });
    for (let k = 0; k < 4; k++)
      b.at('enamel', this.geo.ball, x - 2 + k * 1.3, CURB_H + 0.25, z + 1, {
        s: [0.35, 0.28, 0.3],
        color: '#17181b',
      });
    this.solid(x, z - 0.2, 5.9, 1.9, rot, 1.7);
  }
  tire(x, z, rng) {
    const n = rng.int(1, 3);
    for (let k = 0; k < n; k++)
      this.b.at('matte', new THREE.TorusGeometry(0.26, 0.1, 8, 16), x, CURB_H + 0.1 + k * 0.2, z, {
        rx: Math.PI / 2,
        color: '#1b1b1c',
      });
    this.post(x, z, 0.34, 0.5);
  }
  tree(x, z, kind, s, dy = 0) {
    this.trees[kind].push([x, CURB_H + dy, z, s, this.rng() * TAU]);
    if (kind !== 'bush') this.post(x, z, 0.22 * s, 5);
  }
  /** Стоянка бомжа: картонка, ящик, бочка с огнём. (qx,qz) — куда подъехать. */
  camp(x, z, rot, qx, qz) {
    const b = this.b,
      rng = this.rng,
      s = Math.sin(rot),
      c = Math.cos(rot),
      L = (a, o) => [x + a * c + o * s, z - a * s + o * c];
    const put = (m, a, y, o, w, h, d, k = {}) => {
      const [px, pz] = L(a, o);
      b.box(m, px, CURB_H + y, pz, w, h, d, { rot: rot + (k.r || 0), ...k });
    };
    put('cloth', 0, 0.01, 0, 2, 0.03, 1.2, { color: '#b58a5a', r: 0.12 });
    put('cloth', -1.7, 0, -0.5, 0.75, 0.6, 0.7, { color: '#c09866', r: 0.3 });
    put('cloth', -1.7, 0.6, -0.5, 0.6, 0.45, 0.5, { color: '#aa8352', r: -0.2 });
    put('cloth', -1.2, 0, -0.9, 0.5, 0.4, 0.5, { color: '#c8a272', r: 0.7 });
    const [fx, fz] = L(1.65, -0.3);
    b.at('metal', this.geo.cyl16, fx, CURB_H + 0.45, fz, { s: [0.32, 0.9, 0.32], color: '#7a4b30' });
    b.at('metal', new THREE.TorusGeometry(0.32, 0.025, 6, 18), fx, CURB_H + 0.9, fz, {
      rx: Math.PI / 2,
      color: '#5b3a28',
    });
    this.fires.push([fx, CURB_H + 0.95, fz]);
    this.post(fx, fz, 0.36, 1);
    for (let k = 0; k < 4; k++) {
      const [px, pz] = L(rng.range(-1.3, 1.1), rng.range(-0.9, -0.4));
      b.at('enamel', this.geo.cyl8, px, CURB_H + 0.13, pz, {
        s: [0.04, 0.26, 0.04],
        color: rng.pick(['#2c5a33', '#5b3a1e', '#9fb7bd']),
      });
    }
    this.spots.push({ x, z, rot, qx, qz });
  }
  crossings() {
    // светофоры
    const b = this.b;
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) {
        const x = roadPos(i),
          z = roadPos(j);
        for (let k = 0; k < 4; k++) {
          const rot = (k * Math.PI) / 2,
            s = Math.sin(rot),
            c = Math.cos(rot),
            px = x + c * 7.9 + s * -7.9,
            pz = z - s * 7.9 + c * -7.9,
            ax = k % 2 ? 'EW' : 'NS';
          // столб на дальнем правом углу; смотрит навстречу едущим
          b.rod('metal', [px, 0, pz], [px, 5.4, pz], 0.08, 8, '#5a6267');
          b.rod('metal', [px, 5.2, pz], [px - c * 4.2, 5.5, pz + s * 4.2], 0.05, 6, '#5a6267');
          this.post(px, pz, 0.14, 5);
          for (const [o, y] of [
            [0, 3.1],
            [-4.2, 5.1],
          ]) {
            const qx = px + c * o + s * 0.12,
              qz = pz - s * o + c * 0.12;
            b.box('matte', qx, y, qz, 0.36, 1.05, 0.24, { rot, color: '#17191a' });
            ['red', 'yel', 'grn'].forEach((col, q) =>
              b.at('tl' + ax + col, this.geo.ball, qx + s * 0.12, y + 0.85 - q * 0.32, qz + c * 0.12, {
                s: [0.115, 0.115, 0.06],
                ry: rot,
              }),
            );
          }
        }
      }
  }
  outskirts() {
    const b = this.b,
      rng = this.rng,
      E = HALF + ROAD / 2,
      F = LIMIT + 0.9;
    for (let s = 0; s < 4; s++) {
      const rot = (s * Math.PI) / 2,
        sn = Math.sin(rot),
        cs = Math.cos(rot),
        W = (a, o) => [a * cs + o * sn, -a * sn + o * cs];
      const strip = (mat, o, w, l, y) => {
        const [px, pz] = W(0, o);
        s % 2 ? b.flat(mat, px, pz, w, l, y) : b.flat(mat, px, pz, l, w, y);
      };
      strip('paving', E + 2.6, 5.2, 2 * E + 10.4, CURB_H);
      strip('grass', E + 105, 200, 2 * E + 410, CURB_H - 0.01);
      const [cx, cz] = W(0, E + 0.12);
      b.box('curb', cx, 0, cz, 2 * E, CURB_H + 0.005, 0.26, { rot });
      for (let a = -F; a < F; a += 3) {
        const [px, pz] = W(a + 1.5, F);
        b.box('fence', px, CURB_H, pz, 2.94, 2.5, 0.16, { rot, fit: true });
        b.box('concrete', px - 1.5 * cs, CURB_H, pz + 1.5 * sn, 0.26, 0.5, 0.7, { rot });
      }
      for (let a = -E + 14; a < E; a += 27) {
        const [px, pz] = W(a, E + 1);
        this.lamp(px, pz, rot + Math.PI);
      }
      for (let a = -E - 30; a < E + 40; a += 42) {
        // дома на горизонте
        const nx = rng.int(6, 11),
          fl = rng.pick([5, 9, 9, 12, 16]),
          kind = rng.pick(['nine', 'panel', 'nine', 'brick']),
          [px, pz] = W(a + rng.range(-5, 5), E + rng.range(38, 62));
        b.box(kind, px, 0, pz, nx * 3.2, fl * 2.9, 12.8, { rot, uv: [rng.int(0, 7) / 8, 0], top: false });
        b.box('roof', px, fl * 2.9, pz, nx * 3.2 + 0.4, 0.7, 13.2, { rot });
        for (let q = 0; q < 5; q++) {
          const [tx, tz] = W(a + rng.range(-20, 20), E + rng.range(12, 26));
          this.trees[rng.pick(['poplar', 'birch', 'poplar'])].push([tx, 0, tz, rng.range(1, 1.6), rng() * 6]);
        }
      }
      for (let a = -200; a <= 200; a += 84)
        if (rng.chance(0.5)) {
          const [x, z] = W(a + 16, E + 2.4),
            [qx, qz] = W(a + 16, E - 2.5);
          this.camp(x, z, rot + Math.PI, qx, qz);
        }
    }
  }

  // ── растительность (инстансы, качается на ветру) ──
  vegetation() {
    const rng = makeRng(77);
    this.wind = { value: 0 };
    // листья и трава освещаются одинаково с обеих сторон, иначе половина карточек чёрная
    const bothSides = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
      );
    };
    const leaf = (kind) => {
      const m = new THREE.MeshStandardMaterial({
        map: T.leafCluster(kind),
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.8,
        vertexColors: true,
      });
      m.onBeforeCompile = (sh) => {
        bothSides(sh);
        sh.uniforms.uWind = this.wind;
        sh.vertexShader =
          'uniform float uWind;\n' +
          sh.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
        { vec3 ip=vec3(instanceMatrix[3][0],0.,instanceMatrix[3][2]); float k=position.y*.018; transformed.x+=sin(uWind*1.3+ip.x*.3+position.y*.6)*k; transformed.z+=cos(uWind*1.1+ip.z*.3+position.x*.8)*k; }`,
          );
      };
      return m;
    };
    const crown = (n, shape, size) => {
      // облако карточек с листвой; нормали наружу — мягкий объёмный свет
      const p = [],
        nn = [],
        uv = [],
        col = [],
        idx = [],
        q = new THREE.Quaternion(),
        v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const c = shape(rng),
          s = size * rng.range(0.75, 1.25);
        q.setFromEuler(new THREE.Euler(rng.range(-1, 1), rng() * TAU, rng.range(-0.6, 0.6)));
        const o = p.length / 3,
          ao = 0.55 + 0.45 * Math.min(1, c.out);
        for (const [a, b] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          v.set(a * s, b * s, 0).applyQuaternion(q);
          p.push(c.x + v.x, c.y + v.y, c.z + v.z);
          const l = Math.hypot(c.x + v.x, c.y - c.cy + v.y + 0.8, c.z + v.z) || 1;
          nn.push((c.x + v.x) / l, (c.y - c.cy + v.y + 0.8) / l, (c.z + v.z) / l);
          uv.push(a / 2 + 0.5, b / 2 + 0.5);
          col.push(ao, ao, ao);
        }
        idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      return g;
    };
    const trunk = (h, r, mat, branches) => {
      const t = new Batch({ t: { tile: [1, 1] } }, 0);
      t.rod('t', [0, 0, 0], [rng.range(-0.1, 0.1), h * 0.55, 0], r, 9, undefined, r * 0.72);
      t.rod('t', [0, h * 0.53, 0], [0.15, h, 0.05], r * 0.72, 8, undefined, r * 0.3);
      for (let i = 0; i < branches; i++) {
        const a = rng() * TAU,
          y = h * rng.range(0.42, 0.85),
          l = rng.range(1, 2);
        t.rod(
          't',
          [0, y, 0],
          [Math.cos(a) * l, y + l * 0.8, Math.sin(a) * l],
          r * 0.34,
          5,
          undefined,
          r * 0.1,
        );
      }
      const b = [...t.bins.values()][0],
        g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      return g;
    };
    const ell = (cy, rx, ry) => (r) => {
      const a = r() * TAU,
        t = Math.acos(2 * r() - 1),
        k = Math.cbrt(r()) * 0.95;
      return {
        x: Math.sin(t) * Math.cos(a) * rx * k,
        y: cy + Math.cos(t) * ry * k,
        z: Math.sin(t) * Math.sin(a) * rx * k,
        cy,
        out: k,
      };
    };
    const kinds = {
      birch: [
        trunk(7, 0.15, 0, 7),
        M.barkBirch.material,
        crown(52, ell(5.9, 1.75, 2.7), 0.85),
        leaf('birch'),
      ],
      poplar: [trunk(6.2, 0.22, 0, 8), M.bark.material, crown(64, ell(5.6, 2.35, 2.5), 1.05), leaf('poplar')],
      bush: [null, null, crown(16, ell(0.65, 0.8, 0.55), 0.5), leaf('poplar')],
    };
    const D = new THREE.Object3D();
    for (const k in kinds) {
      const [tg, tm, cg, cm] = kinds[k],
        sectors = new Map();
      for (const t of this.trees[k]) {
        const key = `${Math.floor(t[0] / 130)}|${Math.floor(t[2] / 130)}`;
        if (!sectors.has(key)) sectors.set(key, []);
        sectors.get(key).push(t);
      }
      for (const list of sectors.values())
        for (const [g, m] of [
          [tg, tm],
          [cg, cm],
        ]) {
          if (!g) continue;
          const im = new THREE.InstancedMesh(g, m, list.length);
          list.forEach((t, i) => {
            D.position.set(t[0], t[1], t[2]);
            D.rotation.set(0, t[4], 0);
            D.scale.setScalar(t[3]);
            D.updateMatrix();
            im.setMatrixAt(i, D.matrix);
            im.setColorAt(
              i,
              new THREE.Color().setHSL(
                0.2 + ((i * 7) % 10) * 0.004,
                0.12,
                lerp(0.82, 0.97, ((i * 13) % 10) / 10),
              ),
            );
          });
          im.castShadow = im.receiveShadow = true;
          im.computeBoundingSphere();
          this.group.add(im);
        }
    }
    // пучки травы
    const bl = new THREE.BufferGeometry();
    {
      const p = [],
        n = [],
        u = [],
        c = [],
        ix = [];
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI,
          cx = Math.cos(a) * 0.42,
          cz = Math.sin(a) * 0.42,
          o = k * 4;
        p.push(-cx, 0, -cz, cx, 0, cz, cx, 0.34, cz, -cx, 0.34, -cz);
        for (let q = 0; q < 4; q++) n.push(0, 1, 0);
        u.push(0, 0, 1, 0, 1, 1, 0, 1);
        c.push(0.55, 0.55, 0.55, 0.55, 0.55, 0.55, 1, 1, 1, 1, 1, 1);
        ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      bl.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      bl.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      bl.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      bl.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      bl.setIndex(ix);
    }
    const gm = new THREE.MeshStandardMaterial({
      map: T.grassBlades(),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.95,
      vertexColors: true,
    });
    gm.onBeforeCompile = bothSides;
    this.tufts = [];
    for (const [x, z, h] of this.grassAreas) {
      const im = new THREE.InstancedMesh(bl, gm, 620);
      let n = 0;
      for (let i = 0; i < 620; i++) {
        const px = x + rng.range(-h + 0.6, h - 0.6),
          pz = z + rng.range(-h + 0.6, h - 0.6);
        if (
          this.boxes.some((o) => {
            const dx = px - o.x,
              dz = pz - o.z;
            if (Math.abs(dx) > 32 || Math.abs(dz) > 32) return false;
            return Math.abs(dx * o.c - dz * o.s) < o.hw + 0.3 && Math.abs(dx * o.s + dz * o.c) < o.hd + 0.3;
          })
        )
          continue;
        D.position.set(px, CURB_H, pz);
        D.rotation.set(0, rng() * TAU, 0);
        D.scale.setScalar(rng.range(0.6, 1.3));
        D.updateMatrix();
        im.setMatrixAt(n++, D.matrix);
      }
      im.count = n;
      im.receiveShadow = true;
      im.layers.set(1);
      im.computeBoundingSphere();
      this.group.add(im);
      this.tufts.push(im);
    }
  }
}
