// Еда: что продаётся, почём, и как она выглядит в руке, на полке и на столе. Всё — настоящая объёмная геометрия.
import * as THREE from 'three';
import { Batch } from './batch.js';
import { TAU } from './util.js';

/** shop — где продаётся, acc — «хочу …», temp — горячее ли оно по природе. */
export const PRODUCTS = {
  pelmeni: { name: 'Пельмени', acc: 'пельмени', shop: 'market', price: 90, color: '#3f7fd0' },
  kolbasa: { name: 'Колбаса', acc: 'колбасу', shop: 'market', price: 120, color: '#b8383a' },
  lapsha: { name: 'Лапша', acc: 'лапшу', shop: 'market', price: 40, color: '#f0a020' },
  kefir: { name: 'Кефир', acc: 'кефир', shop: 'market', price: 60, color: '#48a868' },
  tushenka: { name: 'Тушёнка', acc: 'тушёнку', shop: 'market', price: 110, color: '#8a5a30' },
  yabloki: { name: 'Яблоки', acc: 'яблоки', shop: 'market', price: 70, color: '#c8302a' },
  baton: { name: 'Батон', acc: 'батон', shop: 'bakery', price: 45, color: '#d89a4a' },
  pirozhok: { name: 'Пирожок', acc: 'пирожок', shop: 'bakery', price: 50, color: '#c87a30' },
  vatrushka: { name: 'Ватрушка', acc: 'ватрушку', shop: 'bakery', price: 55, color: '#e8c070' },
  tort: { name: 'Торт', acc: 'торт', shop: 'bakery', price: 160, color: '#e890a8' },
  picca: { name: 'Пицца', acc: 'пиццу', shop: 'bakery', price: 130, color: '#e06030' },
  shaurma: { name: 'Шаурма', acc: 'шаурму', shop: 'grill', price: 140, color: '#d8a050' },
  shashlik: { name: 'Шашлык', acc: 'шашлык', shop: 'grill', price: 170, color: '#8a3a1a' },
  hotdog: { name: 'Хот-дог', acc: 'хот-дог', shop: 'grill', price: 80, color: '#e07a30' },
  borsch: { name: 'Борщ', acc: 'борщ', shop: 'grill', price: 95, color: '#a8201a' },
  chai: { name: 'Чай', acc: 'чай', shop: 'grill', price: 30, color: '#b86a20' },
};
export const SHOP_INFO = {
  market: { name: 'Продукты 24', sign: ['ПРОДУКТЫ 24', '#1c7a3c', '#ffffff'], map: '#37c26a', icon: 'П' },
  bakery: { name: 'Пекарня «Хлеб»', sign: ['ПЕКАРНЯ ХЛЕБ', '#7a4a1e', '#fff0cf'], map: '#e8b050', icon: 'Х' },
  grill: {
    name: 'Шаурма у Ашота',
    sign: ['ШАУРМА У АШОТА', '#c8501c', '#fff6d8'],
    map: '#ff7a4a',
    icon: 'Ш',
  },
};
export const byShop = (s) => Object.keys(PRODUCTS).filter((k) => PRODUCTS[k].shop === s);

