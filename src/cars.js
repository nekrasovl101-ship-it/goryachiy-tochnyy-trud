// Машины с фотографий: серая Lada Vesta, белая ГАЗель Next и чёрная Lamborghini Huracán Spyder.
// Кузов — «лофт» по продольным линиям, а фары, решётки, стёкла, стыки дверей проецируются на него лучами.
import * as THREE from 'three';
import { oily } from './gloss.js';
import { Batch } from './batch.js';
import { pchip, clamp, lerp, TAU } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ───────── материалы ─────────
function tread() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#777';
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#111';
  for (const x of [78, 124, 170]) g.fillRect(x, 0, 9, 128);
  g.lineWidth = 5;
  g.strokeStyle = '#1a1a1a';
  for (let y = -64; y < 160; y += 32) {
    g.beginPath();
    g.moveTo(0, y + 30);
    g.lineTo(78, y);
    g.moveTo(256, y + 30);
    g.lineTo(178, y);
    g.moveTo(88, y + 10);
    g.lineTo(124, y + 22);
    g.moveTo(133, y + 22);
    g.lineTo(170, y + 10);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function meshTexture(kind) {
  // соты и решётки
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#050505';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#4a4d50';
  g.lineWidth = 9;
  if (kind === 'slats')
    for (let y = 16; y < 128; y += 32) {
      const q = g.createLinearGradient(0, y - 10, 0, y + 10);
      q.addColorStop(0, '#5a5d60');
      q.addColorStop(1, '#0b0b0b');
      g.fillStyle = q;
      g.fillRect(0, y - 9, 128, 17);
    }
  else
    for (const [x, y] of [
      [0, 0],
      [128, 0],
      [64, 64],
      [0, 128],
      [128, 128],
    ]) {
      g.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * TAU;
        g.lineTo(x + Math.cos(a) * 58, y + Math.sin(a) * 40);
      }
      g.stroke();
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
let gaugeT = null;
/** Светящийся щиток приборов. */
function gauges() {
  if (gaugeT) return gaugeT;
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#05080c';
  g.fillRect(0, 0, 384, 160);
  for (const x of [86, 298]) {
    g.strokeStyle = '#2a6ad0';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(x, 84, 62, 2.4, 7);
    g.stroke();
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    for (let i = 0; i < 11; i++) {
      const a = 2.4 + i * 0.46;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * 48, 84 + Math.sin(a) * 48);
      g.lineTo(x + Math.cos(a) * 57, 84 + Math.sin(a) * 57);
      g.stroke();
    }
    g.strokeStyle = '#ff4a2a';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(x, 84);
    g.lineTo(x - 34, 60);
    g.stroke();
  }
  g.fillStyle = '#7fe0ff';
  g.font = 'bold 30px Arial';
  g.textAlign = 'center';
  g.fillText('17:20', 192, 70);
  g.fillStyle = '#4dff88';
  g.fillRect(168, 92, 48, 7);
  gaugeT = new THREE.CanvasTexture(c);
  gaugeT.colorSpace = THREE.SRGBColorSpace;
  return gaugeT;
}
function emblem(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.translate(128, 128);
  const chrome = g.createLinearGradient(0, -110, 0, 110);
  chrome.addColorStop(0, '#fff');
  chrome.addColorStop(0.5, '#8b9196');
  chrome.addColorStop(0.55, '#e8ebee');
  chrome.addColorStop(1, '#6c7176');
  if (kind === 'lada') {
    g.fillStyle = chrome;
    g.beginPath();
    g.ellipse(0, 0, 122, 74, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#15181b';
    g.beginPath();
    g.ellipse(0, 0, 106, 60, 0, 0, TAU);
    g.fill();
    g.strokeStyle = chrome;
    g.lineWidth = 13;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-72, 22);
    g.quadraticCurveTo(0, 44, 72, 14);
    g.moveTo(-22, 30);
    g.quadraticCurveTo(-34, -50, 26, -44);
    g.quadraticCurveTo(66, -30, 28, 20);
    g.moveTo(-50, 18);
    g.lineTo(-18, -20);
    g.stroke();
  } else if (kind === 'gaz') {
    g.fillStyle = chrome;
    g.beginPath();
    g.moveTo(0, -116);
    g.lineTo(88, -70);
    g.lineTo(74, 60);
    g.lineTo(0, 118);
    g.lineTo(-74, 60);
    g.lineTo(-88, -70);
    g.fill();
    g.fillStyle = '#16191c';
    g.beginPath();
    g.moveTo(0, -94);
    g.lineTo(68, -58);
    g.lineTo(58, 50);
    g.lineTo(0, 94);
    g.lineTo(-58, 50);
    g.lineTo(-68, -58);
    g.fill();
    g.strokeStyle = chrome;
    g.lineWidth = 12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-34, 48);
    g.lineTo(-20, -6);
    g.lineTo(18, -14);
    g.lineTo(34, -58);
    g.moveTo(18, -14);
    g.lineTo(22, 46);
    g.moveTo(34, -58);
    g.lineTo(8, -70);
    g.moveTo(34, -52);
    g.lineTo(50, -38);
    g.stroke();
  } else {
    g.fillStyle = '#d9ae4a';
    g.beginPath();
    g.moveTo(-84, -96);
    g.quadraticCurveTo(0, -122, 84, -96);
    g.quadraticCurveTo(92, 40, 0, 120);
    g.quadraticCurveTo(-92, 40, -84, -96);
    g.fill();
    g.fillStyle = '#0b0b0c';
    g.beginPath();
    g.moveTo(-72, -84);
    g.quadraticCurveTo(0, -106, 72, -84);
    g.quadraticCurveTo(78, 34, 0, 104);
    g.quadraticCurveTo(-78, 34, -72, -84);
    g.fill();
    g.fillStyle = '#d9ae4a';
    g.beginPath();
    g.ellipse(4, 8, 40, 20, -0.4, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(-34, 22, 15, 0, TAU);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = '#d9ae4a';
    g.beginPath();
    g.moveTo(-40, 14);
    g.lineTo(-56, 0);
    g.moveTo(34, -4);
    g.quadraticCurveTo(56, -40, 30, -46);
    g.moveTo(26, 14);
    g.lineTo(36, 46);
    g.moveTo(-8, 22);
    g.lineTo(-18, 52);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function plateTexture(text, region) {
  const c = document.createElement('canvas');
  c.width = 520;
  c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f5f2';
  g.beginPath();
  g.roundRect(0, 0, 520, 112, 12);
  g.fill();
  g.strokeStyle = '#111';
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(5, 5, 510, 102, 9);
  g.stroke();
  g.beginPath();
  g.moveTo(400, 5);
  g.lineTo(400, 107);
  g.stroke();
  g.fillStyle = '#111';
  g.textAlign = 'center';
  g.font = '900 78px "Arial Narrow",Arial';
  g.fillText(text, 204, 86, 370);
  g.font = '900 54px "Arial Narrow",Arial';
  g.fillText(region, 457, 60);
  g.font = 'bold 24px Arial';
  g.fillText('RUS', 446, 94);
  g.fillStyle = '#fff';
  g.fillRect(474, 76, 28, 7);
  g.fillStyle = '#1b3fa8';
  g.fillRect(474, 83, 28, 7);
  g.fillStyle = '#c9202a';
  g.fillRect(474, 90, 28, 7);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

let common = null;
const GLOSSY = {
  lada: { base: 0.09, flake: 0.16 },
  gaz: { base: 0.07 },
  lambo: { base: 0.1, flake: 0.3 },
  fleet: { base: 0.08, flake: 0.1 },
  glass: { base: 0.12, power: 3 },
  tint: { base: 0.14, power: 3 },
  lens: { base: 0.1, power: 3 },
  gloss: { base: 0.08 },
  chrome: { base: 0.72, rough: 0.5 },
  alu: { base: 0.35, rough: 2.5 },
  yellow: { base: 0.07 },
};
const paints = new Map();
/** Краска конкретной машины из потока: один материал на цвет. */
export function fleetPaint(color) {
  const k = color.getHexString();
  if (!paints.has(k)) {
    const m = carMaterials().fleet.material.clone();
    m.color.copy(color);
    paints.set(k, oily(m, GLOSSY.fleet));
  }
  return paints.get(k);
}
export function carMaterials() {
  if (common) return common;
  buildMaterials();
  for (const k in GLOSSY) oily(common[k].material, GLOSSY[k]);
  return common;
}
function buildMaterials() {
  const S = (o) => ({ material: new THREE.MeshStandardMaterial({ vertexColors: true, ...o }) }),
    P = (o) => ({ material: new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o }) });
  const paint = (color, metal, rough) =>
    P({
      color,
      metalness: metal,
      roughness: rough,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.05,
    });
  return (common = {
    lada: paint('#78828a', 0.5, 0.34),
    gaz: paint('#eef1f2', 0.05, 0.38),
    lambo: paint('#0b0c0e', 0.55, 0.22),
    fleet: paint('#ffffff', 0.25, 0.36),
    glass: {
      material: new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        color: '#10181c',
        roughness: 0.03,
        metalness: 0.1,
        transparent: true,
        opacity: 0.5,
        envMapIntensity: 1.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      order: 5,
      cast: false,
    },
    tint: P({
      color: '#07090b',
      roughness: 0.05,
      metalness: 0.3,
      clearcoat: 1,
      envMapIntensity: 1.3,
      side: THREE.DoubleSide,
    }),
    lens: {
      material: new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        color: '#dfe9ee',
        roughness: 0.03,
        transparent: true,
        opacity: 0.26,
        envMapIntensity: 2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
      order: 6,
      cast: false,
    },
    dash: {
      material: new THREE.MeshStandardMaterial({
        map: gauges(),
        emissiveMap: gauges(),
        emissive: '#fff',
        emissiveIntensity: 0.9,
        roughness: 0.3,
      }),
      cast: false,
    },
    black: S({ color: '#141517', roughness: 0.55, side: THREE.DoubleSide }),
    gloss: P({ color: '#08090a', roughness: 0.18, clearcoat: 1, side: THREE.DoubleSide }),
    plastic: S({ color: '#33373b', roughness: 0.78, side: THREE.DoubleSide }),
    seam: {
      material: new THREE.MeshStandardMaterial({ color: '#050506', roughness: 1, side: THREE.DoubleSide }),
      cast: false,
    },
    chrome: S({ color: '#f1f4f6', metalness: 1, roughness: 0.08, side: THREE.DoubleSide }),
    alu: S({ color: '#b9bec3', metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }),
    rubber: {
      material: new THREE.MeshStandardMaterial({
        color: '#26262a',
        roughness: 0.92,
        bumpMap: tread(),
        bumpScale: 2,
        vertexColors: true,
      }),
      tile: [1, 1],
    },
    comb: {
      material: new THREE.MeshStandardMaterial({
        map: meshTexture('comb'),
        roughness: 0.4,
        metalness: 0.4,
        side: THREE.DoubleSide,
      }),
      tile: [1, 1],
    },
    slats: {
      material: new THREE.MeshStandardMaterial({
        map: meshTexture('slats'),
        roughness: 0.35,
        metalness: 0.5,
        side: THREE.DoubleSide,
      }),
      tile: [1, 1],
    },
    seat: S({ color: '#2b2c30', roughness: 0.85 }),
    leather: P({ color: '#1c1c1f', roughness: 0.5, clearcoat: 0.2 }),
    yellow: P({ color: '#f0b400', roughness: 0.3, clearcoat: 1 }),
    eLada: {
      material: new THREE.MeshStandardMaterial({
        map: emblem('lada'),
        transparent: true,
        metalness: 0.5,
        roughness: 0.25,
        alphaTest: 0.4,
      }),
    },
    eGaz: {
      material: new THREE.MeshStandardMaterial({
        map: emblem('gaz'),
        transparent: true,
        metalness: 0.5,
        roughness: 0.25,
        alphaTest: 0.4,
      }),
    },
    eLambo: {
      material: new THREE.MeshStandardMaterial({
        map: emblem('lambo'),
        transparent: true,
        metalness: 0.4,
        roughness: 0.3,
        alphaTest: 0.4,
      }),
    },
    plate: {
      material: new THREE.MeshStandardMaterial({ map: plateTexture('К 777 ИР', '77'), roughness: 0.4 }),
    },
  });
}
/** Лампы у каждой машины свои, чтобы стоп-сигналы не загорались у всех сразу. */
const lampSet = () => ({
  head: {
    material: new THREE.MeshStandardMaterial({
      color: '#e9eef2',
      emissive: '#f2f6ff',
      emissiveIntensity: 0.7,
      roughness: 0.35,
      side: THREE.DoubleSide,
    }),
    cast: false,
  },
  tail: {
    material: new THREE.MeshPhysicalMaterial({
      color: '#8c0d10',
      emissive: '#ff1408',
      emissiveIntensity: 0.25,
      roughness: 0.1,
      clearcoat: 1,
      side: THREE.DoubleSide,
    }),
    cast: false,
  },
  turn: {
    material: new THREE.MeshStandardMaterial({
      color: '#d8781c',
      emissive: '#ff8a10',
      emissiveIntensity: 0,
      roughness: 0.2,
      side: THREE.DoubleSide,
    }),
    cast: false,
  },
  rev: {
    material: new THREE.MeshStandardMaterial({
      color: '#dfe3e6',
      emissive: '#ffffff',
      emissiveIntensity: 0,
      roughness: 0.15,
      side: THREE.DoubleSide,
    }),
    cast: false,
  },
});

// ───────── построитель кузова ─────────
class Body {
  /**
   * lines[j] = { x:[[z,x]..], y:[[z,y]..], f, r }: продольная линия; f/r — где она кончается спереди/сзади.
   * Линии идут от порога (0) к осевой крыши (последняя, x = 0).
   */
  constructor(spec, b) {
    this.s = spec;
    this.b = b;
    this.L = spec.lines.map((l) => ({ x: pchip(l.x), y: pchip(l.y), f: l.f, r: l.r }));
    this.K = this.L.length - 1;
    this.bow = pchip(spec.bow);
    this.tris = [];
  }
  z(j, z) {
    const { zf, zr } = this.s,
      l = this.L[j],
      a = zf - this.s.blend,
      c = zr + this.s.blend;
    return z > a ? a + ((z - a) * (l.f - a)) / (zf - a) : z < c ? c + ((z - c) * (l.r - c)) / (zr - c) : z;
  }
  /** Точка поверхности: z — станция, t — положение между линиями. */
  P(z, t, side = 1) {
    const j = Math.min(this.K - 1, Math.floor(t)),
      u = t - j,
      A = this.L[j],
      B = this.L[j + 1],
      zz = lerp(this.z(j, z), this.z(j + 1, z), u),
      bl = (this.s.bulge[j] || 0) * 4 * u * (1 - u);
    const ax = A.x(z),
      ay = A.y(z),
      bx = B.x(z),
      by = B.y(z);
    let x = lerp(ax, bx, u),
      y = lerp(ay, by, u);
    const dx = bx - ax,
      dy = by - ay,
      l = Math.hypot(dx, dy) || 1;
    x += (dy / l) * bl;
    y -= (dx / l) * bl;
    if (j === this.K - 1 && u === 1) x = 0;
    const mx = this.s.width / 2,
      w = this.bow(z) * (1 - Math.min(1, (x / mx) ** 2));
    return V(x * side, y, zz + w);
  }
  grid(nz, nt, fn, mat, side) {
    const pos = [],
      idx = {},
      N = nz * nt;
    for (let i = 0; i < nz; i++) for (let k = 0; k < nt; k++) pos.push(fn(i, k));
    const all = [];
    for (let i = 0; i < nz - 1; i++)
      for (let k = 0; k < nt - 1; k++) {
        const a = i * nt + k,
          q = [a, a + 1, a + nt + 1, a + nt],
          m = mat(i, k, q);
        if (m === null) {
          all.push(...this.two(q, side));
          continue;
        }
        const t = this.two(q, side);
        (idx[m] = idx[m] || []).push(...t);
        all.push(...t);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        pos.flatMap((p) => [p.x, p.y, p.z]),
        3,
      ),
    );
    g.setIndex(all);
    g.computeVertexNormals();
    const I = new THREE.Matrix4();
    for (const m in idx) {
      const h = new THREE.BufferGeometry();
      h.setAttribute('position', g.attributes.position);
      h.setAttribute('normal', g.attributes.normal);
      h.setIndex(idx[m]);
      this.b.geo(m, h, I);
      const t = idx[m];
      for (let i = 0; i < t.length; i += 3) this.tris.push([pos[t[i]], pos[t[i + 1]], pos[t[i + 2]]]);
    }
    return N;
  }
  two([a, b, c, d], side) {
    return side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
  }

  build() {
    const s = this.s,
      zs = new Set(s.cuts);
    for (let z = s.zr; z < s.zf; z += 0.055) zs.add(z);
    zs.add(s.zf);
    zs.add(s.zr);
    const Z = [...zs]
      .sort((a, b) => a - b)
      .filter((z, i, a) => !i || z - a[i - 1] > 0.004 || s.cuts.includes(z));
    for (const side of [1, -1]) {
      for (const [from, to, sub] of s.groups) {
        // группы гладкости: между ними острое ребро
        const T = [];
        for (let j = from; j < to; j++)
          for (const u of (sub && sub[j]) || [0, 0.2, 0.4, 0.6, 0.8]) T.push(j + u);
        T.push(to);
        const inside = new Set();
        this.grid(
          Z.length,
          T.length,
          (i, k) => {
            const p = this.P(Z[i], T[k], side);
            for (const w of s.wheels) {
              const dy = p.y - w.y,
                dz = p.z - w.z,
                r = Math.hypot(dy, dz);
              if (r < w.R && T[k] < s.archTop) {
                inside.add(i * T.length + k);
                const q = w.R / (r || 1);
                p.y = Math.max(w.y + dy * q, T[k] === 0 ? p.y : -9);
                p.z = w.z + dz * q;
              }
            }
            return p;
          },
          (i, k, q) => {
            if (q.every((v) => inside.has(v))) return null;
            return s.mat((Z[i] + Z[i + 1]) / 2, (T[k] + T[k + 1]) / 2, side);
          },
          side,
        );
      }
      for (const w of s.wheels) {
        // кромка арки и подкрылок
        const x = side * (w.x + 0.005),
          a0 = Math.asin(clamp((this.L[0].y(w.z) - w.y) / w.R, -1, 1)),
          n = 26,
          arc = [];
        for (let i = 0; i <= n; i++) arc.push(lerp(a0, Math.PI - a0, i / n));
        this.grid(
          n + 1,
          4,
          (i, k) =>
            V(
              k === 0 ? this.sideX(w, arc[i], side) : side * lerp(w.x, 0.42, k / 3),
              w.y + Math.sin(arc[i]) * w.R * (k ? 1.0 : 1),
              w.z + Math.cos(arc[i]) * w.R,
            ),
          () => 'seam',
          side,
        );
        if (w.lip)
          this.grid(
            n + 1,
            5,
            (i, k) => {
              const sx = this.sideX(w, arc[i], side),
                r = w.R - 0.012 + [0, 0.004, 0.03, 0.055, 0.066][k],
                o = [0, 0.026, 0.03, 0.022, -0.004][k];
              return V(sx + side * o, w.y + Math.sin(arc[i]) * r, w.z + Math.cos(arc[i]) * r);
            },
            () => w.lip,
            side,
          );
        void x;
      }
    }
    for (const end of [1, -1]) {
      // передняя и задняя стенки
      const zz = end > 0 ? s.zf : s.zr,
        T = [];
      for (let j = 0; j < s.capTo; j++) for (const u of [0, 0.25, 0.5, 0.75]) T.push(j + u);
      T.push(s.capTo);
      const nx = 25;
      this.grid(
        nx,
        T.length,
        (i, k) => {
          const u = (i / (nx - 1)) * 2 - 1,
            e = this.P(zz, T[k], 1),
            mx = s.width / 2,
            b0 = this.bow(zz),
            zE = e.z - b0 * (1 - Math.min(1, (e.x / mx) ** 2)),
            x = e.x * u,
            top =
              k === T.length - 1
                ? this.L[s.capTo + 1]
                  ? this.P(zz, s.capTo + Math.max(0, 1 - Math.abs(u)), 1).y
                  : e.y
                : e.y;
          return V(x, top, zE + b0 * (1 - Math.min(1, (x / mx) ** 2)));
        },
        (i, k) => s.capMat(end, (T[k] + T[k + 1]) / 2),
        -end,
      );
    }
    this.index();
    return this;
  }
  sideX(w, a, side) {
    const y = w.y + Math.sin(a) * w.R,
      z = w.z + Math.cos(a) * w.R;
    let best = this.P(z, 0, 1),
      d = 9;
    for (let t = 0; t <= this.s.archTop; t += 0.05) {
      const p = this.P(z, t, 1),
        q = Math.abs(p.y - y);
      if (q < d) {
        d = q;
        best = p;
      }
    }
    return best.x * side;
  }

  index() {
    // ускорение лучей: сетка по (x,y), (z,y), (x,z)
    this.ax = { front: [0, 1, 2], side: [2, 1, 0], top: [0, 2, 1] };
    this.cells = {};
    const C = 0.12;
    this.C = C;
    for (const k in this.ax) {
      const [u, v] = this.ax[k],
        m = (this.cells[k] = new Map());
      for (const t of this.tris) {
        const c = t.map((p) => p.toArray()),
          x0 = Math.min(c[0][u], c[1][u], c[2][u]),
          x1 = Math.max(c[0][u], c[1][u], c[2][u]),
          y0 = Math.min(c[0][v], c[1][v], c[2][v]),
          y1 = Math.max(c[0][v], c[1][v], c[2][v]);
        for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++)
          for (let j = Math.floor(y0 / C); j <= Math.floor(y1 / C); j++) {
            const q = i * 1000 + j;
            if (!m.has(q)) m.set(q, []);
            m.get(q).push(c);
          }
      }
    }
  }
  /** Проекция точки (u,v) на кузов с направления dir: front|rear|left|right|top. */
  hit(dir, u, v) {
    const k = dir === 'front' || dir === 'rear' ? 'front' : dir === 'top' ? 'top' : 'side',
      sg = dir === 'rear' || dir === 'right' ? -1 : 1,
      [a, b, d] = this.ax[k];
    let best = null,
      bn = null;
    for (const [A, B, Cc] of this.cells[k].get(Math.floor(u / this.C) * 1000 + Math.floor(v / this.C)) ||
      []) {
      const x0 = B[a] - A[a],
        y0 = B[b] - A[b],
        x1 = Cc[a] - A[a],
        y1 = Cc[b] - A[b],
        x2 = u - A[a],
        y2 = v - A[b],
        D = x0 * y1 - x1 * y0;
      if (Math.abs(D) < 1e-9) continue;
      const s = (x2 * y1 - x1 * y2) / D,
        t = (x0 * y2 - x2 * y0) / D;
      if (s < -0.002 || t < -0.002 || s + t > 1.002) continue;
      const w = A[d] + s * (B[d] - A[d]) + t * (Cc[d] - A[d]);
      if (best === null || w * sg > best * sg) {
        best = w;
        const n = V(...B)
          .sub(V(...A))
          .cross(V(...Cc).sub(V(...A)))
          .normalize();
        const c = n.getComponent(d);
        bn = c * sg < 0 ? n.negate() : n;
      }
    }
    if (best === null) return null;
    const p = [0, 0, 0];
    p[a] = u;
    p[b] = v;
    p[d] = best;
    return { p: V(...p), n: bn };
  }
  /** Четырёхугольная накладка на кузов; углы в плоскости проекции, mirror — повторить по X. */
  patch(dir, c, mat, { off = 0.008, n = 10, m = n, mirror = false, uv = [1, 1], color, bulge = 0 } = {}) {
    const run = (dir, c) => {
      const P = [],
        ok = [];
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= m; j++) {
          const s = i / n,
            t = j / m,
            u = lerp(lerp(c[0][0], c[1][0], s), lerp(c[3][0], c[2][0], s), t),
            v = lerp(lerp(c[0][1], c[1][1], s), lerp(c[3][1], c[2][1], s), t),
            h = this.hit(dir, u, v);
          ok.push(!!h);
          P.push(h ? h.p.addScaledVector(h.n, off + bulge * 16 * s * (1 - s) * t * (1 - t)) : V(0, 0, 0));
        }
      const idx = [],
        N = m + 1;
      for (let i = 0; i < n; i++)
        for (let j = 0; j < m; j++) {
          const a = i * N + j,
            q = [a, a + N, a + N + 1, a + 1];
          if (q.every((k) => ok[k])) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        }
      if (!idx.length) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          P.flatMap((p) => [p.x, p.y, p.z]),
          3,
        ),
      );
      const U = [];
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) U.push((i / n) * uv[0], (j / m) * uv[1]);
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      // все накладки смотрят наружу
      const k = idx[0],
        nn = V(0, 0, 0).fromBufferAttribute(g.attributes.normal, k),
        h = this.hit(
          dir,
          ...(dir === 'top'
            ? [P[k].x, P[k].z]
            : dir === 'front' || dir === 'rear'
              ? [P[k].x, P[k].y]
              : [P[k].z, P[k].y]),
        );
      if (h && nn.dot(h.n) < 0) {
        for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
        g.setIndex(idx);
        g.computeVertexNormals();
      }
      this.b.geo(mat, g, new THREE.Matrix4(), color);
    };
    run(dir, c);
    if (mirror)
      dir === 'left'
        ? run('right', c)
        : run(
            dir,
            c.map((p) => [-p[0], p[1]]),
          );
  }
  /** Линия по кузову: стыки, молдинги, хром. */
  line(dir, pts, w, mat, { off = 0.004, mirror = false, thick = 0, color } = {}) {
    const run = (dir, pts) => {
      const P = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]),
          n = Math.max(1, Math.ceil(l / 0.04));
        for (let k = i ? 1 : 0; k <= n; k++) {
          const h = this.hit(
            dir,
            lerp(pts[i][0], pts[i + 1][0], k / n),
            lerp(pts[i][1], pts[i + 1][1], k / n),
          );
          P.push(h);
        }
      }
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i],
          b = P[i + 1];
        if (!a || !b || a.p.distanceTo(b.p) > 0.25) continue;
        const d = b.p.clone().sub(a.p),
          sA = d
            .clone()
            .cross(a.n)
            .normalize()
            .multiplyScalar(w / 2),
          sB = d
            .clone()
            .cross(b.n)
            .normalize()
            .multiplyScalar(w / 2),
          A = a.p.clone().addScaledVector(a.n, off + thick),
          B = b.p.clone().addScaledVector(b.n, off + thick),
          ar = (v) => v.toArray();
        const U = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ],
          A1 = A.clone().sub(sA),
          A2 = A.clone().add(sA),
          B1 = B.clone().sub(sB),
          B2 = B.clone().add(sB);
        this.b.quad(mat, ar(A2), ar(B2), ar(B1), ar(A1), U, color);
        if (thick) {
          const dn = (v) => v.clone().addScaledVector(a.n, -thick - off);
          this.b.quad(mat, ar(dn(A2)), ar(dn(B2)), ar(B2), ar(A2), U, color);
          this.b.quad(mat, ar(A1), ar(B1), ar(dn(B1)), ar(dn(A1)), U, color);
        }
      }
    };
    run(dir, pts);
    if (mirror)
      dir === 'left'
        ? run('right', pts)
        : run(
            dir,
            pts.map((p) => [-p[0], p[1]]),
          );
  }
}

