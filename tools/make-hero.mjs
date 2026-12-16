// Персонаж: art/hero.glb -> assets/hero.bin (две детализации со скелетом) + текстура + карта частей одежды.
// Модель: «Gta-7-charchterobj», автор subrobishwes (Sketchfab), CC BY 4.0. Изменено: упрощена сетка, добавлен скелет.
import fs from 'node:fs';
import sharp from 'sharp';
import { loadHero } from './hero-geo.mjs';

// суставы: [имя, родитель, x, y, z]; z уточняется по срезам модели
const J = [
  ['hips', -1, -0.005, 0.06, -0.02],
  ['spine', 0, -0.005, 0.2, -0.02],
  ['chest', 1, 0, 0.42, -0.03],
  ['neck', 2, 0.0, 0.7, -0.05],
  ['head', 3, 0.0, 0.78, -0.03],
  ['armL', 2, 0.21, 0.6, -0.06],
  ['foreL', 5, 0.365, 0.34, -0.03],
  ['handL', 6, 0.475, 0.17, 0.06],
  ['armR', 2, -0.205, 0.6, -0.06],
  ['foreR', 8, -0.345, 0.33, -0.15],
  ['handR', 9, -0.465, 0.17, -0.19],
  ['thighL', 0, 0.1, 0.0, -0.02],
  ['shinL', 11, 0.225, -0.36, 0.03],
  ['footL', 12, 0.335, -0.85, 0.06],
  ['thighR', 0, -0.11, 0.0, -0.03],
  ['shinR', 14, -0.155, -0.4, -0.06],
  ['footR', 15, -0.2, -0.85, -0.1],
];
const TIP = { head: [0, 0.97, 0], handL: [0.52, 0.02, 0.1], handR: [-0.5, 0.02, -0.17], footL: [0.36, -0.96, 0.24], footR: [-0.25, -0.96, 0.12] };
// радиусы костей: насколько «толстая» часть тела вокруг
const RAD = { hips: 0.17, spine: 0.18, chest: 0.19, neck: 0.075, head: 0.12, armL: 0.08, armR: 0.08, foreL: 0.062, foreR: 0.062, handL: 0.05, handR: 0.05, thighL: 0.105, thighR: 0.105, shinL: 0.08, shinR: 0.08, footL: 0.075, footR: 0.075 };
const id = Object.fromEntries(J.map((j, i) => [j[0], i]));
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), len = (a) => Math.hypot(...a);

