// Живые люди: скелет, процедурная походка, позы, одежда разных цветов, объёмные головы Кира и бомжей-смайлов.
// Модель человека: «Gta-7-charchterobj», автор subrobishwes (Sketchfab), CC BY 4.0; сетка упрощена, скелет добавлен.
import * as THREE from 'three';
import raw from '../assets/hero.bin';
import { clamp, lerp, TAU } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion(),
  E = new THREE.Euler(),
  UP = 1.0922, // масштаб, с которым координаты упакованы в Int16
  SIZE = 0.915; // модель высотой 2 единицы -> 1,83 м
let data = null;

function load() {
  if (data) return data;
  const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
    n = new DataView(buf).getUint32(0, true),
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))),
    o = 4 + n;
  const geos = head.lods.map((l) => {
    const g = new THREE.BufferGeometry(),
      A = (T, [off, len], c, norm) => new THREE.BufferAttribute(new T(buf, o + off, len), c, norm);
    g.setAttribute('position', A(Int16Array, l.pos, 3, true));
    g.setAttribute('normal', A(Int8Array, l.nor, 4, true));
    g.setAttribute('uv', A(Uint16Array, l.uv, 2, true));
    g.setAttribute('skinIndex', A(Uint8Array, l.bi, 4, false));
    g.setAttribute('skinWeight', A(Uint8Array, l.bw, 4, true));
    g.setIndex(A(l.n > 65535 ? Uint32Array : Uint16Array, l.idx, 1, false));
    g.boundingSphere = new THREE.Sphere(V(0, 0, 0), 3);
    return g;
  });
  const bones = head.bones.map(([name, parent, x, y, z]) => ({ name, parent, p: V(x, y, z) })),
    id = Object.fromEntries(bones.map((b, i) => [b.name, i])),
    dir = (a, b) => bones[id[b]].p.clone().sub(bones[id[a]].p);
  const L = {};
  for (const s of ['L', 'R']) {
    L['thigh' + s] = dir('thigh' + s, 'shin' + s);
    L['shin' + s] = dir('shin' + s, 'foot' + s);
    L['arm' + s] = dir('arm' + s, 'fore' + s);
    L['fore' + s] = dir('fore' + s, 'hand' + s);
  }
  const len = {};
  for (const k in L) {
    len[k] = L[k].length();
    L[k].normalize();
  }
  return (data = { geos, bones, id, rest: L, len });
}

