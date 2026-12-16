// Помещения, в которые можно зайти: кафе Кира и три магазина. Каждое — своя сцена со светом, мебелью и людьми.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Batch } from './batch.js';
import { M } from './materials.js';
import { sign } from './textures.js';
import { Body } from './actor.js';
import { PRODUCTS, SHOP_INFO, foodMats, putFood } from './products.js';
import { makeRng, TAU } from './util.js';

const Cy = (a, b, h, n = 20, o = false) => new THREE.CylinderGeometry(a, b, h, n, 1, o);
let env = null,
  mats = null;

function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** Плитка с затиркой: цвет и шероховатость, чтобы швы были матовыми, а плитка блестела. */
function tiles(a, b, n = 2) {
  const rng = makeRng(a.length * 7 + n),
    S = 512,
    q = S / n,
    cells = Array.from({ length: n * n }, (_, i) => [
      ((i % n) + ((i / n) | 0)) % 2 ? a : b,
      rng.range(-0.05, 0.05),
    ]);
  const paint = (rough) => (g) => {
    g.fillStyle = rough ? '#0c0' : '#8c857a';
    g.fillRect(0, 0, S, S);
    cells.forEach(([c, k], i) => {
      const x = (i % n) * q + 3,
        y = ((i / n) | 0) * q + 3;
      g.fillStyle = rough ? `rgb(0,${50 + k * 300},0)` : c;
      g.fillRect(x, y, q - 6, q - 6);
      if (rough) return;
      g.fillStyle = k > 0 ? `rgba(255,255,255,${k})` : `rgba(0,0,0,${-k})`;
      g.fillRect(x, y, q - 6, q - 6);
      for (let j = 0; j < 26; j++) {
        g.strokeStyle = `rgba(${j % 2 ? '255,255,255' : '60,50,40'},.05)`;
        g.beginPath();
        const yy = y + rng() * q;
        g.moveTo(x, yy);
        g.bezierCurveTo(
          x + q * 0.3,
          yy + rng.range(-30, 30),
          x + q * 0.6,
          yy + rng.range(-30, 30),
          x + q - 6,
          yy + rng.range(-20, 20),
        );
        g.stroke();
      }
    });
  };
  const map = canvasTex(S, S, paint(false), true),
    r = canvasTex(S, S, paint(true), true);
  r.colorSpace = THREE.NoColorSpace;
  return { map, roughnessMap: r, roughness: 1 };
}
function roomMats() {
  if (mats) return mats;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }),
    phy = (o) => new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o }),
    from = (k, o = {}) => {
      const s = M[k].material;
      return phy({
        map: s.map,
        normalMap: s.normalMap,
        roughnessMap: s.roughnessMap,
        roughness: 1,
        metalness: 0,
        ...o,
      });
    };
  mats = {
    ...foodMats(),
    wood: {
      material: from('wood', {
        clearcoat: 0.35,
        clearcoatRoughness: 0.35,
        color: new THREE.Color(1.9, 1.8, 1.65),
      }),
      tile: [2, 2],
    },
    floor: {
      material: from('wood', { clearcoat: 0.55, clearcoatRoughness: 0.22, color: '#b98a5a' }),
      tile: [2.4, 2.4],
      cast: false,
    },
    wall: {
      material: from('plaster', {
        map: null,
        roughnessMap: null,
        roughness: 0.82,
        normalScale: new THREE.Vector2(0.22, 0.22),
      }),
      tile: [4, 4],
      cast: false,
    },
    tileA: {
      material: phy({ ...tiles('#e8e6e0', '#d6d4ce'), clearcoat: 0.3 }),
      tile: [1.2, 1.2],
      cast: false,
    },
    tileB: { material: phy({ ...tiles('#d8b890', '#b98a5c'), clearcoat: 0.3 }), tile: [1, 1], cast: false },
    tileC: {
      material: phy({ ...tiles('#3a3634', '#c8c0b4'), clearcoat: 0.3 }),
      tile: [0.9, 0.9],
      cast: false,
    },
    tileW: {
      material: phy({ ...tiles('#f4f4f0', '#ecece6', 4), clearcoat: 0.7 }),
      tile: [0.7, 0.7],
      cast: false,
    },
    brick: { material: from('brick'), tile: [25.6, 11.6], cast: false },
    paint: { material: phy({ roughness: 0.45, clearcoat: 0.3, clearcoatRoughness: 0.3 }) },
    mattec: { material: std({ roughness: 0.85 }) },
    cloth: { material: phy({ roughness: 0.95, sheen: 0.6, side: THREE.DoubleSide }) },
    steel: { material: std({ roughness: 0.28, metalness: 0.95 }) },
    dark: { material: std({ roughness: 0.5, metalness: 0.3 }) },
    glass: {
      material: phy({
        color: '#cfe6ee',
        roughness: 0.04,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
        envMapIntensity: 2.2,
      }),
      cast: false,
      order: 5,
    },
    lampw: {
      material: new THREE.MeshStandardMaterial({
        color: '#fff',
        emissive: '#ffe2b4',
        emissiveIntensity: 2.2,
      }),
      cast: false,
    },
    lampc: {
      material: new THREE.MeshStandardMaterial({
        color: '#fff',
        emissive: '#f4f8ff',
        emissiveIntensity: 1.5,
      }),
      cast: false,
    },
    hot: {
      material: new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff5a1a', emissiveIntensity: 3 }),
      cast: false,
    },
  };
  return mats;
}
const picture = (tex, glow = 0.35, o = {}) => ({
  material: new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: '#fff',
    emissiveIntensity: glow,
    roughness: 0.5,
    ...o,
  }),
});