function refine(g) {
  // центр сечения конечности плоскостью поперёк кости
  for (const n of ['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'shinL', 'footL', 'shinR', 'footR', 'neck']) {
    const j = J[id[n]], par = J[j[1]], p = j.slice(2), d = sub(p, par.slice(2)), l = len(d), ax = d.map((v) => v / l);
    for (let it = 0; it < 4; it++) {
      const lo = [9, 9, 9], hi = [-9, -9, -9], R = RAD[n] * 1.9; let c = 0;
      for (let i = 0; i < g.pos.length; i += 3) {
        const q = [g.pos[i] - p[0], g.pos[i + 1] - p[1], g.pos[i + 2] - p[2]], t = dot(q, ax);
        if (Math.abs(t) > 0.02) continue;
        const r = q.map((v, k) => v - ax[k] * t);
        if (len(r) > R * (it < 2 ? 1.4 : 1)) continue;
        c++; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], r[k]); hi[k] = Math.max(hi[k], r[k]); }
      }
      if (c > 8) for (let k = 0; k < 3; k++) if (!(n.startsWith('arm') && k < 2)) p[k] += ((lo[k] + hi[k]) / 2) * 0.8;
    }
    [j[2], j[3], j[4]] = p;
    console.log(n, p.map((v) => v.toFixed(3)).join(' '));
  }
}
function segs() {
  const s = [];
  J.forEach((j, i) => {
    const a = j.slice(2), kids = J.map((k, q) => [k, q]).filter(([k]) => k[1] === i);
    if (TIP[j[0]]) s.push([i, a, TIP[j[0]]]);
    else if (j[0] === 'hips') s.push([i, [-0.07, 0.02, a[2]], [0.07, 0.02, a[2]]], [i, a, J[1].slice(2)]);
    else if (j[0] === 'chest') s.push([i, a, J[id.neck].slice(2)], [i, [-0.13, 0.55, a[2]], [0.13, 0.55, a[2]]]);
    else s.push([i, a, kids[0][0].slice(2)]);
  });
  return s;
}
function weights(g) {
  const S = segs(), n = g.pos.length / 3, B = J.length, W = new Float32Array(n * B);
  for (let i = 0; i < n; i++) {
    const p = [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]], D = new Float32Array(B).fill(99);
    for (const [b, a, e] of S) {
      const d = sub(e, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d)));
      D[b] = Math.min(D[b], len(p.map((v, k) => v - a[k] - d[k] * t)) / RAD[J[b][0]]);
    }
    // ноги не путаются между собой, руки не тянут туловище, голова — только выше шеи
    const mid = (J[id.thighL][2] + J[id.thighR][2]) / 2;
    for (const b of [11, 12, 13]) if (p[0] < mid) D[b] += 3 + (mid - p[0]) * 30;
    for (const b of [14, 15, 16]) if (p[0] > mid) D[b] += 3 + (p[0] - mid) * 30;
    if (p[1] > 0.12) for (let b = 11; b < 17; b++) D[b] += (p[1] - 0.12) * 40;
    for (const b of [6, 7, 9, 10]) if (Math.abs(p[0]) < 0.235) D[b] += 5;
    for (const b of [5, 8]) if (Math.abs(p[0]) < 0.17) D[b] += 4;
    if (p[1] < 0.72) D[4] += 5;
    if (p[1] < -0.87) { D[12] += 6; D[15] += 6; }
    let s = 0;
    for (let b = 0; b < B; b++) s += W[i * B + b] = 1 / (D[b] ** 7 + 1e-4);
    for (let b = 0; b < B; b++) W[i * B + b] /= s;
  }
  // сглаживание по соседям (совпадающие точки швов считаются одной)
  const key = new Map(), rep = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((q) => Math.round(g.pos[i * 3 + q] * 4e3)).join(); if (!key.has(k)) key.set(k, i); rep[i] = key.get(k); }
  const nb = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < g.idx.length; t += 3) { const q = [0, 1, 2].map((k) => rep[g.idx[t + k]]); for (const a of q) for (const b of q) if (a !== b) nb[a].add(b); }
  let cur = W;
  const passes = n > 10000 ? 9 : 4;
  for (let it = 0; it < passes; it++) {
    const nx = new Float32Array(cur);
    for (let i = 0; i < n; i++) if (rep[i] === i && nb[i].size) for (let b = 0; b < B; b++) { let s = 0; for (const k of nb[i]) s += cur[k * B + b]; nx[i * B + b] = cur[i * B + b] * 0.4 + (s / nb[i].size) * 0.6; }
    for (let i = 0; i < n; i++) if (rep[i] !== i) for (let b = 0; b < B; b++) nx[i * B + b] = nx[rep[i] * B + b];
    cur = nx;
  }
  const bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), dom = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = [...Array(B).keys()].sort((a, b) => cur[i * B + b] - cur[i * B + a]).slice(0, 4), s = o.reduce((q, b) => q + cur[i * B + b], 0);
    let left = 255;
    o.forEach((b, k) => { const v = k === 3 ? left : Math.min(left, Math.round((cur[i * B + b] / s) * 255)); bi[i * 4 + k] = b; bw[i * 4 + k] = v; left -= v; });
    bw[i * 4] += 255 - (bw[i * 4] + bw[i * 4 + 1] + bw[i * 4 + 2] + bw[i * 4 + 3]);
    dom[i] = o[0];
  }
  // нормали с учётом швов
  const N = new Float64Array(n * 3);
  for (let t = 0; t < g.idx.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => g.idx[t + k]), P = (i) => [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]], u = sub(P(b), P(a)), v = sub(P(c), P(a));
    const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[rep[i] * 3 + k] += m[k];
  }
  const nr = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) { const q = [0, 1, 2].map((k) => N[rep[i] * 3 + k]), l = len(q) || 1; for (let k = 0; k < 3; k++) nr[i * 4 + k] = Math.round((q[k] / l) * 127); }
  return { bi, bw, nr, dom };
}