// ───────── одежда ─────────
const AVG = { 1: 150, 2: 52, 3: 40, 4: 205, 5: 72, 6: 70 };
/** Где на текстуре кисти рук: перчатки не должны красться вместе с курткой. */
let hands = null;
function handMask(size) {
  if (hands) return hands;
  const D = load(),
    g = D.geos[1],
    c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d', { willReadFrequently: true }),
    { uv, skinIndex: bi, skinWeight: bw } = g.attributes,
    ix = g.index,
    isHand = (i) => {
      let w = 0;
      for (let k = 0; k < 4; k++)
        if (bi.array[i * 4 + k] === D.id.handL || bi.array[i * 4 + k] === D.id.handR)
          w += bw.array[i * 4 + k];
      return w > 110;
    };
  x.fillStyle = x.strokeStyle = '#f00';
  x.lineWidth = 3;
  for (let i = 0; i < ix.count; i += 3) {
    const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)];
    if (!t.some(isHand)) continue;
    x.beginPath();
    t.forEach((v) => x.lineTo(uv.getX(v) * size, uv.getY(v) * size));
    x.closePath();
    x.fill();
    x.stroke();
  }
  return (hands = x.getImageData(0, 0, size, size).data);
}
/** Перекрашивает текстуру по карте частей: { hair, coat, trim, shirt, jeans, shoes, skin, dirt }. */
export function outfit(base, mask, c, size = 1024) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(base, 0, 0, size, size);
  const im = g.getImageData(0, 0, size, size),
    d = im.data,
    mc = document.createElement('canvas');
  mc.width = mc.height = size;
  const mg = mc.getContext('2d', { willReadFrequently: true });
  mg.imageSmoothingEnabled = false;
  mg.drawImage(mask, 0, 0, size, size);
  const m = mg.getImageData(0, 0, size, size).data,
    P = (h) => h && [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)],
    T = { 1: P(c.skin), 2: P(c.hair), 3: P(c.coat), 4: P(c.shirt), 5: P(c.jeans), 6: P(c.shoes) },
    trim = P(c.trim),
    glove = P(c.glove || '#3c2f26'),
    hm = handMask(512),
    hs = 512 / size;
  for (let i = 0; i < d.length; i += 4) {
    const k = Math.round(m[i] / 40);
    let t = T[k];
    const r = d[i],
      gg = d[i + 1],
      b = d[i + 2],
      l = (r + gg + b) / 3;
    if (k === 3 || k === 6) {
      if (r > gg * 2 && r > 60) t = trim;
      else if (k === 6 && l > 130) t = null;
    }
    if (k === 3 && hm[((((i / 4 / size) | 0) * hs) | 0) * 2048 + ((((i / 4) % size) * hs) | 0) * 4] > 99)
      t = glove;
    if (t) {
      const q = k === 1 ? l / AVG[1] : Math.min(1.9, 0.42 + (0.58 * l) / AVG[k]),
        w = k === 1 ? 0.75 : 1;
      d[i] = lerp(r, Math.min(255, t[0] * q), w);
      d[i + 1] = lerp(gg, Math.min(255, t[1] * q), w);
      d[i + 2] = lerp(b, Math.min(255, t[2] * q), w);
    }
    if (c.dirt) {
      const x = (i / 4) % size,
        y = (i / 4 / size) | 0,
        n = Math.sin(x * 0.05 + Math.sin(y * 0.07) * 3) * Math.sin(y * 0.041 + Math.sin(x * 0.03) * 4);
      const a = clamp(n * 0.9 - 0.1) * c.dirt;
      d[i] = lerp(d[i], 52, a);
      d[i + 1] = lerp(d[i + 1], 42, a);
      d[i + 2] = lerp(d[i + 2], 30, a);
    }
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false;
  t.anisotropy = 8;
  return t;
}
export const CLOTHES = [
  { coat: '#4a5a3a', trim: '#2c3524', jeans: '#3b3d42', hair: '#6a4526', shirt: '#d8d2c0', shoes: '#4a3626' },
  { coat: '#7a2f2a', trim: '#e0d8c8', jeans: '#2c3a58', hair: '#1c1714', shirt: '#2a2a2e', shoes: '#e2e0da' },
  { coat: '#33507a', trim: '#f0f0f0', jeans: '#6a6250', hair: '#b08a52', shirt: '#f0eee8', shoes: '#26282c' },
  { coat: '#8a7a5e', trim: '#54462e', jeans: '#26282e', hair: '#3a281c', shirt: '#8a2a2a', shoes: '#5a3a22' },
  { coat: '#5d6468', trim: '#f0a020', jeans: '#31435e', hair: '#8c8780', shirt: '#1e2022', shoes: '#33363a' },
  { coat: '#b5542a', trim: '#2a2a2e', jeans: '#3a4660', hair: '#241a14', shirt: '#eee9dc', shoes: '#8a8a88' },
  { coat: '#2c6a62', trim: '#e8e4d8', jeans: '#50402e', hair: '#5a2f1a', shirt: '#c8b890', shoes: '#1c1c1e' },
];
const RAGS = [
  {
    coat: '#6b5a3c',
    trim: '#4a3a24',
    jeans: '#4a463c',
    shirt: '#8a8066',
    shoes: '#3a2c20',
    skin: '#f0a824',
    dirt: 0.75,
  },
  {
    coat: '#47503c',
    trim: '#6a5a3a',
    jeans: '#3a3630',
    shirt: '#7a7464',
    shoes: '#2c241c',
    skin: '#f0a824',
    dirt: 0.8,
  },
  {
    coat: '#54474a',
    trim: '#8a6a4a',
    jeans: '#4e5058',
    shirt: '#9a8a6a',
    shoes: '#40342a',
    skin: '#f0a824',
    dirt: 0.75,
  },
];
const CHEF = {
  glove: '#f2f4f6',
  coat: '#9aa0a2',
  trim: '#58b59a',
  jeans: '#5fbfa2',
  shirt: '#26272a',
  shoes: '#a8352c',
  skin: '#b8742e',
};
const CLERK = [
  { coat: '#1f7a42', trim: '#ffffff', jeans: '#25272c', hair: '#3a281c', shirt: '#f2f2ee', shoes: '#222326' },
  { coat: '#e8dcc4', trim: '#b5542a', jeans: '#3a2c22', hair: '#8a6a40', shirt: '#ffffff', shoes: '#4a3626' },
  { coat: '#c0392b', trim: '#f2c14e', jeans: '#222326', hair: '#151416', shirt: '#26272a', shoes: '#222326' },
];