function priceTag(id) {
  const p = PRODUCTS[id];
  return canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = '#ffd92e';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c81e14';
    g.fillRect(0, 0, 14, h);
    g.fillStyle = '#20130a';
    g.textBaseline = 'middle';
    let f = 60;
    do g.font = `${f--}px Russo, Arial, sans-serif`;
    while (g.measureText(p.name).width > 250);
    g.fillText(p.name, 34, 82);
    g.fillStyle = '#c81e14';
    g.textAlign = 'right';
    g.font = '82px Russo, Arial, sans-serif';
    g.fillText(p.price + ' ₽', w - 20, 86);
  });
}

class Room {
  constructor(app, id, w, d, h, o) {
    this.id = id;
    this.w = w;
    this.d = d;
    this.h = h;
    this.app = app;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c0a09');
    if (!env) env = new THREE.PMREMGenerator(app.renderer).fromScene(new RoomEnvironment(), 0.03).texture;
    this.scene.environment = env;
    this.scene.environmentIntensity = o.env ?? 0.45;
    this.M = { ...roomMats() };
    this.b = new Batch(this.M, 0);
    this.col = [];
    this.items = [];
    this.bodies = [];
    this.rng = makeRng(id.length * 991);
    this.t = 0;
    this.spawn = [0, d / 2 - 2.9, Math.PI];
    this.scene.add(new THREE.HemisphereLight(o.sky || '#fff4e4', o.gnd || '#6a5442', (o.hemi ?? 1.1) * 0.8));
    const s = (this.sun = new THREE.DirectionalLight(o.key || '#ffe8cc', (o.sun ?? 1.5) * 0.85));
    s.position.set(w * 0.28, 9, d * 0.35);
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    const c = s.shadow.camera,
      r = Math.max(w, d) * 0.72;
    c.left = c.bottom = -r;
    c.right = c.top = r;
    c.near = 1;
    c.far = 24;
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.025;
    s.shadow.radius = 5;
    this.scene.add(s);
    this.shell(o);
    this.items.push({
      x: 0,
      z: d / 2 - 0.5,
      r: 1.15,
      label: () => 'Выйти на улицу',
      use: () => app.leaveRoom(),
      exit: true,
    });
  }
  // интерфейс «земли», чтобы герой ходил по комнате теми же правилами, что и по городу
  near() {
    return this.col;
  }
  ground() {
    return 0;
  }
  solid(x, z, w, d, h = 3, rot = 0) {
    this.col.push({ x, z, hw: w / 2, hd: d / 2, s: Math.sin(rot), c: Math.cos(rot), h });
  }
  post(x, z, r, h = 1) {
    this.col.push({ x, z, r, h });
  }
  shell(o) {
    const { b, w, d, h } = this;
    b.box(o.floor, 0, -0.1, 0, w, 0.1, d, { sides: false });
    b.box('wall', 0, h, 0, w, 0.1, d, { bottom: true, top: false, sides: false, color: o.ceil || '#f4eee4' });
    const q = 0.2,
      wall = (x, z, l, rot, mat = o.wall, col = o.wallColor) => {
        b.box(mat, x, 0, z, l, h, q, { rot, color: col });
        if (o.dado) {
          const nx = Math.sin(rot) * 0.12,
            nz = Math.cos(rot) * 0.12;
          b.box(o.dado, x + nx, 0, z + nz, l, 1.05, 0.05, { rot, color: o.dadoColor });
          b.box('wood', x + nx * 1.3, 1.05, z + nz * 1.3, l, 0.07, 0.09, { rot, color: '#7a4a28' });
        }
        b.box('wood', x + Math.sin(rot) * 0.13, 0, z + Math.cos(rot) * 0.13, l, 0.12, 0.06, {
          rot,
          color: '#5a3820',
        });
        b.box('wood', x + Math.sin(rot) * 0.13, h - 0.1, z + Math.cos(rot) * 0.13, l, 0.1, 0.07, {
          rot,
          color: o.trim || '#e8dcc8',
        });
      };
    wall(0, -d / 2 - 0.1, w, 0, o.back || o.wall, o.backColor || o.wallColor);
    wall(-w / 2 - 0.1, 0, d, Math.PI / 2);
    wall(w / 2 + 0.1, 0, d, -Math.PI / 2);
    // стена на улицу: окна по обе стороны двери
    const z = d / 2 + 0.1,
      side = w / 2 - 0.95,
      ww = side - 1.0;
    for (const s of [-1, 1]) {
      const cx = s * (0.95 + side / 2);
      b.box(o.wall, cx, 0, z, side, 0.85, q, { color: o.wallColor });
      b.box(o.wall, cx, 2.75, z, side, h - 2.75, q, { color: o.wallColor });
      for (const e of [-1, 1])
        b.box(o.wall, cx + e * (ww / 2 + 0.25), 0.85, z, 0.5, 1.9, q, { color: o.wallColor });
      b.box('wood', cx, 0.8, z - 0.16, ww + 0.3, 0.06, 0.34, { color: '#f0e6d4' });
      for (const e of [-0.5, 0, 0.5])
        b.box('wood', cx + e * ww, 0.85, z - 0.02, 0.07, 1.9, 0.1, { color: '#f0e6d4' });
      b.box('glass', cx, 0.85, z, ww, 1.9, 0.02, { top: false });
      if (o.sill)
        for (let k = 0; k < 3; k++) {
          const px = cx + (k - 1) * ww * 0.3;
          b.at('mattec', Cy(0.09, 0.065, 0.15), px, 0.935, z - 0.17, { color: '#b5623a' });
          for (let j = 0; j < 10; j++) {
            const a = j * 2.4;
            b.at(
              'mattec',
              new THREE.SphereGeometry(0.07, 8, 6),
              px + Math.cos(a) * 0.07,
              1.06 + (j % 4) * 0.05,
              z - 0.17 + Math.sin(a) * 0.05,
              { s: [1, 0.35, 0.5], rz: Math.cos(a) * 0.8, ry: a, color: j % 3 ? '#3f7a35' : '#5a9a44' },
            );
          }
        }
    }
    b.box(o.wall, 0, 2.55, z, 1.9, h - 2.55, q, { color: o.wallColor });
    for (const s of [-1, 1]) {
      b.box('wood', s * 0.9, 0, z - 0.02, 0.12, 2.55, 0.28, { color: '#6a3e20' });
      b.box('wood', s * 0.42, 0.02, z, 0.82, 0.5, 0.06, { color: '#8a5430' });
      b.box('wood', s * 0.8, 0.5, z, 0.08, 2, 0.06, { color: '#8a5430' });
      b.box('wood', s * 0.05, 0.5, z, 0.08, 2, 0.06, { color: '#8a5430' });
      b.box('glass', s * 0.42, 0.5, z, 0.7, 2, 0.02, { top: false });
      b.rod('steel', [s * 0.1, 0.95, z - 0.08], [s * 0.1, 1.45, z - 0.08], 0.014, 8, '#e8c46a');
    }
    b.box('wood', 0, 2.5, z - 0.02, 1.92, 0.1, 0.28, { color: '#6a3e20' });
    b.box('cloth', 0, 0, d / 2 - 0.7, 1.5, 0.018, 0.9, { color: '#4a3a30' });
    // вид из окон: снимок улицы, сделанный в момент входа
    this.view = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.5, w * 0.75),
      new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide }),
    );
    this.view.rotation.y = Math.PI;
    this.view.position.set(0, 2.0, d / 2 + 2.2);
    this.scene.add(this.view);
    this.solid(0, -d / 2 - 0.5, w + 2, 1, 9);
    this.solid(0, d / 2 + 0.5, w + 2, 1, 9);
    this.solid(-w / 2 - 0.5, 0, 1, d + 2, 9);
    this.solid(w / 2 + 0.5, 0, 1, d + 2, 9);
    if (o.pendant) return;
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) {
        const x = s * w * 0.24,
          zz = -d / 2 + (d * (i + 0.5)) / 3;
        b.box('paint', x, h - 0.07, zz, 1.5, 0.07, 0.36, { color: '#e8e8e4', bottom: true });
        b.box('lampc', x, h - 0.085, zz, 1.4, 0.02, 0.28, { bottom: true });
      }
  }
  light(x, y, z, color, power, dist = 9) {
    const l = new THREE.PointLight(color, power, dist, 1.7);
    l.position.set(x, y, z);
    this.scene.add(l);
    return l;
  }
  pict(key, tex, glow, o) {
    this.M[key] = picture(tex, glow, o);
    return key;
  }
  person(kind, i, x, z, h, pose, lod = 1) {
    const B = new Body(this.app.ward, kind, i, lod);
    B.g.position.set(x, 0, z);
    B.g.rotation.y = h;
    this.scene.add(B.g);
    const p = { B, pose, x, y: 0, z, h, look: 0 };
    this.bodies.push(p);
    return p;
  }
  /** Точка продажи: подойди и нажми E. */
  sell(id, x, z, r = 1.25) {
    const app = this.app;
    this.items.push({
      x,
      z,
      r,
      id,
      label: () => `Купить: ${PRODUCTS[id].name}, ${PRODUCTS[id].price} ₽`,
      use: () => app.game.purchase(id, this),
    });
  }
  tag(id, x, y, z, rot, w = 0.75) {
    const k = this.pict('tag_' + id, priceTag(id), 0.06);
    this.b.box(k, x, y, z, w, w * 0.31, 0.02, { rot, fit: true });
  }
  /** Стеллаж: четыре полки одного товара и ценник. */
  shelf(id, x, z, rot, w = 2.1) {
    const b = this.b,
      s = Math.sin(rot),
      c = Math.cos(rot),
      L = (a, o) => [x + a * c + o * s, z - a * s + o * c],
      at = (m, a, y, o, ww, hh, dd, col) => {
        const [px, pz] = L(a, o);
        b.box(m, px, y, pz, ww, hh, dd, { rot, color: col, bottom: true });
      };
    at('paint', 0, 0, -0.22, w, 2.15, 0.05, '#dcdcd6');
    for (const e of [-1, 1]) at('paint', e * (w / 2), 0, 0, 0.05, 2.15, 0.5, '#c8cac8');
    const step =
        { pelmeni: 0.27, kolbasa: 0.13, lapsha: 0.16, kefir: 0.12, tushenka: 0.125, yabloki: 0.2 }[id] || 0.2,
      n = Math.floor((w - 0.12) / step);
    for (let f = 0; f < 4; f++) {
      const y = 0.16 + f * 0.48;
      at('paint', 0, y, 0.02, w - 0.04, 0.03, 0.46, '#eeeeea');
      at('paint', 0, y - 0.01, 0.255, w - 0.04, 0.055, 0.015, f % 2 ? '#1c7a3c' : '#2a8a4a');
      for (let r = 0; r < 2; r++)
        for (let k = 0; k < n; k++) {
          if (this.rng() < 0.07) continue;
          const [px, pz] = L(-w / 2 + 0.06 + step * (k + 0.5), 0.13 - r * 0.19);
          putFood(b, id, px, y + 0.03, pz, rot + this.rng.range(-0.12, 0.12), id === 'yabloki' ? 1 : 1.12);
        }
    }
    const [tx, tz] = L(0, 0.2);
    this.tag(id, tx, 2.17, tz, rot, 1.2);
    this.solid(x, z, w, 0.56, 2.2, rot);
    const [ix, iz] = L(0, 0.95);
    this.sell(id, ix, iz, 1.15);
  }
  /** Прилавок-витрина со стеклом: свежая еда на подносах. */
  showcase(ids, x, z, w, top = '#c98f55', skin = '#8a4b24') {
    const b = this.b,
      n = ids.length,
      q = w / n;
    b.box('paint', x, 0, z, w, 0.9, 0.75, { color: skin });
    for (let k = 0; k < w / 0.32; k++)
      b.box('wood', x - w / 2 + 0.16 + k * 0.32, 0.12, z + 0.385, 0.27, 0.7, 0.03, { color: top });
    b.box('wood', x, 0.9, z, w + 0.08, 0.06, 0.85, { color: top });
    b.box('glass', x, 0.96, z + 0.36, w, 0.42, 0.012, { top: false });
    b.box('glass', x, 1.38, z + 0.12, w, 0.012, 0.5, {});
    for (const e of [-1, 1]) b.box('glass', x + (e * w) / 2, 0.96, z + 0.1, 0.012, 0.42, 0.52, {});
    b.box('lampw', x, 1.355, z + 0.33, w - 0.1, 0.02, 0.03, { bottom: true });
    ids.forEach((id, i) => {
      const cx = x - w / 2 + q * (i + 0.5);
      b.box('steel', cx, 0.965, z + 0.12, q - 0.14, 0.018, 0.44, { color: '#d8dadc' });
      const st =
          {
            tort: 0.34,
            picca: 0.36,
            baton: 0.14,
            borsch: 0.22,
            shashlik: 0.1,
            hotdog: 0.12,
            chai: 0.13,
            shaurma: 0.13,
          }[id] || 0.15,
        rows =
          id === 'tort' || id === 'picca'
            ? 1
            : id === 'shashlik' || id === 'hotdog' || id === 'baton'
              ? 1
              : 2,
        turn = id === 'baton' || id === 'shashlik' || id === 'hotdog' ? Math.PI / 2 : 0,
        m = Math.max(1, Math.floor((q - 0.2) / st));
      for (let r = 0; r < rows; r++)
        for (let k = 0; k < m; k++)
          putFood(
            b,
            id,
            cx + (k - (m - 1) / 2) * st,
            0.985,
            z + 0.12 + (rows > 1 ? (r - 0.5) * 0.2 : 0),
            turn + this.rng.range(-0.1, 0.1),
            1.05,
          );
      this.tag(id, cx, 1.42, z + 0.3, 0, Math.min(0.95, q - 0.1));
      this.sell(id, cx, z + 1.1, Math.max(0.9, q * 0.75));
    });
    this.solid(x, z, w, 0.8, 1.45);
  }
  table(x, z, r = 0.55, cloth) {
    const b = this.b;
    b.at('wood', Cy(r, r, 0.045, 32), x, 0.74, z, { color: '#e0a868' });
    if (cloth) b.at('cloth', Cy(r * 0.62, r * 0.62, 0.006, 28), x, 0.766, z, { color: cloth });
    b.at('dark', Cy(0.035, 0.045, 0.7), x, 0.37, z, { color: '#2a2a2c' });
    b.at('dark', Cy(0.27, 0.3, 0.03, 28), x, 0.015, z, { color: '#2a2a2c' });
    b.at('china', Cy(0.022, 0.026, 0.07, 12), x + 0.06, 0.8, z, { color: '#ffffff' });
    b.at('china', Cy(0.022, 0.026, 0.07, 12), x - 0.02, 0.8, z + 0.05, { color: '#c83a28' });
    b.box('mattec', x - 0.03, 0.765, z - 0.07, 0.1, 0.08, 0.05, { color: '#fafafa' });
    this.post(x, z, r + 0.02, 0.8);
  }
  chair(x, z, rot, col = '#c8502a') {
    const b = this.b,
      s = Math.sin(rot),
      c = Math.cos(rot),
      P = (a, y, o) => [x + a * c + o * s, y, z - a * s + o * c];
    b.box('wood', x, 0.43, z, 0.44, 0.035, 0.44, { rot, color: '#a8683a' });
    b.box('cloth', x, 0.465, z, 0.4, 0.04, 0.4, { rot, color: col });
    for (const [a, o] of [
      [-0.19, -0.19],
      [0.19, -0.19],
      [-0.19, 0.19],
      [0.19, 0.19],
    ])
      b.rod('wood', P(a * 1.12, 0, o * 1.12), P(a, o < 0 ? 0.95 : 0.43, o), 0.019, 8, '#8a5228');
    for (const y of [0.62, 0.76, 0.9]) {
      const [px, , pz] = P(0, 0, -0.19);
      b.box('wood', px, y, pz, 0.4, 0.055, 0.022, { rot, color: '#b5723e' });
    }
    this.post(x, z, 0.26, 0.5);
  }
  pendant(x, y, z, col = '#d8501c') {
    const b = this.b;
    b.rod('dark', [x, this.h, z], [x, y + 0.2, z], 0.008, 5, '#222');
    b.at(
      'paint',
      new THREE.LatheGeometry(
        [
          [0.03, 0.2],
          [0.05, 0.17],
          [0.1, 0.13],
          [0.21, 0.0],
          [0.205, 0.0],
          [0.09, 0.12],
          [0.02, 0.16],
        ].map((p) => new THREE.Vector2(...p)),
        28,
      ),
      x,
      y,
      z,
      { color: col },
    );
    b.at('lampw', new THREE.SphereGeometry(0.055, 16, 12), x, y + 0.04, z);
  }
  finish() {
    this.b.build(this.scene);
    const g = this.scene;
    g.traverse((o) => {
      if (o.isMesh && o.name === 'glass') o.castShadow = false;
    });
    this.sun.shadow.autoUpdate = true;
  }
  near1(p) {
    let best = null,
      bd = 9;
    for (const i of this.items) {
      const d = Math.hypot(i.x - p.x, i.z - p.z),
        f = (Math.sin(p.h) * (i.x - p.x) + Math.cos(p.h) * (i.z - p.z)) / (d || 1);
      if (d > i.r || (i.off && i.off())) continue;
      const k = d - f * 0.45;
      if (k < bd) {
        bd = k;
        best = i;
      }
    }
    return best;
  }
  update(dt, hero) {
    this.t += dt;
    for (const p of this.bodies) {
      const a = Math.atan2(hero.x - p.x, hero.z - p.z) - p.h,
        w = Math.atan2(Math.sin(a), Math.cos(a)),
        near = Math.hypot(hero.x - p.x, hero.z - p.z) < 4.5 && Math.abs(w) < 1.7;
      p.look += ((near ? w * (p.B.kind === 'chef' ? 0.2 : 0.75) : 0) - p.look) * Math.min(1, dt * 5);
      p.B.update(dt, { pose: p.pose, look: p.pose === 'eat' ? p.look * 0.2 : p.look });
    }
  }
}