// ───────── колёса ─────────
function wheel(b, kind, R, W) {
  const rr = kind === 'lambo' ? R * 0.74 : R * 0.62,
    lathe = (pts, m, seg = 40, uv) => {
      const g = new THREE.LatheGeometry(
        pts.map((p) => new THREE.Vector2(p[0], p[1])),
        seg,
      );
      b.at(m, g, 0, 0, 0, { rz: -Math.PI / 2, uv });
    };
  lathe(
    [
      [rr, -W / 2 + 0.01],
      [rr + 0.02, -W / 2],
      [R - 0.035, -W / 2 - 0.004],
      [R - 0.008, -W / 2 + 0.025],
      [R, -W / 4],
      [R, W / 4],
      [R - 0.008, W / 2 - 0.025],
      [R - 0.035, W / 2 + 0.004],
      [rr + 0.02, W / 2],
      [rr, W / 2 - 0.01],
    ],
    'rubber',
    44,
    [22, 1],
  );
  lathe(
    [
      [rr, W / 2 - 0.012],
      [rr - 0.014, W / 2 - 0.02],
      [rr - 0.02, W / 2 - 0.06],
      [rr - 0.03, -W / 2 + 0.02],
    ],
    kind === 'gaz' ? 'alu' : 'gloss',
  );
  if (kind === 'lada') {
    // штамповка с отверстиями, как на фото
    lathe(
      [
        [rr - 0.02, W / 2 - 0.05],
        [rr * 0.8, W / 2 - 0.085],
        [rr * 0.55, W / 2 - 0.05],
        [rr * 0.34, W / 2 - 0.04],
        [rr * 0.28, W / 2 - 0.07],
        [0, W / 2 - 0.07],
      ],
      'gloss',
    );
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      b.at(
        'seam',
        new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10),
        W / 2 - 0.062,
        Math.cos(a) * rr * 0.72,
        Math.sin(a) * rr * 0.72,
        { rz: Math.PI / 2 },
      );
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      b.at(
        'alu',
        new THREE.CylinderGeometry(0.012, 0.012, 0.025, 6),
        W / 2 - 0.035,
        Math.cos(a) * rr * 0.42,
        Math.sin(a) * rr * 0.42,
        { rz: Math.PI / 2 },
      );
    }
    b.at('alu', new THREE.CylinderGeometry(0.033, 0.037, 0.03, 16), W / 2 - 0.055, 0, 0, { rz: Math.PI / 2 });
  } else if (kind === 'gaz') {
    lathe(
      [
        [rr - 0.02, W / 2 - 0.06],
        [rr * 0.82, W / 2 - 0.1],
        [rr * 0.6, W / 2 - 0.06],
        [rr * 0.5, W / 2 - 0.03],
        [rr * 0.46, W / 2 - 0.05],
        [0, W / 2 - 0.05],
      ],
      'alu',
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      b.at(
        'seam',
        new THREE.CylinderGeometry(0.028, 0.028, 0.02, 10),
        W / 2 - 0.078,
        Math.cos(a) * rr * 0.76,
        Math.sin(a) * rr * 0.76,
        { rz: Math.PI / 2 },
      );
      if (i < 6) {
        const q = (i / 6) * TAU;
        b.at(
          'plastic',
          new THREE.CylinderGeometry(0.015, 0.015, 0.04, 6),
          W / 2 - 0.03,
          Math.cos(q) * rr * 0.36,
          Math.sin(q) * rr * 0.36,
          { rz: Math.PI / 2 },
        );
      }
    }
    b.at('plastic', new THREE.CylinderGeometry(0.05, 0.062, 0.09, 16), W / 2 - 0.02, 0, 0, {
      rz: Math.PI / 2,
    });
  } else {
    b.at('alu', new THREE.CylinderGeometry(rr * 0.86, rr * 0.86, 0.03, 36), -W * 0.05, 0, 0, {
      rz: Math.PI / 2,
      color: '#8d8f92',
    });
    b.box('yellow', -W * 0.02, -0.05, rr * 0.66, 0.09, 0.17, 0.12);
    b.at('gloss', new THREE.CylinderGeometry(0.06, 0.07, 0.06, 16), W / 2 - 0.05, 0, 0, { rz: Math.PI / 2 });
    for (let i = 0; i < 10; i++) {
      const a = (Math.floor(i / 2) / 5) * TAU + (i % 2 ? 0.2 : -0.2),
        a2 = (Math.floor(i / 2) / 5) * TAU + (i % 2 ? 0.33 : -0.33);
      b.rod(
        'gloss',
        [W / 2 - 0.05, Math.cos(a) * 0.05, Math.sin(a) * 0.05],
        [W / 2 - 0.025, Math.cos(a2) * rr * 0.97, Math.sin(a2) * rr * 0.97],
        0.021,
        6,
        undefined,
        0.016,
      );
    }
    b.at('alu', new THREE.TorusGeometry(rr - 0.008, 0.006, 6, 44), W / 2 - 0.012, 0, 0, { ry: Math.PI / 2 });
  }
}

