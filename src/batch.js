// Сборщик статичной геометрии: всё склеивается по материалам и кварталам, чтобы видеокарта рисовала город парой сотен вызовов.
import * as THREE from 'three';

const CHUNK = 126;
const WHITE = [1, 1, 1];
const _v = new THREE.Vector3(),
  _n = new THREE.Vector3(),
  _nm = new THREE.Matrix3(),
  _c = new THREE.Color();
const rgb = (c) => (c === undefined ? WHITE : Array.isArray(c) ? c : (_c.set(c), [_c.r, _c.g, _c.b]));

export class Batch {
  constructor(materials, chunk = CHUNK) {
    this.mats = materials;
    this.bins = new Map();
    this.chunk = chunk;
  }

  bin(mat, x, z) {
    const k = `${mat}|${this.chunk ? Math.floor(x / this.chunk + 0.5) : 0}|${this.chunk ? Math.floor(z / this.chunk + 0.5) : 0}`;
    let b = this.bins.get(k);
    if (!b) this.bins.set(k, (b = { mat, p: [], n: [], u: [], c: [], i: [] }));
    return b;
  }
  /** Четырёхугольник a,b,c,d (против часовой), uv — массив из 4 пар. */
  quad(mat, a, b, c, d, uv, color, bin) {
    const g = bin || this.bin(mat, a[0], a[2]),
      o = g.p.length / 3,
      q = rgb(color);
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = d[0] - a[0],
      vy = d[1] - a[1],
      vz = d[2] - a[2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    for (const v of [a, b, c, d]) {
      g.p.push(v[0], v[1], v[2]);
      g.n.push(nx, ny, nz);
      g.c.push(q[0], q[1], q[2]);
    }
    for (const t of uv) g.u.push(t[0], t[1]);
    g.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /**
   * Коробка: центр (x,z), низ y, размеры w×h×d, поворот rot.
   * uv в метрах / размер тайла материала; fit — растянуть текстуру на грань целиком.
   */
  box(
    mat,
    x,
    y,
    z,
    w,
    h,
    d,
    { rot = 0, color, uv = [0, 0], fit = false, sides = true, top = true, bottom = false, topMat } = {},
  ) {
    const s = Math.sin(rot),
      c = Math.cos(rot),
      hw = w / 2,
      hd = d / 2,
      [tw, th] = this.mats[mat].tile || [1, 1],
      bin = this.bin(mat, x, z);
    const P = (px, py, pz) => [x + px * c + pz * s, y + py, z - px * s + pz * c];
    const face = (a, b, cc, dd, fw, fh, m = mat) => {
      const [aw, ah] = m === mat ? [tw, th] : this.mats[m].tile || [1, 1];
      const U = fit ? 1 : fw / aw,
        V = fit ? 1 : fh / ah,
        o = fit ? [0, 0] : uv;
      this.quad(
        m,
        a,
        b,
        cc,
        dd,
        [
          [o[0], o[1]],
          [o[0] + U, o[1]],
          [o[0] + U, o[1] + V],
          [o[0], o[1] + V],
        ],
        color,
        m === mat ? bin : null,
      );
    };
    if (sides) {
      face(P(-hw, 0, hd), P(hw, 0, hd), P(hw, h, hd), P(-hw, h, hd), w, h);
      face(P(hw, 0, -hd), P(-hw, 0, -hd), P(-hw, h, -hd), P(hw, h, -hd), w, h);
      face(P(hw, 0, hd), P(hw, 0, -hd), P(hw, h, -hd), P(hw, h, hd), d, h);
      face(P(-hw, 0, -hd), P(-hw, 0, hd), P(-hw, h, hd), P(-hw, h, -hd), d, h);
    }
    if (top) face(P(-hw, h, hd), P(hw, h, hd), P(hw, h, -hd), P(-hw, h, -hd), w, d, topMat || mat);
    if (bottom) face(P(-hw, 0, -hd), P(hw, 0, -hd), P(hw, 0, hd), P(-hw, 0, hd), w, d);
  }
  /** Плоский прямоугольник на земле; uv — в метрах мира либо fit. */
  flat(mat, x, z, w, d, y, { rot = 0, color, fit = false, rep } = {}) {
    const s = Math.sin(rot),
      c = Math.cos(rot),
      [tw, th] = this.mats[mat].tile || [1, 1];
    const P = (px, pz) => [x + px * c + pz * s, y, z - px * s + pz * c];
    const q = [P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2)];
    const uv = fit
      ? [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]
      : rep
        ? [
            [0, 0],
            [rep[0], 0],
            [rep[0], rep[1]],
            [0, rep[1]],
          ]
        : q.map((p) => [p[0] / tw, -p[2] / th]);
    this.quad(mat, ...q, uv, color);
  }
  /** Выпуклый многоугольник (точки [x,z] по часовой при виде сверху), плоский верх. */
  poly(mat, pts, y, color) {
    const [tw, th] = this.mats[mat].tile || [1, 1];
    let cx = 0,
      cz = 0;
    for (const p of pts) {
      cx += p[0] / pts.length;
      cz += p[1] / pts.length;
    }
    const g = this.bin(mat, cx, cz),
      o = g.p.length / 3,
      q = rgb(color);
    for (const p of [[cx, cz], ...pts]) {
      g.p.push(p[0], y, p[1]);
      g.n.push(0, 1, 0);
      g.u.push(p[0] / tw, -p[1] / th);
      g.c.push(...q);
    }
    for (let i = 0; i < pts.length; i++) g.i.push(o, o + 1 + i, o + 1 + ((i + 1) % pts.length));
  }
  /** Полоса между двумя контурами (бордюр) и вертикальная стенка. */
  strip(mat, A, B, ya, yb, color) {
    const n = A.length,
      [tw] = this.mats[mat].tile || [1, 1];
    let u = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        l = Math.hypot(A[j][0] - A[i][0], A[j][1] - A[i][1]) / tw,
        w = (Math.hypot(A[i][0] - B[i][0], A[i][1] - B[i][1]) + Math.abs(ya - yb)) / tw;
      this.quad(
        mat,
        [A[i][0], ya, A[i][1]],
        [A[j][0], ya, A[j][1]],
        [B[j][0], yb, B[j][1]],
        [B[i][0], yb, B[i][1]],
        [
          [u, 0],
          [u + l, 0],
          [u + l, w],
          [u, w],
        ],
        color,
      );
      u += l;
    }
  }
  /** Любая геометрия three.js с матрицей. */
  geo(mat, geometry, m, color, uvScale) {
    const e = m.elements,
      g = this.bin(mat, e[12], e[14]),
      o = g.p.length / 3,
      q = rgb(color);
    _nm.getNormalMatrix(m);
    const P = geometry.attributes.position,
      N = geometry.attributes.normal,
      U = geometry.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(m);
      g.p.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      g.n.push(_n.x, _n.y, _n.z);
      g.u.push(
        U ? U.getX(i) * (uvScale ? uvScale[0] : 1) : 0,
        U ? U.getY(i) * (uvScale ? uvScale[1] : 1) : 0,
      );
      g.c.push(q[0], q[1], q[2]);
    }
    if (geometry.index) for (let i = 0; i < geometry.index.count; i++) g.i.push(o + geometry.index.getX(i));
    else for (let i = 0; i < P.count; i++) g.i.push(o + i);
  }
  at(mat, geometry, x, y, z, { rx = 0, ry = 0, rz = 0, s = 1, color, uv } = {}) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s),
    );
    this.geo(mat, geometry, m, color, uv);
  }
  /** Труба/столб между двумя точками. */
  rod(mat, a, b, r, seg = 6, color, r2 = r) {
    const A = new THREE.Vector3(...a),
      B = new THREE.Vector3(...b),
      d = B.clone().sub(A),
      l = d.length();
    const m = new THREE.Matrix4().compose(
      A.clone().addScaledVector(d, 0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
      new THREE.Vector3(1, 1, 1),
    );
    this.geo(mat, new THREE.CylinderGeometry(r2, r, l, seg), m, color);
  }
  build(parent) {
    for (const b of this.bins.values()) {
      if (!b.i.length) continue;
      const g = new THREE.BufferGeometry(),
        def = this.mats[b.mat];
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      const m = new THREE.Mesh(g, def.material);
      m.name = b.mat;
      m.castShadow = def.cast !== false;
      m.receiveShadow = def.receive !== false;
      m.matrixAutoUpdate = false;
      m.renderOrder = def.order || 0;
      if (def.ground) m.layers.set(1); // слой 1 не попадает в отражение луж
      parent.add(m);
    }
    this.bins.clear();
  }
}