const bufs = [], head = { bones: null, lods: [] };
let off = 0;
const push = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), r = [off, a.length]; bufs.push(b); off += b.length; const p = (4 - (off % 4)) % 4; if (p) { bufs.push(Buffer.alloc(p)); off += p; } return r; };
let hi;
for (const tris of [40000, 6500]) {
  const g = await loadHero(tris);
  if (!hi) refine(g);
  const w = weights(g);
  if (!hi) hi = { g, w };
  const n = g.pos.length / 3;
  head.lods.push({
    n,
    pos: push(Int16Array.from(g.pos, (v) => Math.round(v * 30000))),
    uv: push(Uint16Array.from(g.uv, (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535))),
    nor: push(w.nr), bi: push(w.bi), bw: push(w.bw),
    idx: n > 65535 ? push(Uint32Array.from(g.idx)) : push(Uint16Array.from(g.idx)),
  });
}
head.bones = J;
const js = Buffer.from(JSON.stringify(head)), pad = (4 - ((4 + js.length) % 4)) % 4, h = Buffer.alloc(4);
h.writeUInt32LE(js.length + pad);
fs.writeFileSync('assets/hero.bin', Buffer.concat([h, js, Buffer.alloc(pad, 32), ...bufs]));

// текстура и карта частей: 1 кожа, 2 волосы, 3 куртка, 4 футболка, 5 джинсы, 6 обувь
const glb = fs.readFileSync('art/hero.glb'), jn = glb.readUInt32LE(12), gj = JSON.parse(glb.subarray(20, 20 + jn)), bv = gj.bufferViews[gj.images[0].bufferView], png = glb.subarray(28 + jn + (bv.byteOffset || 0), 28 + jn + (bv.byteOffset || 0) + bv.byteLength);
await sharp(png).webp({ quality: 90 }).toFile('assets/hero.webp');
const N = 512, tx = await sharp(png).resize(N).removeAlpha().raw().toBuffer(), mask = Buffer.alloc(N * N);
const { g, w } = hi;
for (let t = 0; t < g.idx.length; t += 3) {
  const q = [0, 1, 2].map((k) => g.idx[t + k]), A = q.map((i) => [g.uv[i * 2] * N, g.uv[i * 2 + 1] * N]), y = q.reduce((s, i) => s + g.pos[i * 3 + 1], 0) / 3, z = q.reduce((s, i) => s + g.pos[i * 3 + 2], 0) / 3, b = J[w.dom[q[0]]][0];
  const ar = (A[1][0] - A[0][0]) * (A[2][1] - A[0][1]) - (A[1][1] - A[0][1]) * (A[2][0] - A[0][0]);
  if (!ar) continue;
  const mn = (k) => Math.max(0, Math.floor(Math.min(...A.map((a) => a[k])) - 1)), mx = (k) => Math.min(N - 1, Math.ceil(Math.max(...A.map((a) => a[k])) + 1));
  for (let yy = mn(1); yy <= mx(1); yy++) for (let x = mn(0); x <= mx(0); x++) {
    const u = ((x + 0.5 - A[0][0]) * (A[2][1] - A[0][1]) - (yy + 0.5 - A[0][1]) * (A[2][0] - A[0][0])) / ar, v = ((A[1][0] - A[0][0]) * (yy + 0.5 - A[0][1]) - (A[1][1] - A[0][1]) * (x + 0.5 - A[0][0])) / ar;
    if (u < -0.15 || v < -0.15 || u + v > 1.15) continue;
    const o = yy * N + x, r = tx[o * 3], gg = tx[o * 3 + 1], bb = tx[o * 3 + 2], l = (r + gg + bb) / 3, sat = Math.max(r, gg, bb) - Math.min(r, gg, bb), skin = r > gg && gg >= bb - 6 && r - bb > 22 && l > 75 && r < gg * 1.75;
    let m;
    if (/head|neck/.test(b)) m = y > 0.74 ? (l < 92 && (y > 0.86 || z < 0.0) ? 2 : 1) : skin ? 1 : l > 140 && sat < 30 ? 4 : 3;
    else if (/foot/.test(b) || y < -0.8) m = 6;
    else if (/shin|thigh/.test(b) || (b === 'hips' && y < 0.1)) m = skin ? 1 : 5;
    else if (/hand|fore/.test(b)) m = skin ? 1 : 3;
    else m = l > 130 && sat < 45 ? 4 : skin && y > 0.45 ? 1 : 3;
    mask[o] = m;
  }
}
await sharp(Buffer.from(mask.map((v) => v * 40)), { raw: { width: N, height: N, channels: 1 } }).png({ palette: false, compressionLevel: 9 }).toFile('assets/hero_mask.png');
console.log('hero.bin', off);