const seatAt = (b, x, y, z, s = 1, m = 'seat') => {
  b.box(m, x, y, z, 0.5 * s, 0.16, 0.5);
  b.at(m, new THREE.BoxGeometry(0.48 * s, 0.62, 0.14), x, y + 0.42, z - 0.28, { rx: -0.2 });
  b.at(m, new THREE.BoxGeometry(0.26, 0.18, 0.1), x, y + 0.82, z - 0.37, { rx: -0.2 });
};
/** Торпедо: щиток приборов, экран, дефлекторы, рычаг, педали, зеркало. */
const cockpit = (b, x, y, z, w, roof) => {
  b.at('black', new THREE.CapsuleGeometry(0.07, w - 0.2, 6, 14), 0, y, z + 0.06, {
    rz: Math.PI / 2,
    s: [1, 1, 1.5],
  });
  b.at('black', new THREE.SphereGeometry(1, 20, 10), x, y + 0.07, z, { s: [0.17, 0.055, 0.09] });
  b.box('dash', x, y + 0.02, z - 0.055, 0.28, 0.1, 0.012, { rot: Math.PI, fit: true });
  b.box('gloss', x * 0.12, y + 0.0, z - 0.06, 0.24, 0.17, 0.02);
  b.box('dash', x * 0.12, y + 0.015, z - 0.075, 0.21, 0.13, 0.008, { rot: Math.PI, fit: true });
  for (const q of [-1, 1]) {
    b.at('chrome', new THREE.TorusGeometry(0.042, 0.006, 8, 20), (q * w) / 2 - q * 0.12, y, z - 0.05);
    b.at('seam', new THREE.CylinderGeometry(0.04, 0.04, 0.01, 18), (q * w) / 2 - q * 0.12, y, z - 0.048, {
      rx: Math.PI / 2,
    });
  }
  b.box('black', 0, y - 0.46, z - 0.42, 0.17, 0.2, 0.75);
  b.rod('chrome', [0, y - 0.27, z - 0.3], [0, y - 0.12, z - 0.33], 0.008, 6);
  b.at('gloss', new THREE.SphereGeometry(0.027, 14, 10), 0, y - 0.1, z - 0.33);
  for (const q of [-0.1, 0.02, 0.12]) b.box('alu', x + q, y - 0.52, z + 0.12, 0.06, 0.09, 0.015);
  if (roof) {
    b.box('black', 0, roof - 0.1, z - 0.18, 0.22, 0.065, 0.03);
    b.box('chrome', 0, roof - 0.094, z - 0.2, 0.2, 0.05, 0.006);
  }
};
const steer = (b, x, y, z, s = 1) => {
  b.at('black', new THREE.TorusGeometry(0.18 * s, 0.018, 8, 24), x, y, z, { rx: -0.45 });
  b.box('black', x, y - 0.03, z, 0.3 * s, 0.05, 0.02);
  b.rod('black', [x, y, z], [x, y - 0.14, z + 0.3], 0.025, 8);
};
const mirror = (b, paint, x, y, z, w, h, side) => {
  const g = new THREE.SphereGeometry(1, 16, 10);
  b.at(paint, g, x + side * w * 0.5, y, z, { s: [w * 0.56, h * 0.55, 0.1] });
  b.box('tint', x + side * w * 0.5, y - h * 0.38, z - 0.085, w * 0.86, h * 0.74, 0.012);
  b.rod('black', [x - side * 0.05, y - 0.06, z + 0.02], [x + side * w * 0.3, y - 0.05, z], 0.022, 6);
};