// ───────── материалы ─────────
const cache = {};
function label(id) {
  const p = PRODUCTS[id],
    c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d'),
    gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.42, p.color);
  gr.addColorStop(1, p.color);
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 256);
  for (const x of [0, 256]) {
    g.save();
    g.translate(x + 128, 0);
    g.fillStyle = '#fff3';
    g.beginPath();
    g.arc(0, 250, 120, 0, TAU);
    g.fill();
    g.fillStyle = '#fff';
    g.strokeStyle = '#1a0d07';
    g.lineJoin = 'round';
    g.textAlign = 'center';
    let f = 62;
    do g.font = `${f--}px Russo, "Arial Black", sans-serif`;
    while (g.measureText(p.name).width > 226);
    g.lineWidth = 12;
    g.strokeText(p.name, 0, 112);
    g.fillText(p.name, 0, 112);
    g.font = '24px Rub, Arial, sans-serif';
    g.fillStyle = '#fff';
    g.fillText(
      {
        pelmeni: 'сибирские, 800 г',
        kolbasa: 'варёная',
        lapsha: 'с курицей, острая',
        kefir: '2,5 %',
        tushenka: 'говядина, высший сорт',
      }[id] || 'свежее',
      0,
      150,
    );
    g.fillStyle = '#ffd83a';
    g.beginPath();
    g.arc(78, 206, 30, 0, TAU);
    g.fill();
    g.fillStyle = '#b01a12';
    g.font = '19px Russo, Arial, sans-serif';
    g.fillText('ХИТ', 78, 213);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Материалы еды: общие для полок, рук и столов. */
export function foodMats() {
  if (cache.m) return cache.m;
  const P = (o) => ({ material: new THREE.MeshPhysicalMaterial({ vertexColors: true, ...o }) }),
    m = {
      crust: P({ roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
      soft: P({ roughness: 0.85 }),
      wet: P({ roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
      foil: P({ roughness: 0.3, metalness: 0.9 }),
      china: P({ roughness: 0.18, clearcoat: 1, side: THREE.DoubleSide }),
    };
  for (const id of ['pelmeni', 'lapsha', 'kefir', 'tushenka', 'kolbasa'])
    m['l_' + id] = {
      material: new THREE.MeshPhysicalMaterial({
        map: label(id),
        vertexColors: true,
        roughness: 0.42,
        clearcoat: 0.4,
      }),
    };
  return (cache.m = m);
}

// ───────── формы: [материал, геометрия, x, y, z, {rx,ry,rz,s,color}] ─────────
const S = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b),
  Cy = (a, b, h, n = 18, o = false) => new THREE.CylinderGeometry(a, b, h, n, 1, o),
  lathe = (p, n = 20) =>
    new THREE.LatheGeometry(
      p.map((q) => new THREE.Vector2(...q)),
      n,
    );
/** Буханка: капсула с надрезами и поджаристым верхом. */
function loaf(l, r) {
  const g = new THREE.CapsuleGeometry(r, l, 8, 18).rotateZ(Math.PI / 2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      cut = Math.max(0, Math.cos((x / (l + r)) * 17)) ** 8 * (p.getY(i) > 0 ? 1 : 0);
    p.setY(i, p.getY(i) * (p.getY(i) < 0 ? 0.55 : 0.95) - cut * r * 0.13);
  }
  g.computeVertexNormals();
  return g;
}
function bag(w, h, d) {
  // подушка-пакет
  const g = new THREE.BoxGeometry(w, h, d, 8, 8, 4),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) / w) * 2,
      v = (p.getY(i) / h) * 2,
      k = (1 - u ** 4) * (1 - v ** 6);
    p.setZ(i, p.getZ(i) * (0.12 + 0.88 * k) * (1 + 0.05 * Math.sin(u * 9 + v * 7)));
  }
  g.computeVertexNormals();
  return g;
}
const SHAPES = {
  pelmeni: () => [['l_pelmeni', bag(0.24, 0.27, 0.09), 0, 0.135, 0]],
  kolbasa: () => [
    ['l_kolbasa', new THREE.CapsuleGeometry(0.042, 0.2, 6, 18), 0, 0.142, 0],
    ['foil', Cy(0.012, 0.018, 0.03, 10), 0, 0.295, 0, { color: '#c8ccd0' }],
    ['foil', Cy(0.018, 0.012, 0.03, 10), 0, -0.005, 0, { color: '#c8ccd0' }],
  ],
  lapsha: () => [
    ['l_lapsha', Cy(0.066, 0.048, 0.12, 24), 0, 0.06, 0],
    ['foil', Cy(0.069, 0.069, 0.006, 24), 0, 0.122, 0, { color: '#f0e8d8' }],
  ],
  kefir: () => [
    ['l_kefir', new THREE.BoxGeometry(0.085, 0.17, 0.085), 0, 0.085, 0],
    ['soft', Cy(0.001, 0.06, 0.045, 4), 0, 0.192, 0, { ry: Math.PI / 4, color: '#f4f6f2' }],
    ['soft', new THREE.BoxGeometry(0.085, 0.02, 0.008), 0, 0.212, 0, { color: '#48a868' }],
  ],
  tushenka: () => [
    ['l_tushenka', Cy(0.05, 0.05, 0.085, 24, true), 0, 0.047, 0],
    ['foil', Cy(0.052, 0.052, 0.006, 24), 0, 0.09, 0, { color: '#d8dadc' }],
    ['foil', Cy(0.052, 0.052, 0.006, 24), 0, 0.004, 0, { color: '#d8dadc' }],
  ],
  yabloki: () =>
    [
      [-0.05, 0, '#c8302a'],
      [0.05, 0.02, '#d8442a'],
      [0, -0.06, '#b8c83a'],
      [0.005, 0.07, '#c02828'],
    ].flatMap(([x, z, color], i) => [
      [
        'wet',
        lathe([
          [0.001, 0.016],
          [0.02, 0.004],
          [0.036, 0.018],
          [0.043, 0.042],
          [0.037, 0.066],
          [0.018, 0.076],
          [0.001, 0.066],
        ]),
        x,
        i === 3 ? 0.0 : 0,
        z,
        { color },
      ],
      ['soft', Cy(0.002, 0.003, 0.025, 5), x, 0.082, z, { color: '#4a3018', rz: 0.3 }],
    ]),
  baton: () => [['crust', loaf(0.22, 0.055), 0, 0.03, 0, { color: '#d08a3c' }]],
  pirozhok: () => [
    ['crust', loaf(0.07, 0.042), 0, 0.023, 0, { color: '#c8782c' }],
    [
      'crust',
      new THREE.TorusGeometry(0.042, 0.006, 6, 20),
      0,
      0.052,
      0,
      { rx: Math.PI / 2, s: [1.4, 0.3, 1], color: '#a85a1c' },
    ],
  ],
  vatrushka: () => [
    [
      'crust',
      new THREE.TorusGeometry(0.055, 0.024, 10, 26),
      0,
      0.022,
      0,
      { rx: Math.PI / 2, color: '#c8822e' },
    ],
    ['wet', S(0.05), 0, 0.022, 0, { s: [1, 0.35, 1], color: '#fbeec0' }],
  ],
  tort: () => [
    ['china', Cy(0.15, 0.14, 0.01, 30), 0, 0.005, 0, { color: '#f4f0e8' }],
    ['soft', Cy(0.125, 0.125, 0.035, 30), 0, 0.028, 0, { color: '#6a3418' }],
    ['wet', Cy(0.127, 0.127, 0.012, 30), 0, 0.051, 0, { color: '#fff4e4' }],
    ['soft', Cy(0.125, 0.125, 0.035, 30), 0, 0.074, 0, { color: '#6a3418' }],
    ['wet', Cy(0.128, 0.13, 0.016, 30), 0, 0.099, 0, { color: '#f2a0b4' }],
    ...Array.from({ length: 8 }, (_, i) => [
      'wet',
      S(0.017, 10, 8),
      Math.cos((i / 8) * TAU) * 0.1,
      0.12,
      Math.sin((i / 8) * TAU) * 0.1,
      { color: i % 2 ? '#c81a28' : '#fffaf2' },
    ]),
  ],
  picca: () => [
    [
      'crust',
      new THREE.TorusGeometry(0.145, 0.016, 8, 36),
      0,
      0.016,
      0,
      { rx: Math.PI / 2, color: '#c88038' },
    ],
    ['soft', Cy(0.145, 0.145, 0.014, 34), 0, 0.01, 0, { color: '#d89848' }],
    ['wet', Cy(0.136, 0.136, 0.006, 34), 0, 0.019, 0, { color: '#f0b840' }],
    ...Array.from({ length: 9 }, (_, i) => [
      'wet',
      Cy(0.023, 0.023, 0.005, 14),
      Math.cos(i * 2.4) * (0.03 + i * 0.0095),
      0.023,
      Math.sin(i * 2.4) * (0.03 + i * 0.0095),
      { color: '#b02a1c' },
    ]),
    ...Array.from({ length: 7 }, (_, i) => [
      'soft',
      S(0.01, 6, 5),
      Math.cos(i * 1.7 + 1) * 0.09,
      0.024,
      Math.sin(i * 1.7 + 1) * 0.09,
      { s: [1.6, 0.4, 0.8], ry: i, color: '#3a7a28' },
    ]),
  ],
  shaurma: () => [
    ['crust', Cy(0.04, 0.032, 0.17, 18), 0, 0.115, 0, { color: '#e0b878' }],
    ['foil', Cy(0.043, 0.034, 0.1, 18), 0, 0.05, 0, { color: '#e4e8ec' }],
    ...Array.from({ length: 9 }, (_, i) => [
      'wet',
      S(0.014, 8, 6),
      Math.cos(i * 2.4) * 0.024,
      0.2 + (i % 3) * 0.006,
      Math.sin(i * 2.4) * 0.024,
      { color: ['#8a4420', '#5a9a38', '#d83a28'][i % 3] },
    ]),
  ],
  shashlik: () => [
    ['foil', Cy(0.003, 0.003, 0.36, 6), 0, 0.03, 0, { rz: Math.PI / 2, color: '#d8dadc' }],
    ...Array.from({ length: 7 }, (_, i) => [
      'wet',
      new THREE.DodecahedronGeometry(i % 2 ? 0.022 : 0.032, 1),
      -0.12 + i * 0.04,
      0.03,
      0,
      {
        rx: i,
        s: i % 2 ? [0.5, 1.1, 1.1] : 1,
        color: i % 2 ? ['#e8e0d0', '#d83a28', '#e8e0d0'][i >> 1] || '#d83a28' : '#6a2c12',
      },
    ]),
  ],
  hotdog: () => [
    ['crust', loaf(0.12, 0.036), 0, 0.018, -0.018, { color: '#d89a50' }],
    ['crust', loaf(0.12, 0.036), 0, 0.018, 0.022, { color: '#d89a50' }],
    [
      'wet',
      new THREE.CapsuleGeometry(0.018, 0.17, 6, 14),
      0,
      0.046,
      0.002,
      { rz: Math.PI / 2, color: '#b04428' },
    ],
    [
      'wet',
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(
          Array.from(
            { length: 11 },
            (_, i) => new THREE.Vector3(-0.09 + i * 0.018, 0.066, i % 2 ? 0.01 : -0.006),
          ),
        ),
        40,
        0.0035,
        5,
      ),
      0,
      0,
      0,
      { color: '#f2c020' },
    ],
  ],
  borsch: () => [
    [
      'china',
      lathe(
        [
          [0.001, 0.004],
          [0.045, 0.004],
          [0.05, 0.012],
          [0.085, 0.05],
          [0.092, 0.068],
          [0.086, 0.068],
          [0.078, 0.05],
          [0.001, 0.016],
        ],
        28,
      ),
      0,
      0,
      0,
      { color: '#f4f0e6' },
    ],
    ['wet', Cy(0.082, 0.08, 0.004, 28), 0, 0.055, 0, { color: '#8a1410' }],
    ['wet', S(0.02), 0.02, 0.058, 0.01, { s: [1.2, 0.5, 1], color: '#fffaf0' }],
    ...Array.from({ length: 8 }, (_, i) => [
      'soft',
      S(0.006, 6, 5),
      Math.cos(i * 2.1) * 0.055,
      0.058,
      Math.sin(i * 2.1) * 0.055,
      { color: i % 3 ? '#3f8a2c' : '#d8641c' },
    ]),
  ],
  chai: () => [
    [
      'china',
      lathe([
        [0.001, 0.002],
        [0.028, 0.002],
        [0.032, 0.05],
        [0.037, 0.095],
        [0.034, 0.095],
        [0.029, 0.05],
        [0.001, 0.01],
      ]),
      0,
      0,
      0,
      { color: '#d8e8ec' },
    ],
    ['wet', Cy(0.034, 0.033, 0.004, 20), 0, 0.085, 0, { color: '#8a3c0c' }],
    ['foil', new THREE.TorusGeometry(0.024, 0.005, 8, 18), 0.054, 0.05, 0, { color: '#d8b060' }],
    ['foil', Cy(0.035, 0.033, 0.05, 20, true), 0, 0.034, 0, { color: '#d8b060' }],
  ],
};
const shapes = {},
  _m = new THREE.Matrix4(),
  _l = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();
