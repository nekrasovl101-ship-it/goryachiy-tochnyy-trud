// Городской поток: машины едут по полосам, стоят на светофорах, пропускают игрока и ругаются.
import * as THREE from 'three';
import { Fleet } from './cars.js';
import { roadPos, N, PITCH } from './city.js';
import { M } from './materials.js';
import { makeRng, clamp, damp, angDiff } from './util.js';

const DIR = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ],
  LANE = 1.85,
  NEAR = 9.5;
const COLORS = [
  '#a52a2d',
  '#2a538c',
  '#d4d7d6',
  '#2f6149',
  '#e6e1d0',
  '#c8922f',
  '#3a3d42',
  '#7d1f3a',
  '#5f8fb0',
  '#f2f3f1',
].map((c) => new THREE.Color(c));
const right = (d) => [-DIR[d][1], DIR[d][0]];

export class Traffic {
  constructor(scene, city, count = 18) {
    this.city = city;
    this.fleets = { lada: new Fleet(scene, 'lada', 46), gaz: new Fleet(scene, 'gaz', 14) };
    this.t = 0;
    const rng = (this.rng = makeRng(99));
    this.cars = [];
    this.parked = city.parked.map(([x, z, r, k], i) => ({
      x,
      z,
      r,
      kind: k > 0.82 ? 'gaz' : 'lada',
      col: COLORS[(i * 3) % COLORS.length],
      y: city.ground(x, z),
    }));
    for (const p of this.parked) {
      const I = this.fleets[p.kind].info;
      p.box = city.solid(p.x, p.z, I.width, I.L, p.r, p.kind === 'gaz' ? 2.6 : 1.5);
      p.box.car = true;
    }
    this.blockers = [];
    for (let i = 0; i < count; i++) this.cars.push(this.fresh(i));
  }
  /** Новая машина в потоке; away — где её не должно быть видно. */
  fresh(i, away) {
    const rng = this.rng,
      gaz = i % 5 === 4,
      c = {
        kind: gaz ? 'gaz' : 'lada',
        col: gaz ? COLORS[9] : COLORS[i % COLORS.length],
        v: 7,
        want: rng.range(8, 11.5),
        ox: 0,
        oz: 0,
        ovx: 0,
        ovz: 0,
        spinOff: 0,
        spinV: 0,
        stun: 0,
        spin: 0,
        h: 0,
        x: 0,
        z: 0,
        say: 0,
        jam: 0,
        dodge: 0,
      };
    for (let t = 0; t < 60; t++) {
      c.i = rng.int(0, N);
      c.j = rng.int(0, N);
      c.d = rng.int(0, 3);
      if (!this.valid(c.i + DIR[c.d][0], c.j + DIR[c.d][1])) continue;
      this.lane(c);
      c.s = rng() * c.len * 0.8;
      this.pose(c);
      const near = (o, r) => Math.hypot(o.x - c.x, o.z - c.z) < r;
      if ((!away || !near(away, 110)) && !this.cars.some((o) => near(o, 11))) break;
    }
    return c;
  }
  valid(i, j) {
    return i >= 0 && j >= 0 && i <= N && j <= N;
  }
  lane(c) {
    const [dx, dz] = DIR[c.d],
      [rx, rz] = right(c.d),
      x = roadPos(c.i),
      z = roadPos(c.j);
    c.mode = 0;
    c.a = [x + dx * NEAR + rx * LANE, z + dz * NEAR + rz * LANE];
    c.b = [x + dx * (PITCH - NEAR) + rx * LANE, z + dz * (PITCH - NEAR) + rz * LANE];
    c.len = PITCH - 2 * NEAR;
    c.s = 0;
  }
  turn(c) {
    const ni = c.i + DIR[c.d][0],
      nj = c.j + DIR[c.d][1],
      opts = [0, 0, 1, 3].map((k) => (c.d + k) % 4).filter((d) => this.valid(ni + DIR[d][0], nj + DIR[d][1])),
      d = this.rng.pick(opts),
      x = roadPos(ni),
      z = roadPos(nj),
      [rx, rz] = right(d);
    c.a = c.b;
    c.b = [x + DIR[d][0] * NEAR + rx * LANE, z + DIR[d][1] * NEAR + rz * LANE];
    c.q =
      d === c.d
        ? [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2]
        : DIR[c.d][0]
          ? [c.b[0], c.a[1]]
          : [c.a[0], c.b[1]];
    c.i = ni;
    c.j = nj;
    c.d = d;
    c.mode = 1;
    c.s = 0;
    c.len = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]) * (d === c.d ? 1 : 1.11);
  }
  pose(c) {
    let x, z, h;
    const t = clamp(c.s / c.len);
    if (!c.mode) {
      x = c.a[0] + (c.b[0] - c.a[0]) * t;
      z = c.a[1] + (c.b[1] - c.a[1]) * t;
      h = Math.atan2(...DIR[c.d]);
    } else {
      const u = 1 - t;
      x = u * u * c.a[0] + 2 * u * t * c.q[0] + t * t * c.b[0];
      z = u * u * c.a[1] + 2 * u * t * c.q[1] + t * t * c.b[1];
      h = Math.atan2(
        2 * u * (c.q[0] - c.a[0]) + 2 * t * (c.b[0] - c.q[0]),
        2 * u * (c.q[1] - c.a[1]) + 2 * t * (c.b[1] - c.q[1]),
      );
    }
    c.x = x + c.ox;
    c.z = z + c.oz;
    c.steer = clamp(angDiff(c.h, h) * 4, -0.5, 0.5);
    c.h = h;
  }
  /** Светофор: сколько горит зелёный для оси (0 — вдоль z, 1 — вдоль x). */
  green(axis) {
    const p = this.t % 26;
    return axis === 0 ? p < 11 : p >= 13 && p < 24;
  }
  update(dt, player, cam, night, ev) {
    this.t += dt;
    const p = this.t % 26,
      st = p < 11 ? ['grn', 'red'] : p < 13 ? ['yel', 'red'] : p < 24 ? ['red', 'grn'] : ['red', 'yel'];
    ['NS', 'EW'].forEach((a, i) => {
      for (const c of ['red', 'yel', 'grn'])
        M['tl' + a + c].material.emissiveIntensity = st[i] === c ? 5 : 0.06;
    });
    for (const c of this.cars) {
      let lim = c.want;
      const s = Math.sin(c.h),
        k = Math.cos(c.h);
      if (c.mode) lim = Math.min(lim, 6);
      const scan = (x, z, half, v) => {
        const dx = x - c.x,
          dz = z - c.z,
          f = dx * s + dz * k,
          r = dx * k - dz * s;
        if (f > 0 && f < 16 && Math.abs(r) < 1.9)
          lim = Math.min(lim, Math.max(0, (f - half - 3.4) * 1.1 + Math.max(0, v) * 0.4));
      };
      for (const o of this.cars)
        if (o !== c) {
          const dx = o.x - c.x,
            dz = o.z - c.z;
          if (dx * dx + dz * dz < 260) {
            const same = Math.sin(o.h) * s + Math.cos(o.h) * k;
            if (same > -0.4) scan(o.x, o.z, o.kind === 'gaz' ? 3.1 : 2.2, o.v * same);
          }
        }
      if (!(player.alt > 0.9)) scan(player.x, player.z, player.spec.L / 2, player.vx * s + player.vz * k);
      // брошенная посреди дороги машина: постоял — объехал
      for (const o of this.blockers) {
        const dx = o.x - c.x,
          dz = o.z - c.z,
          f = dx * s + dz * k,
          lat = Math.abs((dx + c.ox) * k - (dz + c.oz) * s);
        if (f > -6 && f < 12 && lat < 2.9 && dx * dx + dz * dz < 200) {
          if (c.dodge > 0) c.dodge = 1.2;
          else c.jam += dt;
          scan(o.x, o.z, o.spec.L / 2, 0);
          if (c.jam > 1.6) {
            c.jam = 0;
            c.dodge = 1.2;
          }
        }
      }
      c.dodge -= dt;
      if (c.dodge > 0) lim = Math.max(lim, 2.6);
      if (!c.mode && !this.green(c.d % 2)) {
        const left = c.len - c.s;
        if (left < 18 && left > -1) lim = Math.min(lim, Math.max(0, (left - 1.2) * 0.9));
      }
      if (c.stun > 0) {
        c.stun -= dt;
        lim = 0;
      }
      c.say -= dt;
      c.v = damp(c.v, lim, lim < c.v ? 5 : 1.1, dt);
      if (lim < 0.05 && c.v < 0.3) c.v = 0;
      c.s += c.v * dt;
      c.spin += (c.v / 0.32) * dt;
      c.ox += c.ovx * dt;
      c.oz += c.ovz * dt;
      c.ovx = damp(c.ovx, 0, 3, dt);
      c.ovz = damp(c.ovz, 0, 3, dt);
      c.spinOff += c.spinV * dt;
      c.spinV = damp(c.spinV, 0, 3, dt);
      if (c.stun <= 0) {
        const q = c.dodge > 0 ? 3.7 : 0;
        c.ox = damp(c.ox, k * q, q ? 2 : 0.8, dt);
        c.oz = damp(c.oz, -s * q, q ? 2 : 0.8, dt);
        c.spinOff = damp(c.spinOff, 0, 1.4, dt);
      }
      if (c.s >= c.len) {
        const over = c.s - c.len;
        if (c.mode) this.lane(c);
        else this.turn(c);
        c.s = over;
      }
      this.pose(c);
      this.hitPlayer(c, player, ev);
    }
    this.draw(cam, night);
  }
  hitPlayer(c, p, ev) {
    const I = this.fleets[c.kind].info,
      dx = p.x - c.x,
      dz = p.z - c.z;
    if (dx * dx + dz * dz > 60 || p.alt > 1) return;
    const hh = c.h + c.spinOff,
      s = Math.sin(hh),
      k = Math.cos(hh),
      r = (p.spec.width / 2) * 0.95,
      half = p.spec.L / 2 - r;
    for (let i = 0; i < 3; i++) {
      const o = (i - 1) * half,
        px = p.x + Math.sin(p.h) * o,
        pz = p.z + Math.cos(p.h) * o,
        ex = px - c.x,
        ez = pz - c.z,
        a = ex * k - ez * s,
        b = ex * s + ez * k,
        hw = I.width / 2,
        hd = I.L / 2,
        ca = clamp(a, -hw, hw),
        cb = clamp(b, -hd, hd);
      let ea = a - ca,
        eb = b - cb,
        d = Math.hypot(ea, eb),
        pen;
      if (d > r) continue;
      if (d < 1e-3) {
        ea = Math.sign(a) || 1;
        eb = 0;
        d = 1;
        pen = hw - Math.abs(a) + r;
      } else pen = r - d;
      ea /= d;
      eb /= d;
      const nx = ea * k + eb * s,
        nz = -ea * s + eb * k,
        rel = (p.vx - c.v * Math.sin(c.h) - c.ovx) * nx + (p.vz - c.v * Math.cos(c.h) - c.ovz) * nz;
      p.x += nx * pen * 0.7;
      p.z += nz * pen * 0.7;
      c.ox -= nx * pen * 0.3;
      c.oz -= nz * pen * 0.3;
      if (rel < 0) {
        const m = p.spec.mass / (c.kind === 'gaz' ? 1.9 : 1),
          imp = -rel * 1.2;
        p.vx += (nx * imp * 0.55) / m;
        p.vz += (nz * imp * 0.55) / m;
        c.ovx -= nx * imp * 0.5 * m;
        c.ovz -= nz * imp * 0.5 * m;
        c.spinV += (ex * nz - ez * nx) * imp * 0.05;
        if (p.knock && rel < -2.5) p.knock(p.vx, p.vz);
        if (rel < -1.5) {
          c.stun = 2.2;
          ev.crash(-rel, px - nx * r, pz - nz * r);
          if (c.say <= 0) {
            c.say = 4;
            ev.angry(c);
          }
        }
      }
    }
  }
  draw(cam, night) {
    const f = this.fleets;
    f.lada.begin();
    f.gaz.begin();
    const fx = -cam.matrixWorld.elements[8],
      fz = -cam.matrixWorld.elements[10],
      cx = cam.matrixWorld.elements[12],
      cz = cam.matrixWorld.elements[14],
      see = (x, z, far) => {
        const dx = x - cx,
          dz = z - cz,
          d = dx * dx + dz * dz;
        return d < 900 || (d < far * far && dx * fx + dz * fz > -8);
      };
    for (const c of this.cars)
      if (see(c.x, c.z, 230)) f[c.kind].push(c.x, 0, c.z, c.h + c.spinOff, c.col, c.spin, c.steer);
    for (const p of this.parked) if (see(p.x, p.z, 130)) f[p.kind].push(p.x, p.y, p.z, p.r, p.col);
    f.lada.end(night);
    f.gaz.end(night);
  }
}