// ───────── спецификации ─────────
function buildLada(b, paint) {
  const zf = 2.12,
    zr = -2.22,
    ax = 1.3175,
    R = 0.315;
  const body = new Body(
    {
      zf,
      zr,
      width: 1.764,
      blend: 0.5,
      bow: [
        [zr, -0.14],
        [-1.9, 0],
        [0.35, 0],
        [0.75, 0.1],
        [1.2, 0.02],
        [1.6, 0.04],
        [zf, 0.2],
      ],
      cuts: [-1.62, -1.02, -0.96, -0.5, -0.06, 0.02, 0.72, 0.95, -1.72, -0.9, 0.3],
      capTo: 4,
      archTop: 3,
      bulge: [0, 0.012, 0.012, 0, 0, 0.012],
      groups: [
        [0, 3],
        [3, 4, { 3: [0, 0.05, 0.12, 0.5, 0.9] }],
        [4, 5, { 4: [0, 0.08, 0.3, 0.6, 0.8] }],
      ],
      lines: [
        {
          x: [
            [zr, 0.6],
            [-1.9, 0.74],
            [0, 0.78],
            [1.7, 0.76],
            [zf, 0.62],
          ],
          y: [
            [zr, 0.3],
            [-1.8, 0.22],
            [1.7, 0.2],
            [zf, 0.22],
          ],
          f: 2.06,
          r: -2.12,
        },
        {
          x: [
            [zr, 0.74],
            [-1.8, 0.85],
            [0, 0.852],
            [1.6, 0.86],
            [zf, 0.74],
          ],
          y: [
            [zr, 0.44],
            [-1.4, 0.38],
            [1.4, 0.38],
            [zf, 0.42],
          ],
          f: 2.13,
          r: -2.24,
        },
        {
          x: [
            [zr, 0.76],
            [-1.7, 0.872],
            [-0.2, 0.868],
            [1.4, 0.88],
            [zf, 0.74],
          ],
          y: [
            [zr, 0.72],
            [-1.2, 0.7],
            [0.5, 0.65],
            [1.5, 0.62],
            [zf, 0.6],
          ],
          f: 2.1,
          r: -2.22,
        },
        {
          x: [
            [zr, 0.68],
            [-1.7, 0.81],
            [-0.3, 0.835],
            [0.9, 0.82],
            [1.6, 0.78],
            [zf, 0.64],
          ],
          y: [
            [zr, 0.97],
            [-1.5, 0.98],
            [-0.4, 0.955],
            [0.8, 0.91],
            [1.5, 0.83],
            [zf, 0.72],
          ],
          f: 2.0,
          r: -2.1,
        },
        {
          x: [
            [zr, 0.62],
            [-1.72, 0.72],
            [-1.0, 0.6],
            [-0.4, 0.575],
            [0.2, 0.59],
            [0.95, 0.73],
            [1.5, 0.62],
            [zf, 0.5],
          ],
          y: [
            [zr, 1.0],
            [-1.72, 1.02],
            [-1.0, 1.32],
            [-0.4, 1.415],
            [0.1, 1.4],
            [0.95, 0.95],
            [1.5, 0.875],
            [zf, 0.745],
          ],
          f: 1.97,
          r: -2.12,
        },
        {
          x: [
            [zr, 0],
            [zf, 0],
          ],
          y: [
            [zr, 1.03],
            [-1.72, 1.06],
            [-1.0, 1.375],
            [-0.4, 1.478],
            [0.1, 1.465],
            [0.95, 0.99],
            [1.5, 0.915],
            [zf, 0.77],
          ],
          f: 1.95,
          r: -2.14,
        },
      ],
      wheels: [
        { z: ax, y: 0.33, x: 0.82, R: 0.375 },
        { z: -ax, y: 0.33, x: 0.82, R: 0.375 },
      ],
      mat: (z, t) => {
        if (t > 3 && t < 4) {
          const u = t - 3;
          if (z > -1.62 && z < 0.72) {
            if (u < 0.05 || u > 0.9) return 'gloss';
            if (z > -0.5 && z < -0.06 ? z > -0.34 && z < -0.2 : false) return 'gloss';
            if (z > 0.62 || z < -1.5) return 'gloss';
            return 'glass';
          }
          return paint;
        }
        if (t > 4) {
          const u = t - 4;
          if (z > 0.1 && z < 0.95) return u < 0.08 ? paint : 'glass';
          if (z > -1.72 && z < -1.02) return u < 0.08 ? paint : 'glass';
          return paint;
        }
        return t < 0.999 ? 'plastic' : paint;
      },
      capMat: (e, t) => (t < 1 ? 'plastic' : paint),
    },
    b,
  ).build();
  // перед: соты, X-образный хром, эмблема, фары
  body.patch(
    'front',
    [
      [-0.56, 0.5],
      [0.56, 0.5],
      [0.66, 0.7],
      [-0.66, 0.7],
    ],
    'comb',
    { off: 0.006, n: 24, m: 8, uv: [15, 3] },
  );
  body.patch(
    'front',
    [
      [-0.62, 0.24],
      [0.62, 0.24],
      [0.5, 0.37],
      [-0.5, 0.37],
    ],
    'comb',
    { off: 0.006, n: 24, m: 5, uv: [15, 2] },
  );
  body.patch(
    'front',
    [
      [-0.5, 0.385],
      [0.5, 0.385],
      [0.53, 0.49],
      [-0.53, 0.49],
    ],
    'plastic',
    { off: 0.01, n: 20, m: 4 },
  );
  body.line(
    'front',
    [
      [0.46, 0.705],
      [0.66, 0.7],
      [0.56, 0.49],
      [0.52, 0.42],
      [0.6, 0.3],
      [0.72, 0.25],
    ],
    0.036,
    'chrome',
    { mirror: true, off: 0.012, thick: 0.014 },
  );
  body.line(
    'front',
    [
      [-0.64, 0.715],
      [0.64, 0.715],
    ],
    0.014,
    'chrome',
    { off: 0.012, thick: 0.006 },
  );
  body.patch(
    'front',
    [
      [-0.135, 0.55],
      [0.135, 0.55],
      [0.135, 0.7],
      [-0.135, 0.7],
    ],
    'eLada',
    { off: 0.035, n: 4 },
  );
  body.patch(
    'front',
    [
      [0.5, 0.6],
      [0.72, 0.62],
      [0.72, 0.75],
      [0.46, 0.71],
    ],
    'black',
    { mirror: true, off: 0.005 },
  );
  body.patch(
    'front',
    [
      [0.5, 0.625],
      [0.585, 0.63],
      [0.58, 0.695],
      [0.49, 0.69],
    ],
    'head',
    { mirror: true, off: 0.011, n: 5 },
  );
  body.patch(
    'front',
    [
      [0.605, 0.635],
      [0.69, 0.64],
      [0.69, 0.715],
      [0.6, 0.7],
    ],
    'head',
    { mirror: true, off: 0.011, n: 5 },
  );
  body.line(
    'front',
    [
      [0.47, 0.612],
      [0.6, 0.607],
      [0.72, 0.615],
    ],
    0.016,
    'head',
    { mirror: true, off: 0.014 },
  );
  body.patch(
    'front',
    [
      [0.5, 0.595],
      [0.73, 0.615],
      [0.73, 0.76],
      [0.455, 0.72],
    ],
    'lens',
    { mirror: true, off: 0.02, bulge: 0.02 },
  );
  body.patch(
    'left',
    [
      [1.83, 0.63],
      [1.6, 0.72],
      [1.62, 0.795],
      [1.95, 0.735],
    ],
    'black',
    { mirror: true, off: 0.004 },
  );
  body.line(
    'left',
    [
      [1.64, 0.74],
      [1.86, 0.69],
    ],
    0.02,
    'turn',
    { mirror: true, off: 0.009 },
  );
  body.patch(
    'left',
    [
      [1.8, 0.7],
      [1.7, 0.735],
      [1.7, 0.775],
      [1.88, 0.73],
    ],
    'alu',
    { mirror: true, off: 0.009 },
  );
  body.patch(
    'left',
    [
      [1.85, 0.62],
      [1.58, 0.715],
      [1.6, 0.8],
      [1.97, 0.74],
    ],
    'lens',
    { mirror: true, off: 0.014 },
  );
  body.patch(
    'front',
    [
      [0.6, 0.3],
      [0.69, 0.3],
      [0.69, 0.4],
      [0.6, 0.4],
    ],
    'black',
    { mirror: true, off: 0.012 },
  );
  body.patch(
    'front',
    [
      [0.615, 0.315],
      [0.68, 0.315],
      [0.68, 0.385],
      [0.615, 0.385],
    ],
    'head',
    { mirror: true, off: 0.02, n: 4 },
  );
  // борта: двери, ручки, молдинг
  for (const z of [0.82, -0.24, -1.05])
    body.line(
      'left',
      z > 0.5
        ? [
            [z, 0.3],
            [z + 0.02, 0.6],
            [z - 0.02, 0.9],
          ]
        : z > -0.5
          ? [
              [z, 0.3],
              [z, 0.95],
            ]
          : [
              [-0.93, 0.42],
              [-0.9, 0.62],
              [-1.12, 0.8],
              [-1.16, 0.97],
            ],
      0.011,
      'seam',
      { mirror: true },
    );
  body.line(
    'left',
    [
      [0.82, 0.3],
      [-0.93, 0.3],
    ],
    0.011,
    'seam',
    { mirror: true },
  );
  body.line(
    'left',
    [
      [0.78, 0.45],
      [-0.9, 0.45],
    ],
    0.05,
    'plastic',
    { mirror: true, thick: 0.012 },
  );
  body.line(
    'left',
    [
      [0.86, 0.93],
      [-1.6, 0.985],
    ],
    0.014,
    'chrome',
    { mirror: true, off: 0.008 },
  );
  body.line(
    'left',
    [
      [1.55, 0.7],
      [0.5, 0.74],
      [-1.6, 0.79],
    ],
    0.01,
    'seam',
    { mirror: true, off: -0.003 },
  );
  for (const s of [1, -1]) {
    for (const z of [0.08, -0.82]) {
      b.at('black', new THREE.BoxGeometry(0.02, 0.05, 0.18), s * 0.862, 0.815, z, {});
      b.at(paint, new THREE.CapsuleGeometry(0.016, 0.15, 4, 8), s * 0.885, 0.82, z, { rx: Math.PI / 2 });
    }
    mirror(b, 'gloss', s * 0.84, 1.0, 0.62, 0.2, 0.17, s);
    b.at('turn', new THREE.BoxGeometry(0.13, 0.012, 0.01), s * 0.97, 1.0, 0.715);
  }
  // капот, багажник, дворники
  body.line(
    'top',
    [
      [0.69, 0.98],
      [0.6, 1.5],
      [0.47, 1.93],
    ],
    0.011,
    'seam',
    { mirror: true },
  );
  body.line(
    'top',
    [
      [0.36, 1.0],
      [0.3, 1.9],
    ],
    0.012,
    'seam',
    { mirror: true, off: -0.002 },
  );
  body.line(
    'top',
    [
      [-0.66, -1.76],
      [0.66, -1.76],
    ],
    0.012,
    'seam',
  );
  for (const x of [-0.35, 0.3])
    body.line(
      'top',
      [
        [x, 1.0],
        [x + 0.5, 0.92],
      ],
      0.02,
      'black',
      { off: 0.02, thick: 0.01 },
    );
  // корма
  body.patch(
    'rear',
    [
      [0.4, 0.78],
      [0.72, 0.76],
      [0.72, 0.95],
      [0.46, 0.95],
    ],
    'tail',
    { mirror: true, off: 0.012, bulge: 0.015 },
  );
  body.patch(
    'rear',
    [
      [0.44, 0.83],
      [0.58, 0.82],
      [0.58, 0.87],
      [0.45, 0.88],
    ],
    'rev',
    { mirror: true, off: 0.026, n: 4 },
  );
  body.patch(
    'left',
    [
      [-2.15, 0.78],
      [-1.95, 0.8],
      [-1.9, 0.95],
      [-2.1, 0.96],
    ],
    'tail',
    { mirror: true, off: 0.012 },
  );
  body.line(
    'rear',
    [
      [-0.42, 0.89],
      [0.42, 0.89],
    ],
    0.025,
    'chrome',
    { off: 0.01, thick: 0.01 },
  );
  body.line(
    'rear',
    [
      [-0.64, 0.975],
      [0.64, 0.975],
    ],
    0.011,
    'seam',
  );
  body.line(
    'rear',
    [
      [-0.66, 0.62],
      [0.66, 0.62],
    ],
    0.012,
    'seam',
  );
  body.line(
    'rear',
    [
      [0.38, 0.62],
      [0.38, 0.97],
    ],
    0.01,
    'seam',
    { mirror: true },
  );
  body.patch(
    'rear',
    [
      [-0.28, 0.7],
      [0.28, 0.7],
      [0.28, 0.83],
      [-0.28, 0.83],
    ],
    'black',
    { off: 0.004 },
  );
  body.patch(
    'rear',
    [
      [-0.12, 0.905],
      [0.12, 0.905],
      [0.12, 0.97],
      [-0.12, 0.97],
    ],
    'eLada',
    { off: 0.02, n: 3 },
  );
  body.patch(
    'rear',
    [
      [-0.6, 0.3],
      [0.6, 0.3],
      [0.6, 0.43],
      [-0.6, 0.43],
    ],
    'plastic',
    { off: 0.008 },
  );
  b.box('plate', 0, 0.71, -2.395, 0.52, 0.112, 0.012, { rot: Math.PI, fit: true });
  b.box('black', 0, 0.38, 2.345, 0.54, 0.12, 0.01);
  b.at('alu', new THREE.CylinderGeometry(0.03, 0.03, 0.16, 12), -0.45, 0.28, -2.27, { rx: Math.PI / 2 });
  b.rod('black', [-0.25, 1.44, -0.8], [-0.25, 1.53, -0.95], 0.018, 6);
  b.box('black', 0, 0.24, 0, 1.4, 0.06, 3.9); // низ
  b.box('seat', 0, 0.5, 0.75, 1.46, 0.36, 0.42);
  b.box('black', 0, 0.3, -0.1, 1.48, 0.18, 2.3);
  seatAt(b, 0.38, 0.52, 0.12);
  seatAt(b, -0.38, 0.52, 0.12);
  b.box('seat', 0, 0.5, -0.78, 1.3, 0.2, 0.5);
  b.at('seat', new THREE.BoxGeometry(1.3, 0.55, 0.14), 0, 0.86, -1.08, { rx: -0.3 });
  steer(b, 0.38, 0.92, 0.42);
  cockpit(b, 0.38, 0.9, 0.68, 1.42, 1.43);
  b.box('black', 0, 0.98, -1.4, 1.2, 0.03, 0.5);
  return {
    body,
    R,
    W: 0.2,
    ax,
    track: 0.735,
    kind: 'lada',
    driver: [0.38, 0.72, 0.0, 0.88, 0.46],
    head: [0.62, 0.66, 2.1],
    exhaust: [-0.45, 0.28, -2.36],
    L: 4.42,
    width: 1.78,
    H: 1.5,
  };
}

