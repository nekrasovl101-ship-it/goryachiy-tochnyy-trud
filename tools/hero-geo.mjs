// Шаг 1: склеить части модели, сварить вершины и упростить сетку.
import fs from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
export async function loadHero(target = 42000) {
  await S.ready;
  const b = fs.readFileSync('art/hero.glb'), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), o0 = 28 + n;
  const acc = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], c = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const st = v.byteStride || c * (a.componentType === 5126 || a.componentType === 5125 ? 4 : 2), o = o0 + (v.byteOffset || 0) + (a.byteOffset || 0);
    const r = new Float64Array(a.count * c);
    for (let k = 0; k < a.count; k++) for (let q = 0; q < c; q++) r[k * c + q] = a.componentType === 5126 ? b.readFloatLE(o + k * st + q * 4) : a.componentType === 5125 ? b.readUInt32LE(o + k * st + q * 4) : b.readUInt16LE(o + k * st + q * 2);
    return r;
  };
  const map = new Map(), P = [], U = [], I = [];
  for (const m of j.meshes) for (const p of m.primitives) {
    const a = acc(p.attributes.POSITION), u = acc(p.attributes.TEXCOORD_0), ix = acc(p.indices), re = [];
    for (let i = 0; i < a.length / 3; i++) {
      // матрица корня: (x,y,z) -> (x, z, -y)
      const v = [a[i * 3], a[i * 3 + 2], -a[i * 3 + 1]], t = [u[i * 2], u[i * 2 + 1]];
      const k = [...v, ...t].map((q) => Math.round(q * 1e5)).join();
      if (!map.has(k)) { map.set(k, P.length / 3); P.push(...v); U.push(...t); }
      re.push(map.get(k));
    }
    for (const i of ix) I.push(re[i]);
  }
  const pos = new Float32Array(P), uv = new Float32Array(U), idx = new Uint32Array(I);
  const [out, err] = S.simplifyWithAttributes(idx, pos, 3, uv, 2, [0.6, 0.6], null, target * 3, 0.02, []);
  const used = new Map(), p2 = [], u2 = [], i2 = [];
  for (const i of out) { if (!used.has(i)) { used.set(i, p2.length / 3); p2.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); u2.push(uv[i * 2], uv[i * 2 + 1]); } i2.push(used.get(i)); }
  console.log('вершин', pos.length / 3, '->', p2.length / 3, 'треуг.', idx.length / 3, '->', i2.length / 3, 'ошибка', err);
  return { pos: p2, uv: u2, idx: i2 };
}