// ───────── кафе ─────────
export class CafeRoom extends Room {
  constructor(app) {
    super(app, 'cafe', 15, 13, 3.5, {
      floor: 'floor',
      wall: 'wall',
      wallColor: '#e09a5a',
      dado: 'wood',
      dadoColor: '#9a5a30',
      back: 'brick',
      backColor: '#f0c8a8',
      ceil: '#f0dcc0',
      pendant: true,
      sill: true,
      hemi: 0.75,
      sun: 1.25,
      key: '#ffdcae',
      env: 0.38,
    });
    const b = this.b,
      rng = this.rng;
    // лофтовая кирпичная стена сделана из той же плитки фасада без окон — закрываем её белым кафелем кухни
    b.box('tileW', 0, 0, -6.42, 15, 3.5, 0.1, {});
    b.box('wood', 0, 2.95, -6.3, 15, 0.14, 0.2, { color: '#7a4a28' });
    // стойка
    const cz = -3.6;
    b.box('paint', 0, 0, cz, 9, 1.02, 0.65, { color: '#5a2716' });
    for (let k = 0; k < 28; k++)
      b.box('wood', -4.34 + k * 0.3215, 0.1, cz + 0.335, 0.28, 0.82, 0.03, {
        color: k % 2 ? '#c07a3e' : '#b06c34',
      });
    b.box('wood', 0, 1.02, cz, 9.2, 0.07, 0.85, { color: '#e0a868' });
    b.rod('steel', [-4.5, 0.18, cz + 0.55], [4.5, 0.18, cz + 0.55], 0.022, 10, '#e8c46a');
    this.solid(0, cz, 9.1, 0.8, 1.1);
    for (const x of [-3.4, -2.3, 2.6, 3.7]) {
      b.at('cloth', Cy(0.18, 0.18, 0.07, 24), x, 0.74, cz + 0.95, { color: '#e8551f' });
      b.rod('steel', [x, 0, cz + 0.95], [x, 0.72, cz + 0.95], 0.028, 12, '#dde0e2');
      b.at('steel', Cy(0.2, 0.22, 0.03, 24), x, 0.015, cz + 0.95);
      this.post(x, cz + 0.95, 0.19, 0.8);
    }
    // касса, чайник, стаканы, солонки
    b.box('dark', -1.5, 1.09, cz, 0.42, 0.16, 0.4, { color: '#26282c' });
    b.box('dark', -1.5, 1.25, cz - 0.08, 0.38, 0.24, 0.05, { color: '#16181c', rot: 0 });
    b.box(
      this.pict(
        'scr',
        canvasTex(128, 96, (g) => {
          g.fillStyle = '#0a3a2a';
          g.fillRect(0, 0, 128, 96);
          g.fillStyle = '#4dff9a';
          g.font = '28px Russo, Arial';
          g.fillText('КИР', 34, 40);
          g.fillText('0 ₽', 40, 76);
        }),
        1,
      ),
      -1.5,
      1.28,
      cz - 0.13,
      0.3,
      0.18,
      0.02,
      { rot: Math.PI, fit: true },
    );
    for (let i = 0; i < 7; i++)
      putFood(b, i % 2 ? 'chai' : 'borsch', 1.1 + i * 0.36, 1.09, cz + 0.05 + (i % 2) * 0.1, i);
    // кухня
    for (const [x, w] of [
      [-5.2, 3.4],
      [-1.6, 3],
      [4.6, 4],
    ]) {
      b.box('steel', x, 0, -5.95, w, 0.86, 0.75, { color: '#b8bcc0' });
      b.box('steel', x, 0.86, -5.95, w + 0.04, 0.05, 0.82, { color: '#e2e5e8' });
      for (let k = 0; k < w - 0.4; k += 0.8)
        b.rod(
          'dark',
          [x - w / 2 + 0.3 + k, 0.6, -5.55],
          [x - w / 2 + 0.75 + k, 0.6, -5.55],
          0.012,
          6,
          '#555',
        );
      this.solid(x, -5.95, w, 0.8, 1);
    }
    b.box('dark', 1.35, 0, -5.95, 1.8, 0.9, 0.8, { color: '#2a2c30' });
    this.solid(1.35, -5.95, 1.8, 0.8, 1);
    for (const [x, z] of [
      [0.95, -6.12],
      [1.75, -6.12],
      [0.95, -5.74],
      [1.75, -5.74],
    ])
      b.at('hot', new THREE.TorusGeometry(0.12, 0.018, 8, 24), x, 0.905, z, { rx: Math.PI / 2 });
    for (const [x, z, r, h, c] of [
      [0.95, -6.1, 0.19, 0.3, '#d8dadc'],
      [1.75, -6.1, 0.16, 0.22, '#c83a28'],
      [1.75, -5.72, 0.17, 0.07, '#1c1c1e'],
    ]) {
      b.at('steel', Cy(r, r * 0.96, h, 28, true), x, 0.92 + h / 2, z, { color: c });
      b.at('wet', Cy(r * 0.95, r * 0.95, 0.01, 28), x, 0.9 + h * 0.85, z, { color: '#a02414' });
      b.at('steel', new THREE.TorusGeometry(r, 0.01, 6, 28), x, 0.92 + h, z, { rx: Math.PI / 2 });
    }
    b.at('steel', Cy(0.28, 0.85, 0.5, 4, true), 1.35, 2.35, -5.95, {
      ry: Math.PI / 4,
      s: [1.35, 1, 0.75],
      color: '#c8ccd0',
    });
    b.box('steel', 1.35, 2.55, -6.1, 0.4, 0.95, 0.35, { color: '#c8ccd0' });
    for (const y of [1.55, 2.05])
      for (const [x, w] of [
        [-4.6, 4.4],
        [5, 3.6],
      ]) {
        b.box('wood', x, y, -6.2, w, 0.04, 0.3, { color: '#a8683a' });
        for (let k = 0; k < w / 0.24 - 1; k++) {
          const px = x - w / 2 + 0.2 + k * 0.24,
            t = rng();
          if (t < 0.4)
            for (let q = 0; q < 5; q++)
              b.at('china', Cy(0.095, 0.06, 0.016), px, y + 0.05 + q * 0.018, -6.2, { color: '#f6f3ea' });
          else if (t < 0.7)
            b.at('wet', Cy(0.05, 0.05, 0.18), px, y + 0.13, -6.2, {
              color: rng.pick(['#c84a28', '#d8a030', '#5a8a3a', '#8a4a2a']),
            });
          else
            b.at('china', Cy(0.04, 0.032, 0.1), px, y + 0.09, -6.2, {
              color: rng.pick(['#e8551f', '#ffffff', '#3a6a9a']),
            });
        }
      }
    // меню на стене и вывеска
    const menu = canvasTex(1024, 512, (g, w, h) => {
      g.fillStyle = '#20251f';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#b5723e';
      g.lineWidth = 22;
      g.strokeRect(0, 0, w, h);
      g.fillStyle = '#ffd98a';
      g.font = '74px Russo, Arial';
      g.textAlign = 'center';
      g.fillText('НЕСИ ЕДУ — КОРМИ', w / 2, 100);
      g.font = '40px Russo, Arial';
      [
        ['ГОРЯЧИЙ', 'неси быстро, пока не остыло'],
        ['ТОЧНЫЙ', 'давай ровно то, что просят'],
        ['ТРУД', 'корми подряд — платят больше'],
      ].forEach(([a, t], i) => {
        g.textAlign = 'left';
        g.fillStyle = '#ff8a4a';
        g.fillText(a, 60, 200 + i * 98);
        g.fillStyle = '#f4efe0';
        g.font = '33px Rub, Arial';
        g.fillText(t, 330, 198 + i * 98);
        g.font = '40px Russo, Arial';
      });
    });
    b.box(this.pict('menu', menu, 0.45), -4.4, 2.35, -6.3, 2.2, 1.1, 0.05, { fit: true });
    b.box(this.pict('logo', app.tex.logo, 0.5, { alphaTest: 0.4 }), -7.43, 1.45, 0.4, 1.75, 1.85, 0.03, {
      rot: Math.PI / 2,
      fit: true,
      top: false,
    });
    b.box(this.pict('kirp', app.tex.kir, 0.4, { alphaTest: 0.4 }), 7.43, 1.35, 3.6, 1.3, 1.75, 0.03, {
      rot: -Math.PI / 2,
      fit: true,
      top: false,
    });
    b.box(
      this.pict('slog', sign('ГОРЯЧИЙ · ТОЧНЫЙ · ТРУД', '#3b170d', '#ffc56b', 1400, 110), 1.1),
      0.0,
      3.0,
      cz + 0.3,
      5.6,
      0.44,
      0.08,
      { fit: true },
    );
    for (const x of [-2.6, 2.6]) b.rod('dark', [x, 3.5, cz + 0.3], [x, 3.4, cz + 0.3], 0.01, 5, '#222');
    // столы: у каждого места свой бомж
    this.seats = [];
    const cloths = ['#e8551f', '#f2c14e', '#3a8a5a'];
    [-5, 5].forEach((x) =>
      [4, 1.1, -1.7].forEach((z, i) => {
        this.table(x, z, 0.55, cloths[i]);
        this.pendant(x, 2.15, z, i % 2 ? '#2a6a5a' : '#d8501c');
        for (const s of [-1, 1]) {
          this.chair(x + s * 0.92, z, -s * Math.PI * 0.5, s > 0 ? '#c8502a' : '#b8862a');
          this.seats.push({ x: x + s * 0.88, z, h: -s * Math.PI * 0.5, px: x + s * 0.3, pz: z });
        }
      }),
    );
    for (const x of [-2.4, 0, 2.4]) this.pendant(x, 2.15, cz + 0.1);
    for (const z of [3.5, -0.8]) for (const x of [-5, 5]) this.light(x, 1.95, z, '#ffb56a', 9, 8);
    this.light(0, 2.0, cz + 1.1, '#ffb56a', 5, 8);
    this.light(2.6, 2.6, -5.4, '#fff0d8', 2.6, 6);
    // ковёр, огнетушитель, фикус
    b.box('cloth', 0, 0, 1.2, 2.2, 0.012, 5.4, { color: '#8a2f1c' });
    b.box('cloth', 0, 0.001, 1.2, 1.9, 0.013, 5.1, { color: '#b5542a' });
    b.at('paint', Cy(0.07, 0.07, 0.42), -7.2, 0.9, 5.6, { color: '#d01c14' });
    b.at('mattec', Cy(0.24, 0.17, 0.42), 6.9, 0.21, 5.9, { color: '#e8e0d0' });
    for (let j = 0; j < 46; j++) {
      const a = j * 2.4,
        r = 0.12 + (j % 7) * 0.06;
      b.at(
        'wet',
        new THREE.SphereGeometry(0.12, 8, 6),
        6.9 + Math.cos(a) * r,
        0.75 + (j % 11) * 0.11,
        5.9 + Math.sin(a) * r,
        { s: [1, 0.12, 0.45], ry: a, rz: 0.5, color: j % 4 ? '#2f6a2c' : '#4a8a38' },
      );
    }
    b.rod('mattec', [6.9, 0.4, 5.9], [6.9, 1.6, 5.9], 0.02, 6, '#6a4a2a');
    this.post(6.9, 5.9, 0.3, 2);
    this.kir = this.person('chef', 0, 0.4, -4.55, 0.55, 'counter', 0);
    this.items.push({
      x: 0.4,
      z: cz + 1.1,
      r: 1.4,
      label: () => app.game.kirLabel(),
      use: () => app.game.talkKir(),
    });
    this.finish();
  }
}