function buildGaz(b, paint) {
  const zf = 2.72,
    zr = -3.42,
    zfW = 1.82,
    zrW = -1.93,
    R = 0.36;
  const body = new Body(
    {
      zf,
      zr,
      width: 2.07,
      blend: 0.55,
      bow: [
        [zr, 0],
        [0.9, 0],
        [1.3, 0.12],
        [1.85, 0.1],
        [2.2, 0.08],
        [zf, 0.17],
      ],
      cuts: [0.98, 1.88, 1.72, 0.88, 1.2, 1.35, 0.5],
      capTo: 4,
      archTop: 2.6,
      bulge: [0, 0, 0.015, 0.01, 0.012],
      groups: [
        [0, 2],
        [2, 3],
        [3, 4, { 3: [0, 0.06, 0.12, 0.5, 0.92] }],
        [4, 5, { 4: [0, 0.07, 0.3, 0.6, 0.8] }],
      ],
      lines: [
        {
          x: [
            [zr, 0.86],
            [2, 0.86],
            [zf, 0.72],
          ],
          y: [
            [zr, 0.42],
            [1, 0.4],
            [zf, 0.3],
          ],
          f: 2.66,
          r: -3.42,
        },
        {
          x: [
            [zr, 0.98],
            [1.9, 0.985],
            [zf, 0.84],
          ],
          y: [
            [zr, 0.56],
            [zf, 0.5],
          ],
          f: 2.76,
          r: -3.44,
        },
        {
          x: [
            [zr, 1.0],
            [1.5, 1.0],
            [2.1, 0.97],
            [zf, 0.82],
          ],
          y: [
            [zr, 1.15],
            [1, 1.12],
            [2, 1.0],
            [zf, 0.86],
          ],
          f: 2.72,
          r: -3.44,
        },
        {
          x: [
            [zr, 0.99],
            [1.2, 0.985],
            [1.9, 0.95],
            [zf, 0.74],
          ],
          y: [
            [zr, 1.5],
            [0.9, 1.42],
            [1.4, 1.36],
            [1.9, 1.26],
            [zf, 1.06],
          ],
          f: 2.6,
          r: -3.44,
        },
        {
          x: [
            [zr, 0.86],
            [0.4, 0.86],
            [0.98, 0.83],
            [1.3, 0.85],
            [1.88, 0.86],
            [zf, 0.6],
          ],
          y: [
            [zr, 2.6],
            [0.4, 2.6],
            [0.98, 2.36],
            [1.35, 2.0],
            [1.88, 1.32],
            [2.3, 1.24],
            [zf, 1.11],
          ],
          f: 2.54,
          r: -3.42,
        },
        {
          x: [
            [zr, 0],
            [zf, 0],
          ],
          y: [
            [zr, 2.72],
            [-0.3, 2.74],
            [0.4, 2.71],
            [0.98, 2.47],
            [1.35, 2.08],
            [1.88, 1.39],
            [2.3, 1.3],
            [zf, 1.15],
          ],
          f: 2.5,
          r: -3.42,
        },
      ],
      wheels: [
        { z: zfW, y: 0.4, x: 0.95, R: 0.47, lip: 'plastic' },
        { z: zrW, y: 0.4, x: 0.96, R: 0.47, lip: paint },
      ],
      mat: (z, t) => {
        if (t > 4) return z > 0.98 && z < 1.88 ? (t - 4 < 0.07 ? paint : 'glass') : paint;
        if (t > 3 && t < 4 && z > 0.5 && z < 1.72) {
          const u = t - 3;
          return u > 0.12 && u < 0.92 && z < 1.6 ? null : u > 0.06 ? 'gloss' : paint;
        }
        if (z > 2.3 && t < 1.9) return 'plastic';
        if (z > 2.0 && t < 1) return 'plastic';
        return paint;
      },
      capMat: (e, t) => (e > 0 ? (t < 2 ? 'plastic' : paint) : paint),
    },
    b,
  ).build();
  // боковые стёкла двери: режем по форме окна
  for (const s of [1, -1]) {
    const q = (z, t) => body.P(z, t, s).toArray();
    for (let i = 0; i < 12; i++)
      for (let k = 0; k < 4; k++) {
        const z0 = lerp(0.5, 1.6, i / 12),
          z1 = lerp(0.5, 1.6, (i + 1) / 12),
          t0 = lerp(3.12, 3.92, k / 4),
          t1 = lerp(3.12, 3.92, (k + 1) / 4),
          c = [q(z0, t0), q(z1, t0), q(z1, t1), q(z0, t1)];
        b.quad('glass', ...(s > 0 ? c.reverse() : c), [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]);
      }
  }
  // окно салона с рельсом, как на фото
  body.patch(
    'left',
    [
      [-1.25, 1.52],
      [0.12, 1.52],
      [0.12, 2.2],
      [-1.25, 2.2],
    ],
    'tint',
    { off: 0.012, mirror: true },
  );
  body.line(
    'left',
    [
      [-1.27, 1.5],
      [0.14, 1.5],
      [0.14, 2.22],
      [-1.27, 2.22],
      [-1.27, 1.5],
    ],
    0.03,
    'black',
    { off: 0.014, mirror: true },
  );
  body.line(
    'left',
    [
      [-0.55, 1.52],
      [-0.55, 2.2],
    ],
    0.022,
    'black',
    { off: 0.016, mirror: true },
  );
  body.line(
    'left',
    [
      [-0.3, 1.36],
      [-3.1, 1.36],
    ],
    0.05,
    'plastic',
    { off: 0.004, mirror: true, thick: 0.01 },
  );
  for (const z of [1.62, 0.42, -1.35])
    body.line(
      'left',
      z === 1.62
        ? [
            [1.3, 0.52],
            [1.35, 0.78],
            [1.62, 1.0],
            [1.66, 1.34],
          ]
        : [
            [z, 0.5],
            [z, 2.5],
          ],
      0.013,
      'seam',
      { mirror: true },
    );
  body.line(
    'left',
    [
      [1.3, 0.52],
      [-1.35, 0.52],
    ],
    0.013,
    'seam',
    { mirror: true },
  );
  body.line(
    'left',
    [
      [0.42, 2.48],
      [-1.35, 2.48],
    ],
    0.013,
    'seam',
    { mirror: true },
  );
  body.line(
    'left',
    [
      [-3.3, 2.3],
      [-0.6, 2.3],
      [0.4, 2.38],
    ],
    0.012,
    'seam',
    { mirror: true, off: -0.002 },
  );
  body.line(
    'left',
    [
      [-3.35, 0.62],
      [-2.5, 0.62],
    ],
    0.012,
    'seam',
    { mirror: true },
  );
  for (const s of [1, -1]) {
    for (const z of [0.62, 0.26]) {
      b.box('black', s * 1.005, 1.16, z, 0.02, 0.1, 0.2);
      b.at('black', new THREE.CapsuleGeometry(0.02, 0.15, 4, 8), s * 1.03, 1.22, z, { rx: Math.PI / 2 });
    }
    b.box('turn', s * 1.01, 0.9, 1.22, 0.015, 0.05, 0.1);
    b.box('turn', s * 1.0, 0.7, -2.9, 0.015, 0.05, 0.1);
    mirror(b, 'black', s * 0.96, 1.56, 1.5, 0.27, 0.42, s);
  }
  // морда: решётка, хром, эмблема, фары
  body.patch(
    'front',
    [
      [-0.54, 0.68],
      [0.54, 0.68],
      [0.63, 1.03],
      [-0.63, 1.03],
    ],
    'slats',
    { off: 0.008, n: 24, m: 10, uv: [6, 1.4] },
  );
  body.line(
    'front',
    [
      [-0.67, 1.05],
      [-0.4, 1.02],
      [0.4, 1.02],
      [0.67, 1.05],
    ],
    0.035,
    'chrome',
    { off: 0.016, thick: 0.016 },
  );
  body.line(
    'front',
    [
      [-0.56, 0.67],
      [0.56, 0.67],
    ],
    0.025,
    'chrome',
    { off: 0.012, thick: 0.01 },
  );
  body.patch(
    'front',
    [
      [-0.095, 0.87],
      [0.095, 0.87],
      [0.095, 1.09],
      [-0.095, 1.09],
    ],
    'eGaz',
    { off: 0.045, n: 4 },
  );
  body.patch(
    'front',
    [
      [-0.5, 0.38],
      [0.5, 0.38],
      [0.54, 0.52],
      [-0.54, 0.52],
    ],
    'comb',
    { off: 0.008, uv: [10, 1.4], n: 20 },
  );
  body.patch(
    'front',
    [
      [0.58, 0.42],
      [0.78, 0.44],
      [0.78, 0.6],
      [0.62, 0.6],
    ],
    'black',
    { off: 0.01, mirror: true },
  );
  body.patch(
    'front',
    [
      [0.64, 0.46],
      [0.73, 0.46],
      [0.73, 0.56],
      [0.64, 0.56],
    ],
    'head',
    { off: 0.02, mirror: true, n: 4 },
  );
  b.box('plate', 0, 0.55, 2.965, 0.52, 0.112, 0.012, { fit: true });
  const H = [
    [0.58, 0.87],
    [0.81, 0.92],
    [0.8, 1.14],
    [0.57, 1.04],
  ];
  body.patch('front', H, 'black', { off: 0.008, mirror: true });
  body.patch(
    'front',
    [
      [0.6, 0.9],
      [0.68, 0.915],
      [0.67, 1.0],
      [0.6, 0.98],
    ],
    'head',
    { off: 0.016, mirror: true, n: 4 },
  );
  body.patch(
    'front',
    [
      [0.7, 0.93],
      [0.79, 0.95],
      [0.78, 1.05],
      [0.695, 1.02],
    ],
    'head',
    { off: 0.016, mirror: true, n: 4 },
  );
  body.line(
    'front',
    [
      [0.585, 1.03],
      [0.7, 1.07],
      [0.795, 1.12],
    ],
    0.022,
    'head',
    { off: 0.018, mirror: true },
  );
  body.patch('front', H, 'lens', { off: 0.028, mirror: true, bulge: 0.02 });
  body.patch(
    'left',
    [
      [2.5, 0.88],
      [2.18, 0.98],
      [2.22, 1.17],
      [2.62, 1.1],
    ],
    'black',
    { off: 0.006, mirror: true },
  );
  body.line(
    'left',
    [
      [2.25, 1.02],
      [2.46, 0.95],
    ],
    0.025,
    'turn',
    { off: 0.012, mirror: true },
  );
  body.patch(
    'left',
    [
      [2.42, 1.0],
      [2.26, 1.06],
      [2.27, 1.12],
      [2.5, 1.07],
    ],
    'alu',
    { off: 0.012, mirror: true },
  );
  body.patch(
    'left',
    [
      [2.5, 0.88],
      [2.18, 0.98],
      [2.22, 1.17],
      [2.62, 1.1],
    ],
    'lens',
    { off: 0.02, mirror: true },
  );
  body.line(
    'top',
    [
      [0.78, 1.95],
      [0.66, 2.3],
      [0.55, 2.58],
    ],
    0.013,
    'seam',
    { mirror: true },
  );
  for (const x of [-0.6, 0.05])
    body.line(
      'top',
      [
        [x, 1.93],
        [x + 0.62, 1.83],
      ],
      0.026,
      'black',
      { off: 0.022, thick: 0.012 },
    );
  for (const x of [-0.45, 0.45])
    body.line(
      'top',
      [
        [x, 2.0],
        [x * 0.86, 2.6],
      ],
      0.012,
      'seam',
      { off: -0.002 },
    );
  // корма
  body.line(
    'rear',
    [
      [0, 0.55],
      [0, 2.6],
    ],
    0.016,
    'seam',
  );
  body.line(
    'rear',
    [
      [-0.86, 0.55],
      [-0.82, 2.55],
      [0.82, 2.55],
      [0.86, 0.55],
    ],
    0.014,
    'seam',
  );
  body.patch(
    'rear',
    [
      [0.06, 1.55],
      [0.72, 1.55],
      [0.7, 2.25],
      [0.06, 2.25],
    ],
    'tint',
    { off: 0.01, mirror: true },
  );
  for (const s of [1, -1]) {
    b.box('tail', s * 0.9, 1.0, -3.46, 0.13, 0.5, 0.05);
    b.box('turn', s * 0.9, 1.32, -3.465, 0.12, 0.12, 0.05);
    b.box('rev', s * 0.9, 1.02, -3.47, 0.11, 0.1, 0.05);
    for (const y of [0.8, 1.6, 2.3]) b.box('black', s * 0.93, y, -3.45, 0.08, 0.12, 0.05);
  }
  b.box('plastic', 0, 0.42, -3.46, 1.9, 0.18, 0.16);
  b.box('black', 0.08, 1.2, -3.46, 0.05, 0.3, 0.04);
  b.box('plate', -0.35, 0.9, -3.52, 0.52, 0.112, 0.012, { rot: Math.PI, fit: true });
  b.rod('black', [0, 2.7, 0.4], [-0.0, 3.15, 0.12], 0.01, 5);
  b.box('black', 0, 0.42, -0.4, 1.6, 0.1, 5.6);
  b.box('black', 0, 0.5, 1.0, 1.75, 0.35, 1.2);
  b.box('seat', 0, 1.0, 1.66, 1.72, 0.34, 0.4);
  seatAt(b, 0.48, 0.95, 0.86, 1.1);
  seatAt(b, -0.4, 0.95, 0.86, 1.6);
  steer(b, 0.48, 1.44, 1.3, 1.1);
  cockpit(b, 0.48, 1.4, 1.6, 1.74, 2.3);
  b.box('plastic', 0, 0.6, 0.36, 1.8, 1.9, 0.05);
  for (const s of [1, -1]) b.box('black', s * 0.92, 0.75, 1.0, 0.06, 0.62, 1.1);
  return {
    body,
    R,
    W: 0.22,
    ax: zfW,
    axR: zrW,
    track: 0.84,
    kind: 'gaz',
    driver: [0.48, 1.25, 0.78, 1, 0.08],
    head: [0.7, 0.97, 2.78],
    exhaust: [-0.6, 0.34, -3.4],
    L: 6.2,
    width: 2.04,
    H: 2.75,
  };
}