export class Wardrobe {
  constructor(tex, maskImg, faces) {
    this.tex = tex;
    tex.flipY = false;
    tex.needsUpdate = true;
    this.mask = maskImg;
    this.faces = faces;
    this.cache = new Map();
    this.hero = this.mat(tex);
  }
  mat(map) {
    const m = new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.78,
      sheen: 0.25,
      sheenRoughness: 0.6,
      sheenColor: '#8a8fa0',
    });
    // ткань вблизи: нормаль чуть мнётся по яркости текстуры
    m.bumpMap = map;
    m.bumpScale = 1.4;
    return m;
  }
  get(kind, i = 0) {
    const k = kind + i;
    if (!this.cache.has(k)) {
      const c = {
        npc: CLOTHES[i % CLOTHES.length],
        bum: RAGS[i % RAGS.length],
        chef: CHEF,
        clerk: CLERK[i % 3],
      }[kind];
      this.cache.set(k, this.mat(outfit(this.tex.image, this.mask, c, kind === 'npc' ? 512 : 1024)));
    }
    return this.cache.get(k);
  }
}

// ───────── объёмные головы ─────────
const std = (color, roughness = 0.6, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0, s) => {
  const k = new THREE.Mesh(g, m);
  k.position.set(x, y, z);
  if (s) k.scale.set(...(Array.isArray(s) ? s : [s, s, s]));
  k.castShadow = k.receiveShadow = true;
  return k;
};
const ball = new THREE.SphereGeometry(1, 28, 20);
let faceTex = null;
/** Лицо бомжа с картинки, натянутое на шар; кепка — отдельная объёмная. */
export function smileyHead(img, red) {
  if (!faceTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d'),
      gr = g.createRadialGradient(200, 170, 30, 256, 256, 300);
    gr.addColorStop(0, '#ffd84a');
    gr.addColorStop(0.6, '#fbb82a');
    gr.addColorStop(1, '#f0951a');
    g.fillStyle = gr;
    g.fillRect(0, 0, 512, 512);
    g.save();
    g.beginPath();
    g.ellipse(256, 276, 222, 214, 0, 0, TAU);
    g.clip();
    const s = 512 / 280;
    g.drawImage(img, 256 - 313 * s, 256 - 240 * s, 500 * s, 500 * s);
    g.restore();
    faceTex = new THREE.CanvasTexture(c);
    faceTex.colorSpace = THREE.SRGBColorSpace;
    faceTex.anisotropy = 8;
    const f = new THREE.SphereGeometry(1, 40, 28, 0, Math.PI, 0, Math.PI),
      p = f.attributes.position,
      u = f.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 + p.getX(i) * 0.496, 0.5 + p.getY(i) * 0.496);
    smileyHead.front = f;
    smileyHead.back = new THREE.SphereGeometry(1, 40, 28, Math.PI, Math.PI, 0, Math.PI);
    smileyHead.m = new THREE.MeshPhysicalMaterial({
      map: faceTex,
      roughness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
    });
    smileyHead.b = new THREE.MeshPhysicalMaterial({
      color: '#ee9c1e',
      roughness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
    });
    smileyHead.brown = std('#4b3a28', 0.95);
    smileyHead.dark = std('#35281a', 0.95);
    smileyHead.red = std('#d41f1f', 0.7);
  }
  const G = new THREE.Group(),
    r = 0.2;
  G.add(mesh(smileyHead.front, smileyHead.m, 0, 0, 0, r), mesh(smileyHead.back, smileyHead.b, 0, 0, 0, r));
  const cap = new THREE.Group();
  if (red) {
    cap.add(
      mesh(
        new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI / 2),
        smileyHead.red,
        0,
        0,
        0,
        [0.205, 0.19, 0.21],
      ),
    );
    const brim = new THREE.CylinderGeometry(1, 1, 0.014, 28, 1, false, -Math.PI / 2, Math.PI);
    cap.add(mesh(brim, smileyHead.red, 0, 0.008, 0.11, [0.165, 1, 0.23]));
    cap.add(mesh(ball, smileyHead.red, 0, 0.188, 0, 0.016));
    cap.position.set(0.02, 0.075, 0.0);
    cap.rotation.set(0.1, 0.35, -0.16);
  } else {
    cap.add(mesh(ball, smileyHead.brown, 0, 0.035, -0.02, [0.235, 0.085, 0.235]));
    cap.add(mesh(new THREE.CylinderGeometry(0.195, 0.2, 0.06, 28), smileyHead.dark, 0, -0.01, 0));
    const brim = new THREE.CylinderGeometry(1, 1, 0.016, 24, 1, false, -Math.PI / 2, Math.PI);
    cap.add(mesh(brim, smileyHead.dark, 0, -0.005, 0.12, [0.15, 1, 0.17]));
    cap.add(mesh(new THREE.BoxGeometry(0.075, 0.01, 0.07), smileyHead.dark, 0.1, 0.108, 0.05));
    cap.position.set(0, 0.125, 0);
    cap.rotation.set(0.05, 0, -0.13);
  }
  G.add(cap);
  return G;
}
/** Кир: вытянутая морда, чёрный нос, прищур и поварской колпак. */
export function kirHead() {
  const G = new THREE.Group(),
    fur = new THREE.MeshPhysicalMaterial({
      color: '#b06c26',
      roughness: 0.8,
      sheen: 1,
      sheenColor: '#e8a860',
      sheenRoughness: 0.5,
    }),
    black = new THREE.MeshPhysicalMaterial({ color: '#0c0c0d', roughness: 0.28, clearcoat: 0.6 }),
    white = std('#fdfdfb', 0.35),
    cloth = new THREE.MeshPhysicalMaterial({ color: '#f6f8fb', roughness: 0.85, sheen: 0.5 }),
    dark = std('#2a1708', 0.7);
  // голова одним телом вращения вдоль морды
  const pr = [
    [0.001, -0.15],
    [0.08, -0.145],
    [0.135, -0.1],
    [0.155, -0.03],
    [0.152, 0.05],
    [0.135, 0.12],
    [0.112, 0.2],
    [0.1, 0.27],
    [0.092, 0.32],
    [0.06, 0.34],
    [0.001, 0.345],
  ].map((p) => new THREE.Vector2(...p));
  const head = mesh(
    new THREE.LatheGeometry(new THREE.SplineCurve(pr).getPoints(40), 32).rotateX(Math.PI / 2),
    fur,
    0,
    0,
    0,
    [1, 1.12, 1],
  );
  head.rotation.x = 0.06;
  G.add(head);
  G.add(mesh(ball, black, 0, 0.005, 0.315, [0.088, 0.092, 0.07]));
  for (const s of [-1, 1]) {
    G.add(mesh(ball, white, s * 0.075, 0.088, 0.128, [0.028, 0.026, 0.02]));
    G.add(mesh(ball, black, s * 0.079, 0.084, 0.142, [0.013, 0.016, 0.011]));
    const lid = mesh(ball, fur, s * 0.076, 0.102, 0.127, [0.032, 0.017, 0.026]);
    lid.rotation.x = 0.25;
    G.add(lid);
    const br = mesh(new THREE.CapsuleGeometry(0.0065, 0.05, 4, 8), dark, s * 0.08, 0.132, 0.12);
    br.rotation.set(0.2, 0, Math.PI / 2 + s * 0.25);
    G.add(br);
    const ear = mesh(ball, fur, s * 0.15, 0.04, -0.06, [0.022, 0.07, 0.045]);
    ear.rotation.z = s * 0.35;
    G.add(ear);
  }
  const smile = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        V(-0.085, -0.052, 0.2),
        V(-0.05, -0.084, 0.27),
        V(0, -0.093, 0.295),
        V(0.05, -0.084, 0.27),
        V(0.098, -0.038, 0.18),
      ]),
      20,
      0.005,
      6,
    ),
    dark,
  );
  G.add(smile);
  const hat = new THREE.Group();
  hat.add(mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.12, 32), cloth, 0, 0.05, 0));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    hat.add(mesh(ball, cloth, Math.cos(a) * 0.1, 0.165, Math.sin(a) * 0.1, [0.085, 0.078, 0.085]));
  }
  hat.add(mesh(ball, cloth, 0, 0.2, 0, [0.12, 0.085, 0.12]));
  hat.position.set(0, 0.135, -0.02);
  hat.rotation.x = -0.12;
  G.add(hat);
  return G;
}
/** Шапки, кепки, очки, бороды для прохожих: чтобы не были близнецами. */
function extras(i) {
  const G = new THREE.Group(),
    cols = ['#2c3a52', '#7a2a2a', '#3a3a3c', '#c8923a', '#2f5a44'];
  const m = std(cols[i % 5], 0.92);
  switch (i % 6) {
    case 0: {
      G.add(
        mesh(
          new THREE.SphereGeometry(1, 24, 12, 0, TAU, 0, 1.75),
          m,
          0,
          0.035,
          -0.012,
          [0.112, 0.112, 0.126],
        ),
      );
      const r = mesh(new THREE.TorusGeometry(0.107, 0.016, 8, 28), m, 0, 0.03, -0.012, [1, 1.13, 1.2]);
      r.rotation.x = Math.PI / 2;
      G.add(r);
      break;
    }
    case 1: {
      G.add(
        mesh(
          new THREE.SphereGeometry(1, 24, 12, 0, TAU, 0, Math.PI / 2),
          m,
          0,
          0.045,
          -0.012,
          [0.113, 0.1, 0.127],
        ),
      );
      G.add(
        mesh(
          new THREE.CylinderGeometry(1, 1, 0.01, 24, 1, false, -Math.PI / 2, Math.PI),
          m,
          0,
          0.05,
          0.08,
          [0.085, 1, 0.12],
        ),
      );
      break;
    }
    case 2: {
      const g = new THREE.MeshPhysicalMaterial({ color: '#0a0a0c', roughness: 0.08, clearcoat: 1 });
      for (const s of [-1, 1]) G.add(mesh(ball, g, s * 0.034, 0.018, 0.098, [0.03, 0.021, 0.012]));
      G.add(mesh(new THREE.BoxGeometry(0.2, 0.006, 0.006), g, 0, 0.026, 0.094));
      break;
    }
    case 3:
      G.add(mesh(ball, std('#3a2a1c', 1), 0, -0.073, 0.056, [0.066, 0.052, 0.05]));
      break;
    case 4: {
      G.add(
        mesh(
          new THREE.SphereGeometry(1, 24, 12, 0, TAU, 0, 1.7),
          std('#4a3826', 1),
          0,
          0.04,
          -0.012,
          [0.125, 0.1, 0.136],
        ),
      );
      for (const s of [-1, 1])
        G.add(mesh(ball, std('#5a4630', 1), s * 0.11, -0.005, -0.015, [0.026, 0.07, 0.05]));
      G.add(mesh(ball, std('#5a4630', 1), 0, 0.085, 0.09, [0.085, 0.04, 0.03]));
      break;
    }
    default:
  }
  return G;
}