/** Кладёт копию продукта в статичный пакет. */
export function putFood(b, id, x, y, z, ry = 0, s = 1) {
  const A = (shapes[id] = shapes[id] || SHAPES[id]());
  _m.compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), new THREE.Vector3(s, s, s));
  for (const [mat, geo, lx, ly, lz, o = {}] of A) {
    const k = o.s || 1;
    _l.compose(
      new THREE.Vector3(lx, ly, lz),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')),
      Array.isArray(k) ? new THREE.Vector3(...k) : new THREE.Vector3(k, k, k),
    );
    b.geo(mat, geo, _l.premultiply(_m), o.color);
  }
}
const models = {};
/** Отдельный предмет: в руку или на стол. */
export function foodModel(id, s = 1) {
  if (!models[id]) {
    const b = new Batch(foodMats(), 0);
    putFood(b, id, 0, 0, 0);
    models[id] = new THREE.Group();
    b.build(models[id]);
  }
  const g = models[id].clone();
  g.scale.setScalar(s);
  return g;
}
/** Пакет с продуктами, который несёт герой. */
export function bagModel() {
  if (!cache.bag) {
    const g = new THREE.Group(),
      m = new THREE.MeshPhysicalMaterial({
        color: '#f4efe4',
        roughness: 0.5,
        side: THREE.DoubleSide,
        clearcoat: 0.3,
      }),
      geo = new THREE.BoxGeometry(0.26, 0.32, 0.15, 10, 10, 6),
      p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const v = p.getY(i) / 0.32 + 0.5,
        n = Math.sin(p.getX(i) * 60 + v * 9) * 0.006 + Math.sin(p.getZ(i) * 80 - v * 13) * 0.005;
      p.setX(i, p.getX(i) * (1 - v * v * 0.35) + n);
      p.setZ(i, p.getZ(i) * (1.15 - v * 0.6) + n);
    }
    geo.computeVertexNormals();
    const k = new THREE.Mesh(geo, m);
    k.position.y = -0.3;
    g.add(k);
    for (const z of [-0.03, 0.03]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 16, Math.PI), m);
      h.position.set(0, -0.15, z);
      h.scale.y = 1.7;
      g.add(h);
    }
    g.traverse((o) => {
      o.castShadow = true;
    });
    cache.bag = g;
  }
  return cache.bag;
}