function buildLambo(b, paint) {
  const zf = 2.18,
    zr = -2.2,
    ax = 1.31,
    R = 0.345;
  const body = new Body(
    {
      zf,
      zr,
      width: 1.933,
      blend: 0.6,
      bow: [
        [zr, -0.12],
        [-1.6, 0],
        [0.4, 0],
        [0.62, 0.16],
        [1.15, 0.16],
        [1.6, 0.16],
        [zf, 0.3],
      ],
      cuts: [-0.78, -0.7, 0.38, 0.5, 1.1, 1.2, -0.55, -0.2, 0.2],
      capTo: 4,
      archTop: 3,
      bulge: [0, 0.012, 0.02, 0, 0.008],
      groups: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4, { 3: [0, 0.06, 0.12, 0.5, 0.9] }],
        [4, 5, { 4: [0, 0.07, 0.3, 0.6, 0.8] }],
      ],
      lines: [
        {
          x: [
            [zr, 0.7],
            [-1, 0.84],
            [1.2, 0.84],
            [zf, 0.74],
          ],
          y: [
            [zr, 0.26],
            [-1, 0.14],
            [1.6, 0.12],
            [zf, 0.13],
          ],
          f: 2.2,
          r: -2.05,
        },
        {
          x: [
            [zr, 0.88],
            [-1.3, 0.955],
            [-0.3, 0.9],
            [0.4, 0.9],
            [1.3, 0.955],
            [zf, 0.84],
          ],
          y: [
            [zr, 0.5],
            [-1, 0.34],
            [0.6, 0.28],
            [1.5, 0.3],
            [zf, 0.27],
          ],
          f: 2.2,
          r: -2.18,
        },
        {
          x: [
            [zr, 0.88],
            [-1.3, 0.965],
            [-0.5, 0.93],
            [0.3, 0.88],
            [1.3, 0.955],
            [1.8, 0.9],
            [zf, 0.78],
          ],
          y: [
            [zr, 0.72],
            [-1.2, 0.74],
            [-0.4, 0.62],
            [0.4, 0.52],
            [1.3, 0.62],
            [1.8, 0.53],
            [zf, 0.38],
          ],
          f: 2.08,
          r: -2.16,
        },
        {
          x: [
            [zr, 0.78],
            [-1.2, 0.87],
            [-0.5, 0.86],
            [0.4, 0.82],
            [1.3, 0.83],
            [1.8, 0.76],
            [zf, 0.62],
          ],
          y: [
            [zr, 0.88],
            [-1.2, 0.93],
            [-0.5, 0.86],
            [0.4, 0.79],
            [1.2, 0.775],
            [1.8, 0.62],
            [zf, 0.43],
          ],
          f: 1.98,
          r: -2.12,
        },
        {
          x: [
            [zr, 0.62],
            [-1.3, 0.64],
            [-0.78, 0.6],
            [0.38, 0.57],
            [1.1, 0.68],
            [1.6, 0.58],
            [zf, 0.42],
          ],
          y: [
            [zr, 0.93],
            [-1.3, 0.985],
            [-0.78, 1.0],
            [0.38, 1.125],
            [1.1, 0.8],
            [1.6, 0.69],
            [zf, 0.46],
          ],
          f: 1.95,
          r: -2.14,
        },
        {
          x: [
            [zr, 0],
            [zf, 0],
          ],
          y: [
            [zr, 0.95],
            [-1.3, 1.0],
            [-0.78, 1.04],
            [0.38, 1.165],
            [1.1, 0.83],
            [1.6, 0.71],
            [zf, 0.48],
          ],
          f: 1.95,
          r: -2.14,
        },
      ],
      wheels: [
        { z: ax, y: 0.35, x: 0.9, R: 0.4 },
        { z: -ax, y: 0.36, x: 0.91, R: 0.42 },
      ],
      mat: (z, t) => {
        if (t > 4) {
          if (z > 0.38 && z < 1.1) return t - 4 < 0.07 ? 'gloss' : 'glass';
          if (z > -0.78 && z < 0.38) return z > 0.34 ? 'gloss' : null;
          return paint;
        }
        if (t > 3 && z > -0.78 && z < 1.1) {
          if (z < 0.38) return t - 3 < 0.06 ? 'gloss' : null;
          return t - 3 < 0.12 ? paint : z < 0.46 ? 'gloss' : 'glass';
        }
        return t < 1 ? 'black' : paint;
      },
      capMat: (e, t) => (t < 0.5 ? 'black' : paint),
    },
    b,
  ).build();
  // перед: воздухозаборники, Y-огни, герб
  const intake = [
    [0.2, 0.15],
    [0.83, 0.16],
    [0.76, 0.3],
    [0.3, 0.245],
  ];
  body.patch('front', intake, 'seam', { off: 0.004, mirror: true });
  body.patch(
    'front',
    [
      [0.24, 0.155],
      [0.8, 0.165],
      [0.74, 0.285],
      [0.32, 0.235],
    ],
    'comb',
    { off: 0.007, mirror: true, uv: [9, 2] },
  );
  body.line(
    'front',
    [
      [0.3, 0.25],
      [0.77, 0.305],
      [0.84, 0.16],
    ],
    0.016,
    paint,
    { off: 0.01, mirror: true, thick: 0.016 },
  );
  body.line(
    'front',
    [
      [0.66, 0.16],
      [0.62, 0.28],
    ],
    0.03,
    paint,
    { off: 0.01, mirror: true, thick: 0.02 },
  );
  body.line(
    'front',
    [
      [-0.86, 0.135],
      [0.86, 0.135],
    ],
    0.02,
    'gloss',
    { off: 0.03, thick: 0.02 },
  );
  body.patch(
    'front',
    [
      [-0.17, 0.16],
      [0.17, 0.16],
      [0.21, 0.24],
      [-0.21, 0.24],
    ],
    'black',
    { off: 0.006 },
  );
  b.box('plate', 0, 0.155, 2.545, 0.46, 0.1, 0.012, { fit: true });
  const hl = [
    [0.44, 2.02],
    [0.6, 1.9],
    [0.73, 1.62],
    [0.64, 1.66],
  ];
  body.patch('top', hl, 'black', { off: 0.004, mirror: true, n: 12 });
  body.line(
    'top',
    [
      [0.47, 1.99],
      [0.6, 1.83],
      [0.7, 1.65],
    ],
    0.02,
    'head',
    { off: 0.012, mirror: true },
  );
  body.line(
    'top',
    [
      [0.6, 1.83],
      [0.58, 1.74],
    ],
    0.018,
    'head',
    { off: 0.012, mirror: true },
  );
  body.line(
    'top',
    [
      [0.6, 1.83],
      [0.665, 1.79],
    ],
    0.018,
    'head',
    { off: 0.012, mirror: true },
  );
  body.patch('top', hl, 'lens', { off: 0.018, mirror: true, n: 12 });
  body.patch(
    'top',
    [
      [-0.055, 2.02],
      [0.055, 2.02],
      [0.055, 1.9],
      [-0.055, 1.9],
    ],
    'eLambo',
    { off: 0.01, n: 4 },
  );
  body.line(
    'top',
    [
      [0.66, 1.14],
      [0.5, 1.6],
      [0.2, 1.93],
      [-0.2, 1.93],
      [-0.5, 1.6],
      [-0.66, 1.14],
    ],
    0.01,
    'seam',
  );
  body.line(
    'top',
    [
      [0.42, 1.2],
      [0.26, 1.8],
    ],
    0.016,
    'seam',
    { off: -0.002, mirror: true },
  );
  // борта: дверь, забор воздуха, порог
  body.line(
    'left',
    [
      [0.86, 0.25],
      [0.9, 0.5],
      [0.84, 0.74],
    ],
    0.011,
    'seam',
    { mirror: true },
  );
  body.line(
    'left',
    [
      [-0.42, 0.25],
      [-0.5, 0.5],
      [-0.36, 0.68],
      [-0.46, 0.84],
    ],
    0.011,
    'seam',
    { mirror: true },
  );
  body.patch(
    'left',
    [
      [-0.86, 0.34],
      [-0.56, 0.36],
      [-0.48, 0.6],
      [-0.8, 0.7],
    ],
    'seam',
    { off: 0.005, mirror: true },
  );
  body.line(
    'left',
    [
      [-0.86, 0.34],
      [-0.54, 0.35],
      [-0.46, 0.6],
      [-0.8, 0.71],
    ],
    0.022,
    paint,
    { off: 0.012, thick: 0.014, mirror: true },
  );
  body.line(
    'left',
    [
      [0.8, 0.4],
      [-0.5, 0.43],
    ],
    0.014,
    'seam',
    { off: -0.002, mirror: true },
  );
  for (const s of [1, -1]) {
    b.at(paint, new THREE.BoxGeometry(0.07, 0.05, 1.75), s * 0.9, 0.18, -0.02);
    mirror(b, paint, s * 0.88, 0.96, 0.72, 0.23, 0.13, s);
  }
  // задок: крышка мотора, диффузор, выхлоп
  for (let k = 0; k < 6; k++)
    body.line(
      'top',
      [
        [-0.4 + k * 0.018, -1.0 - k * 0.16],
        [0.4 - k * 0.018, -1.0 - k * 0.16],
      ],
      0.075,
      'gloss',
      { off: 0.012, thick: 0.012 },
    );
  for (const s of [1, -1]) {
    b.at(paint, new THREE.CapsuleGeometry(0.14, 0.5, 6, 12), s * 0.36, 0.98, -1.02, {
      rx: Math.PI / 2 - 0.08,
      s: [1.1, 1, 0.7],
    });
  }
  body.patch(
    'rear',
    [
      [-0.74, 0.6],
      [0.74, 0.6],
      [0.7, 0.84],
      [-0.7, 0.84],
    ],
    'comb',
    { off: 0.006, uv: [16, 3], n: 24 },
  );
  body.line(
    'rear',
    [
      [0.46, 0.74],
      [0.62, 0.745],
      [0.8, 0.79],
    ],
    0.02,
    'tail',
    { off: 0.016, mirror: true },
  );
  body.line(
    'rear',
    [
      [0.62, 0.745],
      [0.68, 0.69],
    ],
    0.018,
    'tail',
    { off: 0.016, mirror: true },
  );
  body.line(
    'rear',
    [
      [0.62, 0.745],
      [0.56, 0.8],
    ],
    0.018,
    'tail',
    { off: 0.016, mirror: true },
  );
  body.patch(
    'rear',
    [
      [-0.8, 0.24],
      [0.8, 0.24],
      [0.82, 0.46],
      [-0.82, 0.46],
    ],
    'black',
    { off: 0.008 },
  );
  for (let k = -3; k <= 3; k++) b.box('gloss', k * 0.2, 0.17, -2.12, 0.016, 0.14, 0.3);
  b.box('rev', 0, 0.4, -2.335, 0.2, 0.03, 0.02);
  for (const x of [-0.14, 0.14]) {
    b.at('alu', new THREE.CylinderGeometry(0.062, 0.058, 0.16, 20, 1, true), x, 0.56, -2.3, {
      rx: Math.PI / 2,
    });
    b.at('seam', new THREE.CylinderGeometry(0.055, 0.055, 0.1, 20), x, 0.56, -2.28, { rx: Math.PI / 2 });
  }
  b.box('plate', 0, 0.44, -2.335, 0.52, 0.112, 0.012, { rot: Math.PI, fit: true });
  b.at(paint, new THREE.BoxGeometry(1.36, 0.022, 0.16), 0, 0.985, -2.1, { rx: 0.08 });
  for (const s of [1, -1]) b.box(paint, s * 0.5, 0.9, -2.1, 0.03, 0.1, 0.14);
  // открытый салон
  b.box('black', 0, 0.16, -0.2, 1.6, 0.14, 3.4);
  b.box('leather', 0, 0.3, 0.72, 1.5, 0.42, 0.5);
  for (const s of [1, -1]) {
    b.box('leather', s * 0.76, 0.3, -0.2, 0.12, 0.5, 1.25);
    b.at('leather', new THREE.BoxGeometry(0.52, 0.16, 0.55), s * 0.36, 0.38, -0.1);
    b.at('leather', new THREE.BoxGeometry(0.5, 0.78, 0.16), s * 0.36, 0.72, -0.46, { rx: -0.28 });
    b.at('yellow', new THREE.BoxGeometry(0.03, 0.6, 0.02), s * 0.36 - 0.1, 0.74, -0.36, { rx: -0.28 });
    b.at('yellow', new THREE.BoxGeometry(0.03, 0.6, 0.02), s * 0.36 + 0.1, 0.74, -0.36, { rx: -0.28 });
  }
  b.box('leather', 0, 0.3, -0.1, 0.2, 0.2, 1.2);
  b.box('leather', 0, 0.3, -0.68, 1.5, 0.62, 0.12);
  steer(b, 0.36, 0.78, 0.3);
  cockpit(b, 0.36, 0.74, 0.54, 1.5, 0);
  b.box('tint', 0, 0.72, 0.5, 0.9, 0.08, 0.06);
  return {
    body,
    R,
    W: 0.27,
    ax,
    track: 0.815,
    kind: 'lambo',
    driver: [0.36, 0.54, -0.2, 0.92, 0.5],
    head: [0.6, 0.6, 2.0],
    exhaust: [0, 0.56, -2.4],
    L: 4.6,
    width: 1.95,
    H: 1.18,
  };
}
const BUILD = { lada: buildLada, gaz: buildGaz, lambo: buildLambo };