// ───────── тело ─────────
const _w = Array.from({ length: 17 }, Q),
  _a = Q(),
  _b = V(0, 0, 0),
  _c = V(0, 0, 0);
export class Body {
  /** kind: hero | npc | bum | chef | clerk; lod 0 — подробно, 1 — для толпы. */
  constructor(ward, kind, i = 0, lod = 1) {
    const D = load();
    this.D = D;
    this.kind = kind;
    this.g = new THREE.Group();
    const bones = D.bones.map((b, k) => {
      const o = new THREE.Bone();
      o.position.copy(b.p);
      if (b.parent >= 0) o.position.sub(D.bones[b.parent].p);
      o.position.divideScalar(UP);
      o.name = b.name;
      void k;
      return o;
    });
    D.bones.forEach((b, k) => b.parent >= 0 && bones[b.parent].add(bones[k]));
    this.m = new THREE.SkinnedMesh(D.geos[lod], kind === 'hero' ? ward.hero : ward.get(kind, i));
    this.m.add(bones[0]);
    this.m.updateMatrixWorld(true);
    this.m.bind(new THREE.Skeleton(bones));
    this.m.castShadow = this.m.receiveShadow = true;
    this.m.frustumCulled = false;
    this.k = SIZE * (kind === 'npc' ? 0.95 + ((i * 37) % 10) * 0.009 : kind === 'bum' ? 0.93 : 1);
    this.m.scale.setScalar(this.k * UP);
    this.m.position.y = this.k;
    this.g.add(this.m);
    this.b = Object.fromEntries(D.bones.map((b, k) => [b.name, bones[k]]));
    this.hipY = bones[0].position.y;
    const top = (o, y, z, s) => {
      o.position.set(0, y / UP, z / UP);
      o.scale.setScalar(s / UP / SIZE);
      return o;
    };
    if (kind === 'bum' || kind === 'chef') {
      // своя голова схлопывается внутрь воротника, вместо неё — герой с картинки
      this.b.head.scale.setScalar(0.02);
      const h = kind === 'chef' ? kirHead() : smileyHead(ward.faces[0], i % 3 === 2);
      this.top = top(h, kind === 'chef' ? 0.17 : 0.2, 0.05, kind === 'chef' ? 1.12 : 1);
      this.b.neck.add(this.top);
    } else if (kind === 'npc') {
      const x = extras(i);
      this.b.head.add(top(x, 0.075, 0.015, 1));
    }
    this.ph = (i * 1.7) % TAU;
    this.t = i * 2.3;
    this.first = true;
  }
  set visible(v) {
    this.g.visible = v;
  }
  /** Кладёт предмет в правую руку (или убирает). */
  hold(o) {
    if (this.item) this.b.handR.remove(this.item);
    this.item = o;
    if (o) {
      o.position.set(-0.03 / UP, -0.09 / UP, 0.02);
      o.scale.setScalar(1 / UP / SIZE);
      this.b.handR.add(o);
    }
  }
  /**
   * s: { sp — скорость, ph — фаза шага, air, fall 0..1, pose: walk|sit|eat|drive|cook|cheer|counter|hungry, carry, steer, look }
   */
  update(dt, s) {
    const D = this.D,
      R = D.rest,
      id = D.id,
      sp = s.sp || 0,
      pose = s.pose || 'walk';
    this.t += dt;
    const t = this.t,
      ph = s.ph !== undefined ? s.ph : this.ph,
      walk = clamp(sp / 1.2),
      run = clamp((sp - 2.6) / 2.6),
      A = walk * lerp(0.4, 0.78, run),
      sn = Math.sin(ph),
      cs = Math.cos(ph),
      breath = Math.sin(t * 1.9);
    // бёдра и корпус: [наклон вперёд, поворот, крен]
    let hip = [run * 0.16 + walk * 0.02, sn * 0.1 * walk, cs * 0.035 * walk],
      spine = [run * 0.1 + breath * 0.008, -sn * 0.1 * walk, -cs * 0.03 * walk],
      chest = [breath * 0.012, -sn * 0.12 * walk, 0],
      head = [-run * 0.14, sn * 0.1 * walk + (walk < 0.1 ? Math.sin(t * 0.43) * 0.22 : 0), 0];
    const legs = {},
      arms = {};
    for (const [k, q] of [
      ['L', 1],
      ['R', -1],
    ]) {
      const a = sn * q,
        c = cs * q,
        swing = Math.max(0, Math.cos(ph - 0.35) * q);
      let th = a * A + run * 0.22 + 0.02,
        kn = 0.06 + walk * 0.1 + run * 0.16 + swing ** 1.4 * walk * lerp(0.95, 1.65, run),
        foot =
          walk *
          (Math.max(0, -a) ** 3 * lerp(0.65, 0.9, run) * (c < 0.3 ? 1 : 0.3) - Math.max(0, a) ** 3 * 0.28),
        out = 0.07 * (1 - walk * 0.7);
      // рука: [мах вперёд, отведение вбок, сгиб локтя, локоть внутрь]
      let ar = [
        -a * A * lerp(0.75, 1.0, run) + 0.02,
        0.16 + run * 0.06,
        0.22 + walk * 0.12 + run * 1.25 + Math.max(0, -a) * 0.22 * walk,
        0.12 + run * 0.35,
      ];
      if (walk < 0.1) ar = [breath * 0.012 + 0.03, 0.19, 0.2, 0.1];
      if (s.carry && pose === 'walk' && k === 'R') ar = [0.04 + a * 0.12 * walk, 0.2, 0.12, 0.02];
      if (s.air) {
        th = q > 0 ? 0.75 : -0.1;
        kn = q > 0 ? 1.15 : 0.75;
        foot = 0.5;
        ar = [q > 0 ? -0.5 : 0.7, 0.75, 0.6, 0];
      }
      if (pose === 'sit' || pose === 'eat' || pose === 'hungry') {
        th = 1.5;
        kn = 1.5;
        foot = 0;
        out = 0.16;
        ar = [0.62, 0.12, 1.05, 0.5];
        if (pose === 'eat' && q < 0) {
          const e = 0.5 + 0.5 * Math.sin(t * 4.2);
          ar = [0.75 + e * 0.2, 0.2, 1.25 + e * 0.95, 0.45];
        }
        if (pose === 'hungry' && q < 0) ar = [2.55, 0.25 + Math.sin(t * 8) * 0.22, 0.35, 0.1];
      } else if (pose === 'drive') {
        th = 1.32;
        kn = 1.0 + (q < 0 ? 0.12 : 0);
        foot = -0.2;
        out = 0.12;
        const st = (s.steer || 0) * q;
        ar = [0.88 - st * 0.28, 0.1, 0.72 + st * 0.25, 0.35];
      } else if (pose === 'cook') {
        const w = Math.sin(t * 3 + (q > 0 ? 1 : 0));
        ar = q < 0 ? [0.62 + w * 0.12, 0.16 + Math.cos(t * 3) * 0.1, 1.05, 0.4] : [0.5, 0.16, 1.0, 0.55];
      } else if (pose === 'counter') {
        ar = [0.5 + breath * 0.02, 0.22, 0.75, 0.35];
      } else if (pose === 'reach') {
        if (q < 0) ar = [1.3, 0.02, 0.22, 0.12];
      } else if (pose === 'cheer') {
        const w = Math.sin(t * 12 + q);
        ar = [2.75 + w * 0.2, 0.35, 0.45, 0];
        th = 0.05;
        kn = 0.15 + Math.max(0, Math.sin(t * 12)) * 0.25;
      } else if (pose === 'panic') ar = [2.6 + Math.sin(t * 16 + q * 2) * 0.35, 0.4, 0.5, 0];
      legs[k] = { th, kn, foot, out: out * q };
      arms[k] = ar;
    }
    if (pose === 'drive') {
      hip = [-(s.lean ?? 0.3), 0, 0];
      spine = [0.05, 0, -(s.steer || 0) * 0.05];
      chest = [0.05, 0, 0];
      head = [(s.lean ?? 0.3) * 0.75, -(s.steer || 0) * 0.35, 0];
    } else if (pose === 'sit' || pose === 'eat' || pose === 'hungry') {
      hip = [pose === 'eat' ? 0.1 : 0.02, 0, 0];
      spine = [0.06 + breath * 0.01, 0, 0];
      head =
        pose === 'eat'
          ? [0.16 + Math.sin(t * 4.2) * 0.07, 0, 0]
          : [0, Math.sin(t * 0.7) * 0.25, Math.sin(t * 1.3) * 0.05];
    } else if (pose === 'cook') {
      hip = [0.04, 0, 0];
      spine = [0.12, 0, 0];
      head = [0.12, Math.sin(t * 0.5) * 0.35, 0];
    }
    if (s.look) head[1] += clamp(s.look, -0.9, 0.9);
    // желаемые повороты костей в системе тела
    const W = _w,
      set = (n, parent, r) => {
        E.set(r[0], r[1], r[2], 'YXZ');
        W[id[n]].setFromEuler(E);
        if (parent) W[id[n]].premultiply(W[id[parent]]);
      };
    set('hips', null, hip);
    set('spine', 'hips', spine);
    set('chest', 'spine', chest);
    set('neck', 'chest', [head[0] * 0.4, head[1] * 0.4, head[2] * 0.4]);
    set('head', 'neck', [head[0] * 0.6, head[1] * 0.6, head[2] * 0.6]);
    const seat = pose === 'sit' || pose === 'eat' || pose === 'hungry' || pose === 'drive';
    let low = 9;
    for (const k of ['L', 'R']) {
      const l = legs[k],
        q = k === 'L' ? 1 : -1;
      // ноги держим по ходу, таз их почти не крутит
      _b.set(Math.sin(l.out) + q * 0.02, -Math.cos(l.th), Math.sin(l.th)).normalize();
      W[id['thigh' + k]].setFromUnitVectors(R['thigh' + k], _b);
      _c.set(q * 0.02, -Math.cos(l.th - l.kn), Math.sin(l.th - l.kn)).normalize();
      W[id['shin' + k]].setFromUnitVectors(R['shin' + k], _c);
      low = Math.min(low, _b.y * D.len['thigh' + k] + _c.y * D.len['shin' + k]);
      E.set(l.foot, q * (k === 'L' ? -0.12 : 0.1), 0, 'YXZ');
      W[id['foot' + k]].setFromEuler(E);
      const [f, o, el, inn] = arms[k];
      _b.set(q * Math.sin(o), -Math.cos(f) * Math.cos(o), Math.sin(f) * Math.cos(o));
      _a.setFromUnitVectors(R['arm' + k], _b);
      W[id['arm' + k]].multiplyQuaternions(W[id.chest], _a);
      _c.set(q * Math.sin(o - inn), -Math.cos(f + el), Math.sin(f + el)).normalize();
      _a.setFromUnitVectors(R['fore' + k], _c);
      W[id['fore' + k]].multiplyQuaternions(W[id.chest], _a);
      W[id['hand' + k]].copy(W[id['fore' + k]]);
    }
    const a = this.first ? 1 : 1 - Math.exp(-(sp > 3 ? 30 : 16) * dt);
    D.bones.forEach((b, i) => {
      if (b.parent >= 0) _a.copy(W[b.parent]).invert().multiply(W[i]);
      else _a.copy(W[i]);
      this.b[b.name].quaternion.slerp(_a, a);
    });
    if (this.item) this.item.quaternion.copy(W[id.handR]).invert(); // пакет всегда висит вниз
    // таз опускается ровно настолько, чтобы нижняя стопа стояла на земле
    const want = seat
      ? 0
      : -0.85 - low + (s.air ? 0.04 : 0) + run * Math.max(0, Math.cos(2 * ph + 0.6)) * 0.07;
    this.dy = this.first ? want : lerp(this.dy, want, a);
    this.b.hips.position.y = this.hipY + this.dy / UP;
    this.first = false;
    const f = s.fall || 0;
    this.m.rotation.x = -f * 1.5;
    this.m.position.y = this.k * (1 - f * 0.86);
    this.m.position.z = f * 0.4;
    if (this.top) this.top.rotation.z = pose === 'hungry' ? Math.sin(t * 5) * 0.09 : 0;
  }
  /** Высота таза над полом у сидящего: чтобы посадить на стул или сиденье. */
  static seatY = 0.99 * SIZE;
}
/** Шаг фазы походки: ноги не проскальзывают на любой скорости. */
export const stride = (sp) => TAU / (0.78 + 0.45 * sp);