// ───────── магазины ─────────
export class ShopRoom extends Room {
  constructor(app, kind) {
    const O = {
      market: {
        floor: 'tileA',
        wall: 'wall',
        wallColor: '#e8f0ea',
        hemi: 1.35,
        sun: 1.4,
        key: '#f4f8ff',
        sky: '#f8fbff',
        env: 0.5,
        trim: '#1c7a3c',
      },
      bakery: {
        floor: 'tileB',
        wall: 'wall',
        wallColor: '#f0dab0',
        dado: 'wood',
        dadoColor: '#c08a50',
        hemi: 1.05,
        sun: 1.5,
        sill: true,
      },
      grill: {
        floor: 'tileC',
        wall: 'wall',
        wallColor: '#d86a34',
        back: 'tileW',
        backColor: '#ffffff',
        hemi: 1.0,
        sun: 1.4,
      },
    }[kind];
    super(app, kind, kind === 'market' ? 13 : 9.5, kind === 'market' ? 10.5 : 8, 3.3, O);
    this.kind = kind;
    this[kind]();
    const s = SHOP_INFO[kind].sign;
    this.b.box(this.pict('name', sign(...s, 1400, 150), 0.9), 0, 2.72, -this.d / 2 + 0.08, 4.6, 0.46, 0.06, {
      fit: true,
    });
    this.finish();
  }
  desk(x, z, rot = 0) {
    // касса: лента, монитор, терминал
    const b = this.b;
    b.box('paint', x, 0, z, 2.1, 0.86, 0.7, { color: '#e8eae8', rot });
    b.box('dark', x, 0.86, z, 2.14, 0.04, 0.74, { color: '#3a3c40', rot });
    b.box('dark', x + 0.55, 0.9, z - 0.1, 0.34, 0.26, 0.05, { color: '#15171a', rot: rot + 0.4 });
    b.box('paint', x + 0.1, 0.9, z + 0.18, 0.09, 0.05, 0.16, { color: '#26282c', rot: 0.2 });
    b.box('steel', x - 0.5, 0.9, z, 0.3, 0.02, 0.3, { color: '#c8ccd0', rot });
    this.solid(x, z, 2.15, 0.75, 1);
  }
  market() {
    const b = this.b;
    this.shelf('lapsha', -4.4, -4.85, 0, 2.4);
    this.shelf('tushenka', -1.5, -4.85, 0, 2.4);
    this.shelf('yabloki', 1.4, -4.85, 0, 2.4);
    this.shelf('pelmeni', -6.15, -1.7, Math.PI / 2, 2.3);
    this.shelf('kolbasa', -6.15, 1.3, Math.PI / 2, 2.3);
    this.shelf('kefir', 6.15, -2.6, -Math.PI / 2, 2.3);
    // холодильники со стеклом у той же стены
    for (let k = 0; k < 2; k++) {
      const x = 4.4 + k * 1.05;
      b.box('paint', x, 0, -4.9, 1, 2.1, 0.6, { color: '#f4f6f8' });
      b.box('lampc', x, 0.2, -4.585, 0.86, 1.75, 0.01, {});
      for (let f = 0; f < 4; f++)
        for (let i = 0; i < 7; i++)
          b.at('wet', Cy(0.034, 0.036, 0.24, 12), x - 0.36 + i * 0.12, 0.4 + f * 0.43, -4.54, {
            color: ['#d8401c', '#2a7ac8', '#e8b020', '#3a9a4a'][(f + k) % 4],
          });
      b.box('glass', x, 0.15, -4.48, 0.95, 1.85, 0.02, {});
      b.rod('steel', [x + 0.42, 0.7, -4.44], [x + 0.42, 1.5, -4.44], 0.014, 8);
    }
    this.solid(4.9, -4.85, 2.2, 0.9, 2.2);
    // островок с овощами и коробками
    b.box('wood', -0.8, 0, -1.4, 3, 0.6, 1.1, { color: '#b5804a' });
    for (let k = 0; k < 4; k++) {
      const x = -1.9 + k * 0.74,
        col = ['#e8842a', '#8a5a34', '#4a8a34', '#d83a28'][k];
      b.box('wood', x, 0.6, -1.4, 0.7, 0.14, 1, { color: '#d8a868', top: false });
      for (let i = 0; i < 42; i++)
        b.at(
          'crust',
          new THREE.SphereGeometry(0.055, 8, 6),
          x - 0.28 + (i % 6) * 0.11,
          0.68 + (i % 5 === 0 ? 0.07 : 0),
          -1.83 + ((i / 6) | 0) * 0.14,
          { s: k === 0 ? [0.6, 0.6, 1.7] : [1, 0.9, 1.1], color: col, ry: i },
        );
    }
    this.solid(-0.8, -1.4, 3, 1.1, 0.8);
    for (let k = 0; k < 5; k++)
      b.box('mattec', 3 + (k % 3) * 0.52, ((k / 3) | 0) * 0.42, 1 + (k % 2) * 0.05, 0.5, 0.4, 0.42, {
        color: '#c09058',
        rot: 0.05 * k,
      });
    this.solid(3.5, 1, 1.7, 0.5, 0.85);
    this.desk(3.7, 3.4);
    this.clerk = this.person('clerk', 0, 3.7, 2.65, 0, 'counter', 0);
    b.box(
      this.pict('akc', sign('АКЦИЯ: ПЕЛЬМЕНИ ДРУЖБЫ', '#c81e14', '#ffe85a', 1200, 160), 0.6),
      -6.42,
      2.5,
      -0.2,
      3.6,
      0.5,
      0.04,
      { rot: Math.PI / 2, fit: true },
    );
    this.light(0, 2.9, 0, '#f4f8ff', 8, 12);
  }
  bakery() {
    const b = this.b;
    this.showcase(['baton', 'pirozhok', 'vatrushka', 'tort', 'picca'], 0, -1.6, 6.6);
    for (let f = 0; f < 3; f++) {
      b.box('wood', -1.2, 0.95 + f * 0.55, -3.8, 5.4, 0.05, 0.4, { color: '#a8683a' });
      for (let k = 0; k < 17; k++)
        putFood(
          b,
          (k + f) % 5 ? 'baton' : 'vatrushka',
          -3.7 + k * 0.31,
          1 + f * 0.55,
          -3.78,
          Math.PI / 2 + this.rng.range(-0.15, 0.15),
          1.1,
        );
    }
    // печь
    b.box('tileW', 3.2, 0, -3.6, 1.7, 2.3, 0.8, { color: '#f0e0c8' });
    b.box('dark', 3.2, 0.95, -3.19, 1.1, 0.6, 0.03, { color: '#16120e' });
    b.box('hot', 3.2, 1.0, -3.17, 0.9, 0.18, 0.02);
    this.solid(0, -3.7, 9.4, 0.7, 2.4);
    this.clerk = this.person('clerk', 1, 0.4, -2.55, 0, 'counter', 0);
    this.table(3.3, 2.3, 0.45, '#e8c070');
    this.chair(3.3, 1.5, 0, '#c8862a');
    for (const x of [-2.2, 0, 2.2]) this.pendant(x, 2.05, -1.5, '#e8c070');
    this.light(0, 1.95, -0.9, '#ffc078', 11, 9);
    this.light(3.1, 1.2, -2.7, '#ff7a2a', 5, 4);
  }
  grill() {
    const b = this.b;
    this.showcase(['shaurma', 'shashlik', 'hotdog', 'borsch', 'chai'], 0, -1.6, 6.6, '#e0a050', '#7a2f18');
    // вертикальный гриль
    b.box('steel', -1.7, 0, -3.5, 1.1, 0.9, 0.7);
    this.spit = new THREE.Group();
    const s = new Batch(this.M, 0);
    for (let k = 0; k < 13; k++)
      s.at(
        'crust',
        Cy(0.17 + Math.sin(k * 0.24) * 0.07, 0.16 + Math.sin(k * 0.24) * 0.07, 0.055, 18),
        0,
        k * 0.055,
        0,
        { color: k % 3 ? '#8a4a22' : '#a8602c', ry: k },
      );
    s.rod('steel', [0, -0.1, 0], [0, 0.85, 0], 0.014, 8);
    s.build(this.spit);
    this.spit.position.set(-1.7, 1.08, -3.4);
    this.scene.add(this.spit);
    for (let k = 0; k < 4; k++) b.box('hot', -1.7, 1.02 + k * 0.17, -3.78, 0.5, 0.09, 0.03);
    b.box('steel', -1.7, 0.9, -3.82, 0.7, 0.95, 0.05, { color: '#888c90' });
    // мангал
    b.box('dark', 1.6, 0.0, -3.5, 2, 0.82, 0.6, { color: '#26221f' });
    b.box('hot', 1.6, 0.83, -3.5, 1.8, 0.02, 0.4);
    for (let k = 0; k < 8; k++) putFood(b, 'shashlik', 0.85 + k * 0.215, 0.88, -3.48, Math.PI / 2, 1.25);
    this.solid(0, -3.6, 9.4, 0.85, 2);
    this.clerk = this.person('clerk', 2, -0.3, -2.55, 0, 'cook', 0);
    this.table(-3.4, 2.1, 0.42, '#e8551f');
    this.table(3.4, 2.1, 0.42, '#e8551f');
    this.light(0, 2.2, -0.8, '#ffb060', 10, 9);
    this.light(0.4, 1.4, -3, '#ff6a20', 8, 5);
  }
  update(dt, hero) {
    super.update(dt, hero);
    if (this.spit) this.spit.rotation.y += dt * 0.9;
    if (this.clerk && this.wave > 0) {
      this.wave -= dt;
      this.clerk.pose = this.wave > 0 ? 'cheer' : this.kind === 'grill' ? 'cook' : 'counter';
    }
  }
}