// ───────── открывающиеся двери: вырезаются из готового кузова по контуру ─────────
// poly — контур в плоскости (z, y); x — откуда начинается борт; h* — петля
const DOORS = {
  lada: {
    poly: [
      [0.82, 0.31],
      [0.82, 0.93],
      [0.1, 1.37],
      [-0.24, 1.385],
      [-0.24, 0.31],
    ],
    x: 0.56,
    hx: 0.84,
    hz: 0.82,
    panel: 0.74,
    belt: 0.9,
    inner: ['seat', 'plate', 'dash'],
  },
  gaz: {
    poly: [
      [1.3, 0.53],
      [1.6, 0.95],
      [1.66, 1.36],
      [0.98, 2.34],
      [0.42, 2.46],
      [0.42, 0.53],
    ],
    x: 0.62,
    hx: 0.97,
    hz: 1.62,
    panel: 0.9,
    belt: 1.36,
    inner: ['seat', 'plate', 'dash'],
  },
  lambo: {
    poly: [
      [0.86, 0.26],
      [0.88, 0.5],
      [0.84, 0.84],
      [-0.44, 0.84],
      [-0.48, 0.5],
      [-0.42, 0.26],
    ],
    x: 0.71,
    hx: 0.9,
    hy: 0.55,
    hz: 0.82,
    panel: 0.8,
    belt: 0.72,
    inner: ['leather', 'yellow', 'plate', 'dash'],
  },
};
/** Угол k = 0..1: у Ламборгини двери поднимаются, у остальных распахиваются. */
export function swingDoor(car, side, k) {
  for (const d of car.door) {
    if (d.side !== side && side) continue;
    d.v = k;
    if (car.kind === 'lambo') d.pivot.rotation.set(k * 1.05, 0, -d.side * k * 0.2);
    else d.pivot.rotation.set(0, d.side * k * -1.12, 0);
  }
}
function splitDoors(body, kind, mats) {
  const D = DOORS[kind],
    out = { rest: new THREE.Group(), 1: new THREE.Group(), '-1': new THREE.Group() },
    P = D.poly,
    n = P.length;
  // полуплоскости контура (знак по центру масс)
  const cz = P.reduce((a, p) => a + p[0], 0) / n,
    cy = P.reduce((a, p) => a + p[1], 0) / n,
    E = P.map((p, i) => {
      const q = P[(i + 1) % n];
      let a = q[1] - p[1],
        b = -(q[0] - p[0]);
      const l = Math.hypot(a, b);
      a /= l;
      b /= l;
      let c = -(a * p[0] + b * p[1]);
      if (a * cz + b * cy + c < 0) {
        a = -a;
        b = -b;
        c = -c;
      }
      return [a, b, c];
    }),
    zs = P.map((p) => p[0]),
    ys = P.map((p) => p[1]),
    z0 = Math.min(...zs),
    z1 = Math.max(...zs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  for (const m of body.children) {
    const g = m.geometry,
      names = ['position', 'normal', 'uv', 'color'],
      A = names.map((k) => g.attributes[k]),
      sz = [3, 3, 2, 3],
      idx = g.index.array,
      bins = { rest: [], 1: [], '-1': [] };
    const vert = (i) => {
      const v = [];
      A.forEach((a, k) => {
        for (let q = 0; q < sz[k]; q++) v.push(a.array[i * a.itemSize + q]);
      });
      return v;
    };
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const cut = (poly, f) => {
      const I = [],
        O = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i],
          b = poly[(i + 1) % poly.length],
          da = f(a),
          db = f(b);
        (da >= 0 ? I : O).push(a);
        if (da >= 0 !== db >= 0) {
          const c = mix(a, b, da / (da - db));
          I.push(c);
          O.push(c);
        }
      }
      return [I, O];
    };
    const skip = D.inner.includes(m.name);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i],
        b = idx[i + 1],
        c = idx[i + 2],
        p = A[0].array,
        X = [p[a * 3], p[b * 3], p[c * 3]],
        Y = [p[a * 3 + 1], p[b * 3 + 1], p[c * 3 + 1]],
        Z = [p[a * 3 + 2], p[b * 3 + 2], p[c * 3 + 2]],
        side = X[0] + X[1] + X[2] > 0 ? 1 : -1;
      if (
        skip ||
        Math.max(...X.map((v) => v * side)) < D.x ||
        Math.max(...Z) < z0 ||
        Math.min(...Z) > z1 ||
        Math.max(...Y) < y0 ||
        Math.min(...Y) > y1
      ) {
        bins.rest.push([vert(a), vert(b), vert(c)]);
        continue;
      }
      let poly = [vert(a), vert(b), vert(c)];
      const cutters = [
        (v) => v[0] * side - D.x,
        ...E.map(
          ([q, w, e]) =>
            (v) =>
              v[2] * q + v[1] * w + e,
        ),
      ];
      for (const f of cutters) {
        const [I, O] = cut(poly, f);
        if (O.length > 2) bins.rest.push(O);
        poly = I;
        if (poly.length < 3) break;
      }
      if (poly.length > 2) bins[side].push(poly);
    }
    for (const k in bins) {
      if (!bins[k].length) continue;
      const d = [[], [], [], []],
        ix = [];
      let o = 0;
      for (const poly of bins[k]) {
        for (const v of poly) {
          d[0].push(v[0], v[1], v[2]);
          d[1].push(v[3], v[4], v[5]);
          d[2].push(v[6], v[7]);
          d[3].push(v[8], v[9], v[10]);
        }
        for (let q = 1; q < poly.length - 1; q++) ix.push(o, o + q, o + q + 1);
        o += poly.length;
      }
      const ng = new THREE.BufferGeometry();
      names.forEach((name, q) => ng.setAttribute(name, new THREE.Float32BufferAttribute(d[q], sz[q])));
      ng.setIndex(ix);
      const k2 = new THREE.Mesh(ng, m.material);
      k2.name = m.name;
      k2.castShadow = m.castShadow;
      k2.receiveShadow = m.receiveShadow;
      k2.renderOrder = m.renderOrder;
      out[k].add(k2);
    }
  }
  // обшивка двери изнутри: панель, подлокотник, ручка, динамик, стеклоподъёмник
  for (const s of [1, -1]) {
    const b = new Batch(mats, 0),
      low = P.map(([z, y]) => [z, Math.min(y, D.belt)]),
      sh = new THREE.Shape(low.map(([z, y]) => new THREE.Vector2(-z, y))),
      g = new THREE.ExtrudeGeometry(sh, {
        depth: 0.03,
        bevelEnabled: true,
        bevelSize: 0.008,
        bevelThickness: 0.008,
        bevelSegments: 2,
      });
    b.at('black', g, s * D.panel, 0, 0, { ry: Math.PI / 2 });
    const mz = (z0 + z1) / 2,
      my = (y0 + D.belt) / 2,
      x = s * (D.panel - 0.03);
    b.box('black', x, my + 0.02, mz - 0.05, 0.09, 0.07, (z1 - z0) * 0.55);
    b.box('chrome', x - s * 0.02, my + 0.16, mz + (z1 - z0) * 0.22, 0.02, 0.025, 0.13);
    b.at(
      'seam',
      new THREE.CylinderGeometry(0.075, 0.075, 0.02, 22),
      x + s * 0.02,
      y0 + 0.13,
      mz + (z1 - z0) * 0.27,
      { rz: Math.PI / 2 },
    );
    b.box(
      kind === 'lambo' ? 'leather' : 'seat',
      x + s * 0.015,
      my + 0.1,
      mz - 0.05,
      0.03,
      0.12,
      (z1 - z0) * 0.6,
    );
    b.build(out[s]);
  }
  return out;
}

const cache = new Map();
/** Собирает машину: { group, wheels[4], lamps, info }. Геометрия общая для одинаковых. */
export function makeCar(kind, paint = kind, doors = false) {
  const base = carMaterials(),
    lamps = lampSet(),
    key = kind + paint;
  if (!cache.has(key)) {
    const mats = { ...base, ...lamps },
      b = new Batch(mats, 0),
      info = BUILD[kind](b, paint),
      tmp = new THREE.Group();
    delete info.body;
    b.build(tmp);
    const wb = new Batch(mats, 0),
      wg = new THREE.Group();
    wheel(wb, kind, info.R, info.W);
    wb.build(wg);
    cache.set(key, { body: tmp, wheel: wg, info });
  }
  const c = cache.get(key),
    group = new THREE.Group(),
    chassis = new THREE.Group();
  group.add(chassis);
  const clone = (src, dst) =>
    src.children.forEach((m) => {
      const k = new THREE.Mesh(m.geometry, lamps[m.name] ? lamps[m.name].material : m.material);
      k.name = m.name;
      k.castShadow = m.castShadow;
      k.receiveShadow = m.receiveShadow;
      k.renderOrder = m.renderOrder;
      dst.add(k);
    });
  if (doors && !c.split) c.split = splitDoors(c.body, kind, base);
  clone(doors ? c.split.rest : c.body, chassis);
  const wheels = [];
  for (const [sx, zz] of [
    [1, c.info.ax],
    [-1, c.info.ax],
    [1, c.info.axR ?? -c.info.ax],
    [-1, c.info.axR ?? -c.info.ax],
  ]) {
    const st = new THREE.Group(),
      sp = new THREE.Group(),
      fl = new THREE.Group();
    clone(c.wheel, fl);
    if (sx < 0) fl.rotation.y = Math.PI;
    sp.add(fl);
    st.add(sp);
    st.position.set(sx * c.info.track, c.info.R, zz);
    group.add(st);
    wheels.push({ steer: st, spin: sp, baseY: c.info.R, front: zz > 0 });
  }
  const door = [];
  if (doors)
    for (const side of [1, -1]) {
      const D = DOORS[kind],
        pivot = new THREE.Group(),
        in_ = new THREE.Group();
      pivot.position.set(side * D.hx, D.hy ?? 0, D.hz);
      in_.position.copy(pivot.position).negate();
      clone(c.split[side], in_);
      pivot.add(in_);
      chassis.add(pivot);
      door.push({ pivot, side, v: 0 });
    }
  return { group, chassis, wheels, lamps, door, info: c.info, kind };
}
export function setCarLights(car, { night = 0, brake = false, reverse = false, turn = 0, time = 0 }) {
  car.lamps.head.material.emissiveIntensity = lerp(0.55, 5, night);
  car.lamps.tail.material.emissiveIntensity = brake ? 5 : lerp(0.25, 1.6, night);
  car.lamps.rev.material.emissiveIntensity = reverse ? 3 : 0;
  car.lamps.turn.material.emissiveIntensity = turn && Math.sin(time * 9) > 0 ? 4 : 0;
}

/** Много одинаковых машин (поток и парковки) одним пакетом инстансов. */
export class Fleet {
  constructor(scene, kind, max) {
    makeCar(kind, 'fleet');
    const c = cache.get(kind + 'fleet');
    this.info = c.info;
    this.max = max;
    this.n = 0;
    this.parts = [];
    this.lamps = lampSet();
    this.wheelM = [];
    const add = (src, wheel) =>
      src.children.forEach((m) => {
        const im = new THREE.InstancedMesh(
          m.geometry,
          this.lamps[m.name] ? this.lamps[m.name].material : m.material,
          wheel ? max * 4 : max,
        );
        im.castShadow = m.name === 'fleet' || m.name === 'rubber' || m.name === 'plastic';
        im.receiveShadow = true;
        im.renderOrder = m.renderOrder;
        im.frustumCulled = false;
        im.count = 0;
        if (m.name === 'fleet') im.setColorAt(0, new THREE.Color('#fff'));
        scene.add(im);
        this.parts.push({ im, wheel, paint: m.name === 'fleet' });
      });
    add(c.body, false);
    add(c.wheel, true);
    this.m = new THREE.Matrix4();
    this.q = new THREE.Matrix4();
    this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.tmp = new THREE.Matrix4();
  }
  begin() {
    this.n = 0;
  }
  push(x, y, z, rot, color, spin = 0, steer = 0) {
    if (this.n >= this.max) return;
    const i = this.n++,
      I = this.info;
    this.m.makeRotationY(rot).setPosition(x, y, z);
    const W = [
      [1, I.ax],
      [-1, I.ax],
      [1, I.axR ?? -I.ax],
      [-1, I.axR ?? -I.ax],
    ];
    for (const p of this.parts) {
      if (!p.wheel) {
        p.im.setMatrixAt(i, this.m);
        if (p.paint) p.im.setColorAt(i, color);
      } else
        for (let k = 0; k < 4; k++) {
          this.e.set(W[k][0] < 0 ? -spin : spin, (W[k][0] < 0 ? Math.PI : 0) + (k < 2 ? steer : 0), 0);
          this.q.makeRotationFromEuler(this.e).setPosition(W[k][0] * I.track, I.R, W[k][1]);
          p.im.setMatrixAt(i * 4 + k, this.tmp.multiplyMatrices(this.m, this.q));
        }
    }
  }
  end(night) {
    for (const p of this.parts) {
      p.im.count = p.wheel ? this.n * 4 : this.n;
      p.im.instanceMatrix.needsUpdate = true;
      if (p.im.instanceColor) p.im.instanceColor.needsUpdate = true;
    }
    this.lamps.head.material.emissiveIntensity = lerp(0.6, 4, night);
    this.lamps.tail.material.emissiveIntensity = lerp(0.2, 1.8, night);
  }
}
